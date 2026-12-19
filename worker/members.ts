import { rooms } from "../src/events/types";
import { mails, sendEmail } from "./email";
import {
  DATE,
  Env,
  Invalid,
  TIME,
  checkOrigin,
  ensureQueueSpace,
  int,
  json,
  kind,
  nowLocal,
  pattern,
  readBody,
  str,
} from "./util";

// ── Crypto ──────────────────────────────────────────────────────────────
const b64 = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// Workers cap PBKDF2 at 100k iterations.
async function hashPassword(password: string, salt: BufferSource) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return b64(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: 100_000 },
      key,
      256,
    ),
  );
}

const sha256 = async (s: string) =>
  b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

const randomToken = () => b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, "");

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ── Sessions ────────────────────────────────────────────────────────────
const COOKIE = "vw_session";
const SESSION_DAYS = 30;

function cookie(name: string, value: string, url: URL, maxAge: number, path = "/") {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${name}=${value}; HttpOnly; SameSite=Lax; Path=${path}; Max-Age=${maxAge}${secure}`;
}

const getCookie = (req: Request, name: string) =>
  req.headers
    .get("Cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);

async function startSession(env: Env, memberId: number, url: URL) {
  const token = randomToken();
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(Math.floor(Date.now() / 1000)),
    env.DB.prepare(
      `INSERT INTO sessions (token_hash, member_id, expires_at) VALUES (?, ?, ?)`,
    ).bind(await sha256(token), memberId, Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400),
  ]);
  return cookie(COOKIE, token, url, SESSION_DAYS * 86400);
}

interface Member {
  id: number;
  email: string;
  name: string;
}

async function currentMember(req: Request, env: Env): Promise<Member | null> {
  const token = getCookie(req, COOKIE);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT m.id, m.email, m.name FROM sessions s JOIN members m ON m.id = s.member_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND m.status = 'approved'`,
  )
    .bind(await sha256(token), Math.floor(Date.now() / 1000))
    .first<Member>();
}

const withCookie = (res: Response, c: string) => {
  res.headers.append("Set-Cookie", c);
  return res;
};

// ── Sign-up and login ───────────────────────────────────────────────────
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function email(b: Record<string, unknown>) {
  const e = str(b, "email", 254).toLowerCase();
  if (!EMAIL.test(e)) throw new Invalid("email is invalid");
  return e;
}

async function signup(req: Request, env: Env, url: URL, ctx: ExecutionContext) {
  const b = await readBody(req, env);
  const name = str(b, "name", 80);
  const mail = email(b);
  const password = str(b, "password", 200);
  if (password.length < 10) throw new Invalid("password must be at least 10 characters");
  await ensureQueueSpace(env, "members");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPassword(password, salt);
  // An existing email is ignored silently so this endpoint cannot be used to probe who is a member.
  const r = await env.DB.prepare(
    `INSERT INTO members (email, name, password_hash, password_salt) VALUES (?, ?, ?, ?)
       ON CONFLICT(email) DO NOTHING`,
  )
    .bind(mail, name, hash, b64(salt))
    .run();
  if (r.meta.changes > 0) notifyAdmin(env, ctx, url, name, mail);
  return json({ ok: true }, 201);
}

function notifyAdmin(env: Env, ctx: ExecutionContext, url: URL, name: string, mail: string) {
  if (!env.ADMIN_EMAIL) return;
  ctx.waitUntil(
    sendEmail(env, { to: env.ADMIN_EMAIL, ...mails.newMember(name, mail, `${url.origin}/admin`) }),
  );
}

// ── Password reset ──────────────────────────────────────────────────────
const RESET_TTL = 3600;
const RESET_COOLDOWN = 60;

