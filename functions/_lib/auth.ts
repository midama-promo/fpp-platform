import { neon } from '@neondatabase/serverless';

export interface Env {
  DATABASE_URL: string;
  RESEND_API_KEY: string;
  EMAIL_FROM: string;
  SESSION_SECRET: string;
  APP_URL?: string;

  R2_ACCOUNT_ID: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
}

export function db(env: Env) {
  return neon(env.DATABASE_URL);
}

export function readCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get('Cookie') || '';
  for (const part of cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}

export async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
}

export async function currentUser(request: Request, env: Env) {
  const raw = readCookie(request, 'fpp_session');
  if (!raw) return null;

  const tokenHash = await sha256(raw);
  const sql = db(env);

  const rows = await sql`
    SELECT u."id", u."email", u."name", u."role"
    FROM "Session" s
    JOIN "User" u ON u."id" = s."userId"
    WHERE s."tokenHash" = ${tokenHash}
      AND s."expiresAt" > NOW()
      AND u."isActive" = TRUE
    LIMIT 1
  `;

  return rows[0] ?? null;
}

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
  responseHeaders.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}
