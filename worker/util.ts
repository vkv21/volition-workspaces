/// <reference types="@cloudflare/workers-types" />
import { eventKinds } from "../src/events/types";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Rate limiters, all keyed by client IP (see wrangler.jsonc for the limits). */
  LIMITER: RateLimit; // anonymous form posts and member sign-up
  AUTH_LIMITER: RateLimit; // member log-in attempts
  ACTION_LIMITER: RateLimit; // logged-in member actions (bookings, RSVPs)
  ADMIN_LIMITER: RateLimit; // FAILED admin sign-ins only
  /** Secret. Set with `wrangler secret put ADMIN_TOKEN`. */
  ADMIN_TOKEN?: string;
  /** Secret. Turnstile secret key: `wrangler secret put TURNSTILE_SECRET`. */
  TURNSTILE_SECRET?: string;
  /** Secrets for "Sign in with Google". Optional: the button is hidden when unset. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Secret. Resend API key: `wrangler secret put RESEND_API_KEY`. Emails are only logged without it. */
  RESEND_API_KEY?: string;
  /** Sender, e.g. "Volition Workspaces <hello@yourdomain>". Must be on a domain verified in Resend. */
  EMAIL_FROM?: string;
  /** Where new-membership alerts go. Optional. */
  ADMIN_EMAIL?: string;
}

const KINDS: string[] = eventKinds.map((k) => k.id);
export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export class Invalid extends Error {}
/** Thrown when a review queue is full; answered with 503. */
export class Full extends Error {}

/** Stop accepting new submissions of a kind once this many await review. */
const MAX_PENDING = 200;

export type Body = Record<string, unknown>;

export function str(b: Body, key: string, max: number, required = true): string {
  const v = typeof b[key] === "string" ? (b[key] as string).trim() : "";
  if (required && !v) throw new Invalid(`${key} is required`);
  if (v.length > max) throw new Invalid(`${key} is too long`);
  return v;
}

export function int(
  b: Body,
  key: string,
  min: number,
  max: number,
  required = true,
): number | null {
  if (b[key] === undefined || b[key] === "" || b[key] === null) {
    if (required) throw new Invalid(`${key} is required`);
    return null;
  }
  const n = Number(b[key]);
  if (!Number.isInteger(n) || n < min || n > max) throw new Invalid(`${key} must be ${min}–${max}`);
  return n;
}

export const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME = /^\d{2}:\d{2}$/;

export function pattern(v: string, re: RegExp, key: string) {
  if (!re.test(v)) throw new Invalid(`${key} is invalid`);
  return v;
}

export function kind(b: Body) {
  const k = str(b, "kind", 20);
  if (!KINDS.includes(k)) throw new Invalid("kind is invalid");
  return k;
}

// Chennai is UTC+5:30 and has no DST, so "now" in local time is a fixed offset.
export const nowLocal = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 16);

/**
 * Reads a JSON body. Unless `captcha` is false, also checks the honeypot and the
 * Turnstile token, so every public submission goes through the same gate.
 */
export async function readBody(req: Request, env: Env, captcha = true): Promise<Body> {
  if (Number(req.headers.get("content-length") ?? 0) > 20_000) throw new Invalid("too large");
  let b: unknown;
  try {
    b = await req.json();
  } catch {
    throw new Invalid("invalid JSON");
  }
  if (typeof b !== "object" || b === null || Array.isArray(b)) throw new Invalid("invalid body");
  // Honeypot: real users never fill this hidden field. Pretend success to bots.
  if ((b as Body).website) throw new Silent();
  if (captcha) await verifyTurnstile(req, env, (b as Body)["cf-turnstile-response"]);
  return b as Body;
}

async function verifyTurnstile(req: Request, env: Env, token: unknown) {
  if (!env.TURNSTILE_SECRET) {
    // Fail closed: an unconfigured production site must not accept unchecked posts.
    console.error("TURNSTILE_SECRET is not set");
    throw new Error("turnstile not configured");
  }
  if (typeof token !== "string" || !token || token.length > 2048) {
    throw new Invalid("captcha check failed");
  }
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({
      secret: env.TURNSTILE_SECRET,
      response: token,
      remoteip: req.headers.get("CF-Connecting-IP") ?? "",
    }),
  });
  const out = (await r.json()) as { success?: boolean };
  if (!out.success) throw new Invalid("captcha check failed");
}

export async function ensureQueueSpace(
  env: Env,
  table: "events" | "pitches" | "hall_requests" | "members",
) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM ${table} WHERE status = 'pending'`,
  ).first<{ n: number }>();
  if ((row?.n ?? 0) >= MAX_PENDING) throw new Full();
}

export const clientIp = (req: Request) => req.headers.get("CF-Connecting-IP") ?? "unknown";

export class Silent extends Error {}

export function checkOrigin(req: Request, url: URL) {
  const o = req.headers.get("Origin");
  if (req.method !== "GET" && o && o !== url.origin) throw new Invalid("bad origin");
}
