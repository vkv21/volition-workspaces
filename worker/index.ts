/// <reference types="@cloudflare/workers-types" />
import { HALL_MAX } from "../src/events/types";
import { mails, sendEmail } from "./email";
import { memberRoutes } from "./members";
import {
  DATE,
  DATETIME,
  Env,
  Full,
  Invalid,
  Silent,
  TIME,
  clientIp,
  ensureQueueSpace,
  int,
  json,
  kind,
  nowLocal,
  pattern,
  readBody,
  str,
} from "./util";

const handlers: Record<string, (req: Request, env: Env) => Promise<Response>> = {
  "GET /api/events": async (_req, env) => {
    const { results } = await env.DB.prepare(
      `SELECT id, title, description, kind, starts_at, ends_at, host_name, capacity,
              (SELECT COUNT(*) FROM rsvps WHERE event_id = events.id) AS going
         FROM events WHERE status = 'approved' AND COALESCE(ends_at, starts_at) >= ?
         ORDER BY starts_at LIMIT 100`,
    )
      .bind(nowLocal())
      .all();
    return json(results);
  },

  "GET /api/pitches": async (_req, env) => {
    const { results } = await env.DB.prepare(
      `SELECT id, name, title, summary, looking_for FROM pitches
         WHERE status = 'approved' ORDER BY id DESC LIMIT 50`,
    ).all();
    return json(results);
  },

  "POST /api/events": async (req, env) => {
    const b = await readBody(req, env);
    const starts = pattern(str(b, "starts_at", 16), DATETIME, "starts_at");
    const endsRaw = str(b, "ends_at", 16, false);
    const ends = endsRaw ? pattern(endsRaw, DATETIME, "ends_at") : null;
    if (starts < nowLocal()) throw new Invalid("start must be in the future");
    if (ends && ends <= starts) throw new Invalid("end must be after start");
    await ensureQueueSpace(env, "events");
    await env.DB.prepare(
      `INSERT INTO events (title, description, kind, starts_at, ends_at, host_name, host_contact, capacity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        str(b, "title", 120),
        str(b, "description", 2000),
        kind(b),
        starts,
        ends,
        str(b, "host_name", 80),
        str(b, "host_contact", 120),
        int(b, "capacity", 1, 500, false),
      )
      .run();
    return json({ ok: true }, 201);
  },

  "POST /api/pitches": async (req, env) => {
    const b = await readBody(req, env);
    await ensureQueueSpace(env, "pitches");
    await env.DB.prepare(
      `INSERT INTO pitches (name, contact, title, summary, looking_for) VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(
        str(b, "name", 80),
        str(b, "contact", 120),
        str(b, "title", 120),
        str(b, "summary", 2000),
        str(b, "looking_for", 300, false) || null,
      )
      .run();
    return json({ ok: true }, 201);
  },

  "POST /api/hall-requests": async (req, env) => {
    const b = await readBody(req, env);
    const date = pattern(str(b, "date", 10), DATE, "date");
    const start = pattern(str(b, "start_time", 5), TIME, "start_time");
    const end = pattern(str(b, "end_time", 5), TIME, "end_time");
    if (date < nowLocal().slice(0, 10)) throw new Invalid("date must be in the future");
    if (end <= start) throw new Invalid("end time must be after start time");
    await ensureQueueSpace(env, "hall_requests");
    await env.DB.prepare(
      `INSERT INTO hall_requests
         (name, contact, title, kind, date, start_time, end_time, attendees)
       VALUES (?, ?, ?, 'other', ?, ?, ?, ?)`,
    )
      .bind(
        str(b, "name", 80),
        str(b, "contact", 120),
        str(b, "title", 120),
        date,
        start,
        end,
        int(b, "attendees", 1, HALL_MAX),
      )
      .run();
    return json({ ok: true }, 201);
  },
};

// ── Admin (review queue) ────────────────────────────────────────────────
// curl -H "Authorization: Bearer $TOKEN" https://<site>/api/admin/pending
// curl -X POST -H "Authorization: Bearer $TOKEN" https://<site>/api/admin/events/3/approve
const TABLES = ["events", "pitches", "hall_requests", "members"] as const;

// Never SELECT * on members: that would expose password hashes.
const PENDING_SQL: Record<(typeof TABLES)[number], string> = {
  events: "SELECT * FROM events",
  pitches: "SELECT * FROM pitches",
  hall_requests: "SELECT * FROM hall_requests",
  members: "SELECT id, name AS title, email, created_at FROM members",
};

async function constantTimeEqual(a: string, b: string) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all(
    [a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))),
  );
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function admin(req: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  if (!env.ADMIN_TOKEN || !(await constantTimeEqual(token, env.ADMIN_TOKEN))) {
    // Only failures count, so normal admin use is never throttled but guessing is.
    const { success } = await env.ADMIN_LIMITER.limit({ key: clientIp(req) });
    return json({ error: success ? "unauthorized" : "too many attempts" }, success ? 401 : 429);
  }
  if (req.method === "GET" && url.pathname === "/api/admin/pending") {
    const out: Record<string, unknown> = {};
    for (const t of TABLES) {
      out[t] = (
        await env.DB.prepare(`${PENDING_SQL[t]} WHERE status = 'pending' ORDER BY id`).all()
      ).results;
    }
    return json(out);
  }
  const m = url.pathname.match(
    /^\/api\/admin\/(events|pitches|hall_requests|members)\/(\d+)\/(approve|reject)$/,
  );
  if (req.method === "POST" && m) {
    const [, table, id, action] = m;
    const status = action === "approve" ? "approved" : "rejected";
    const r = await env.DB.prepare(`UPDATE ${table} SET status = ? WHERE id = ? AND status != ?`)
      .bind(status, id, status)
      .run();
    // Deciding twice is a no-op, so nobody is emailed twice and no duplicate event is created.
    if (r.meta.changes === 0) return json({ ok: true });
    if (table === "members") {
      if (status === "rejected") {
        await env.DB.prepare(`DELETE FROM sessions WHERE member_id = ?`).bind(id).run();
      }
      const m = await env.DB.prepare(`SELECT email, name FROM members WHERE id = ?`)
        .bind(id)
        .first<{ email: string; name: string }>();
      if (m) {
        const mail =
          status === "approved"
            ? mails.approved(m.name, `${url.origin}/members`)
            : mails.rejected(m.name);
        ctx.waitUntil(sendEmail(env, { to: m.email, ...mail }));
      }
    }
    // An approved hall booking that opted in becomes a public event.
    if (table === "hall_requests" && status === "approved") {
      await env.DB.prepare(
        `INSERT INTO events (title, description, kind, starts_at, ends_at, host_name, host_contact, capacity, source, status)
         SELECT title, COALESCE(details, ''), kind, date || 'T' || start_time, date || 'T' || end_time,
                name, contact, attendees, 'hall', 'approved'
           FROM hall_requests WHERE id = ? AND list_publicly = 1`,
      )
        .bind(id)
        .run();
    }
    return json({ ok: true });
  }
  return json({ error: "not found" }, 404);
}

/** Picks the rate limiter for a POST. Each group is counted separately per IP. */
function limiterFor(env: Env, path: string) {
  if (path === "/api/members/login") return env.AUTH_LIMITER;
  if (/^\/api\/members\/(bookings|events|logout)/.test(path)) return env.ACTION_LIMITER;
  return env.LIMITER;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      if (url.pathname.startsWith("/api/admin/")) return await admin(req, env, url, ctx);
      if (req.method === "POST") {
        const { success } = await limiterFor(env, url.pathname).limit({ key: clientIp(req) });
        if (!success) return json({ error: "too many requests" }, 429);
      }
      const member = await memberRoutes(req, env, url, ctx);
      if (member) return member;
      const h = handlers[`${req.method} ${url.pathname}`];
      if (!h) return json({ error: "not found" }, 404);
      return await h(req, env);
    } catch (e) {
      if (e instanceof Silent) return json({ ok: true }, 201);
      if (e instanceof Invalid) return json({ error: e.message }, 400);
      if (e instanceof Full) return json({ error: "submissions are paused" }, 503);
      console.error(e);
      return json({ error: "server error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