/** Always answers the same way, so it cannot be used to find out who is a member. */
async function forgot(req: Request, env: Env, url: URL, ctx: ExecutionContext) {
  const b = await readBody(req, env);
  const mail = email(b);
  const m = await env.DB.prepare(
    `SELECT id, name FROM members WHERE email = ? AND status = 'approved'`,
  )
    .bind(mail)
    .first<{ id: number; name: string }>();
  if (m) {
    const now = Math.floor(Date.now() / 1000);
    const recent = await env.DB.prepare(
      `SELECT 1 AS x FROM password_resets WHERE member_id = ? AND created_at > ?`,
    )
      .bind(m.id, now - RESET_COOLDOWN)
      .first();
    if (!recent) {
      const token = randomToken();
      await env.DB.batch([
        env.DB.prepare(`DELETE FROM password_resets WHERE member_id = ? OR expires_at < ?`).bind(
          m.id,
          now,
        ),
        env.DB.prepare(
          `INSERT INTO password_resets (token_hash, member_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
        ).bind(await sha256(token), m.id, now + RESET_TTL, now),
      ]);
      const link = `${url.origin}/members?reset=${token}`;
      ctx.waitUntil(sendEmail(env, { to: mail, ...mails.reset(m.name, link) }));
    }
  }
  return json({ ok: true });
}

async function reset(req: Request, env: Env) {
  // The emailed token is the secret here, so no captcha.
  const b = await readBody(req, env, false);
  const token = str(b, "token", 100);
  const password = str(b, "password", 200);
  if (password.length < 10) throw new Invalid("password must be at least 10 characters");
  const row = await env.DB.prepare(
    `SELECT member_id FROM password_resets WHERE token_hash = ? AND expires_at > ?`,
  )
    .bind(await sha256(token), Math.floor(Date.now() / 1000))
    .first<{ member_id: number }>();
  if (!row) return json({ error: "This reset link is invalid or has expired." }, 400);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPassword(password, salt);
  await env.DB.batch([
    env.DB.prepare(`UPDATE members SET password_hash = ?, password_salt = ? WHERE id = ?`).bind(
      hash,
      b64(salt),
      row.member_id,
    ),
    env.DB.prepare(`DELETE FROM password_resets WHERE member_id = ?`).bind(row.member_id),
    // Anyone holding an old session is signed out.
    env.DB.prepare(`DELETE FROM sessions WHERE member_id = ?`).bind(row.member_id),
  ]);
  return json({ ok: true });
}

// Hash is always computed so response time does not reveal whether an email exists.
const DUMMY_SALT = new Uint8Array(16);

async function login(req: Request, env: Env, url: URL) {
  // No captcha on log-in (friction for real members); AUTH_LIMITER throttles guessing.
  const b = await readBody(req, env, false);
  const mail = email(b);
  const password = str(b, "password", 200);
  const m = await env.DB.prepare(
    `SELECT id, status, password_hash, password_salt FROM members WHERE email = ?`,
  )
    .bind(mail)
    .first<{
      id: number;
      status: string;
      password_hash: string | null;
      password_salt: string | null;
    }>();
  const hash = await hashPassword(password, m?.password_salt ? unb64(m.password_salt) : DUMMY_SALT);
  if (!m?.password_hash || !same(hash, m.password_hash)) {
    return json({ error: "Wrong email or password." }, 401);
  }
  if (m.status !== "approved") return json({ error: m.status }, 403);
  return withCookie(json({ ok: true }), await startSession(env, m.id, url));
}

async function logout(req: Request, env: Env, url: URL) {
  const token = getCookie(req, COOKIE);
  if (token)
    await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`)
      .bind(await sha256(token))
      .run();
  return withCookie(json({ ok: true }), cookie(COOKIE, "", url, 0));
}

// ── Google sign-in (authorization-code flow) ────────────────────────────
const OAUTH_COOKIE = "vw_oauth";
const back = (url: URL, notice: string, extra?: string) => {
  const res = new Response(null, {
    status: 302,
    headers: { Location: `${url.origin}/members?notice=${notice}`, "Cache-Control": "no-store" },
  });
  return extra ? withCookie(res, extra) : res;
};

function googleStart(env: Env, url: URL) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return back(url, "google-off");
  const state = randomToken();
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${url.origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  const res = new Response(null, {
    status: 302,
    headers: {
      Location: `https://accounts.google.com/o/oauth2/v2/auth?${q}`,
      "Cache-Control": "no-store",
    },
  });
  return withCookie(res, cookie(OAUTH_COOKIE, state, url, 600, "/api/auth"));
}

async function googleCallback(req: Request, env: Env, url: URL, ctx: ExecutionContext) {
  const clear = cookie(OAUTH_COOKIE, "", url, 0, "/api/auth");
  const state = url.searchParams.get("state") ?? "";
  const saved = getCookie(req, OAUTH_COOKIE) ?? "";
  const code = url.searchParams.get("code");
  if (
    !env.GOOGLE_CLIENT_ID ||
    !env.GOOGLE_CLIENT_SECRET ||
    !code ||
    !saved ||
    !same(state, saved)
  ) {
    return back(url, "google-failed", clear);
  }
  const tok = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tok.ok) return back(url, "google-failed", clear);
  const { access_token } = (await tok.json()) as { access_token?: string };
  if (!access_token) return back(url, "google-failed", clear);
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  const g = (await info.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };
  if (!info.ok || !g.sub || !g.email || !g.email_verified) return back(url, "google-failed", clear);

  const mail = g.email.toLowerCase();
  let m = await env.DB.prepare(
    `SELECT id, status, google_sub FROM members WHERE google_sub = ? OR email = ?`,
  )
    .bind(g.sub, mail)
    .first<{ id: number; status: string; google_sub: string | null }>();
  if (!m) {
    const r = await env.DB.prepare(`INSERT INTO members (email, name, google_sub) VALUES (?, ?, ?)`)
      .bind(mail, (g.name ?? mail).slice(0, 80), g.sub)
      .run();
    m = { id: r.meta.last_row_id, status: "pending", google_sub: g.sub };
    notifyAdmin(env, ctx, url, g.name ?? mail, mail);
  } else if (!m.google_sub) {
    // Google verified this address, so it is safe to link to the existing member.
    await env.DB.prepare(`UPDATE members SET google_sub = ? WHERE id = ?`).bind(g.sub, m.id).run();
  } else if (m.google_sub !== g.sub) {
    return back(url, "google-failed", clear);
  }
  if (m.status !== "approved")
    return back(url, m.status === "rejected" ? "rejected" : "requested", clear);
  const res = back(url, "welcome", clear);
  return withCookie(res, await startSession(env, m.id, url));
}

// ── Room booking ────────────────────────────────────────────────────────
const MAX_UPCOMING = 10;

const overlapSql = (alias = "") => `${alias}start_time < ? AND ${alias}end_time > ?`;

async function availability(env: Env, url: URL) {
  const room = url.searchParams.get("room") ?? "";
  const date = pattern(url.searchParams.get("date") ?? "", DATE, "date");
  if (!rooms.some((r) => r.id === room)) throw new Invalid("room is invalid");
  const { results } = await env.DB.prepare(
    `SELECT start_time, end_time FROM bookings WHERE room_id = ? AND date = ? AND status = 'confirmed'
     UNION ALL
     SELECT start_time, end_time FROM hall_requests WHERE ? = 'hall' AND date = ? AND status = 'approved'
     ORDER BY start_time`,
  )
    .bind(room, date, room, date)
    .all();
  return json(results);
}

async function createBooking(req: Request, env: Env, me: Member, ctx: ExecutionContext) {
  const b = await readBody(req, env, false); // members are already signed in
  const room = rooms.find((r) => r.id === str(b, "room_id", 20));
  if (!room) throw new Invalid("room is invalid");
  const date = pattern(str(b, "date", 10), DATE, "date");
  const start = pattern(str(b, "start_time", 5), TIME, "start_time");
  const end = pattern(str(b, "end_time", 5), TIME, "end_time");
  const now = nowLocal();
  if (`${date}T${start}` <= now) throw new Invalid("start must be in the future");
  if (end <= start) throw new Invalid("end time must be after start time");
  const attendees = int(b, "attendees", 1, room.capacity)!;
  const title = str(b, "title", 120);
  const description = str(b, "description", 2000, false) || null;
  const listPublicly = b.list_publicly === true ? 1 : 0;

  const open = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM bookings WHERE member_id = ? AND status = 'confirmed' AND date >= ?`,
  )
    .bind(me.id, now.slice(0, 10))
    .first<{ n: number }>();
  if ((open?.n ?? 0) >= MAX_UPCOMING) {
    return json(
      { error: `You can hold up to ${MAX_UPCOMING} upcoming bookings. Cancel one first.` },
      409,
    );
  }

  // Conflict check and insert are one statement, so two members cannot grab the same slot.
  const r = await env.DB.prepare(
    `INSERT INTO bookings (room_id, member_id, title, description, kind, date, start_time, end_time, attendees, list_publicly)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM bookings
                         WHERE room_id = ? AND date = ? AND status = 'confirmed' AND ${overlapSql()})
        AND NOT EXISTS (SELECT 1 FROM hall_requests
                         WHERE ? = 'hall' AND date = ? AND status = 'approved' AND ${overlapSql()})`,
  )
    .bind(
      room.id,
      me.id,
      title,
      description,
      kind(b),
      date,
      start,
      end,
      attendees,
      listPublicly,
      room.id,
      date,
      end,
      start,
      room.id,
      date,
      end,
      start,
    )
    .run();
  if (r.meta.changes === 0) return json({ error: "That time is already booked." }, 409);

  if (listPublicly) {
    await env.DB.prepare(
      `INSERT INTO events (title, description, kind, starts_at, ends_at, host_name, host_contact, capacity, source, status, booking_id)
       SELECT title, COALESCE(description, ''), kind, date || 'T' || start_time, date || 'T' || end_time,
              ?, ?, attendees, 'member', 'approved', id
         FROM bookings WHERE id = ?`,
    )
      .bind(me.name, me.email, r.meta.last_row_id)
      .run();
  }
  ctx.waitUntil(
    sendEmail(env, {
      to: me.email,
      ...mails.booked(me.name, { title, room: room.name, date, start, end }),
    }),
  );
  return json({ ok: true, id: r.meta.last_row_id }, 201);
}

async function myBookings(env: Env, me: Member) {
  const { results } = await env.DB.prepare(
    `SELECT id, room_id, title, kind, date, start_time, end_time, attendees, list_publicly, status
       FROM bookings WHERE member_id = ? AND status = 'confirmed' AND date >= ?
       ORDER BY date, start_time`,
  )
    .bind(me.id, nowLocal().slice(0, 10))
    .all();
  return json(results);
}

async function cancelBooking(env: Env, me: Member, id: string, ctx: ExecutionContext) {
  const r = await env.DB.prepare(
    `UPDATE bookings SET status = 'cancelled' WHERE id = ? AND member_id = ? AND status = 'confirmed'`,
  )
    .bind(id, me.id)
    .run();
  if (r.meta.changes === 0) return json({ error: "not found" }, 404);
  await env.DB.prepare(`UPDATE events SET status = 'rejected' WHERE booking_id = ?`).bind(id).run();
  const b = await env.DB.prepare(
    `SELECT title, room_id, date, start_time, end_time FROM bookings WHERE id = ?`,
  )
    .bind(id)
    .first<{
      title: string;
      room_id: string;
      date: string;
      start_time: string;
      end_time: string;
    }>();
  if (b) {
    const room = rooms.find((r) => r.id === b.room_id)?.name ?? b.room_id;
    ctx.waitUntil(
      sendEmail(env, {
        to: me.email,
        ...mails.cancelled(me.name, {
          title: b.title,
          room,
          date: b.date,
          start: b.start_time,
          end: b.end_time,
        }),
      }),
    );
  }
  return json({ ok: true });
}

// ── RSVPs ───────────────────────────────────────────────────────────────
async function rsvp(env: Env, me: Member, eventId: string) {
  // Capacity is enforced in the same statement as the insert.
  const r = await env.DB.prepare(
    `INSERT INTO rsvps (event_id, member_id)
     SELECT e.id, ? FROM events e
      WHERE e.id = ? AND e.status = 'approved' AND COALESCE(e.ends_at, e.starts_at) >= ?
        AND (e.capacity IS NULL OR (SELECT COUNT(*) FROM rsvps WHERE event_id = e.id) < e.capacity)
     ON CONFLICT DO NOTHING`,
  )
    .bind(me.id, eventId, nowLocal())
    .run();
  if (r.meta.changes === 0) {
    const already = await env.DB.prepare(
      `SELECT 1 AS x FROM rsvps WHERE event_id = ? AND member_id = ?`,
    )
      .bind(eventId, me.id)
      .first();
    if (!already) return json({ error: "This event is full or no longer open." }, 409);
  }
  return json({ ok: true });
}

// ── Router ──────────────────────────────────────────────────────────────
/** Handles /api/auth/*, /api/members/*, /api/rooms/*. Returns null for any other path. */
export async function memberRoutes(
  req: Request,
  env: Env,
  url: URL,
  ctx: ExecutionContext,
): Promise<Response | null> {
  const { pathname: p } = url;
  const m = `${req.method} ${p}`;
  if (!/^\/api\/(auth|members|rooms)\//.test(p)) return null;
  checkOrigin(req, url);

  if (m === "GET /api/auth/config")
    return json({ google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) });
  if (m === "GET /api/auth/google") return googleStart(env, url);
  if (m === "GET /api/auth/google/callback") return googleCallback(req, env, url, ctx);
  if (m === "POST /api/members/signup") return signup(req, env, url, ctx);
  if (m === "POST /api/members/forgot") return forgot(req, env, url, ctx);
  if (m === "POST /api/members/reset") return reset(req, env);
  if (m === "POST /api/members/login") return login(req, env, url);
  if (m === "POST /api/members/logout") return logout(req, env, url);

  const me = await currentMember(req, env);
  if (!me) return json({ error: "unauthorized" }, 401);

  if (m === "GET /api/members/me") return json(me);
  if (m === "GET /api/rooms/availability") return availability(env, url);
  if (m === "GET /api/members/bookings") return myBookings(env, me);
  if (m === "POST /api/members/bookings") return createBooking(req, env, me, ctx);
  if (m === "GET /api/members/rsvps") {
    const { results } = await env.DB.prepare(`SELECT event_id FROM rsvps WHERE member_id = ?`)
      .bind(me.id)
      .all();
    return json(results.map((r) => r.event_id));
  }

  let x = p.match(/^\/api\/members\/bookings\/(\d+)\/cancel$/);
  if (req.method === "POST" && x) return cancelBooking(env, me, x[1], ctx);
  x = p.match(/^\/api\/members\/events\/(\d+)\/(rsvp|unrsvp)$/);
  if (req.method === "POST" && x) {
    if (x[2] === "rsvp") return rsvp(env, me, x[1]);
    await env.DB.prepare(`DELETE FROM rsvps WHERE event_id = ? AND member_id = ?`)
      .bind(x[1], me.id)
      .run();
    return json({ ok: true });
  }
  return json({ error: "not found" }, 404);
}
