import { db, json, sha256, type Env } from '../../_lib/auth';

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const body = await request.json() as { email?: unknown; code?: unknown };
    if (typeof body.email !== 'string' || typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) {
      return json({ error: 'Enter your email and six-digit code.' }, 400);
    }
    const email = body.email.trim().toLowerCase();
    const sql = db(env);
    const records = await sql`
      SELECT "id", "codeHash", "attempts" FROM "OtpCode"
      WHERE "email" = ${email} AND "purpose"='SIGN_IN' AND "usedAt" IS NULL AND "expiresAt" > NOW()
      ORDER BY "createdAt" DESC LIMIT 1
    `;
    const record = records[0];
    if (!record || Number(record.attempts) >= 5) return json({ error: 'That code is invalid or expired.' }, 400);
    const submittedHash = await sha256(`${env.SESSION_SECRET}:${body.code}`);
    if (submittedHash !== record.codeHash) {
      await sql`UPDATE "OtpCode" SET "attempts" = "attempts" + 1 WHERE "id" = ${record.id}`;
      return json({ error: 'That code is invalid or expired.' }, 400);
    }
    await sql`UPDATE "OtpCode" SET "usedAt" = NOW() WHERE "id" = ${record.id}`;
    const users = await sql`SELECT "id", "role", "isActive" FROM "User" WHERE "email" = ${email} LIMIT 1`;
    const user = users[0];
    if (!user || !user.isActive) return json({ error: 'This account is unavailable.' }, 403);
    const tokenBytes = new Uint8Array(32);
    crypto.getRandomValues(tokenBytes);
    const token = Array.from(tokenBytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const tokenHash = await sha256(token);
    await sql`INSERT INTO "Session" ("id", "userId", "tokenHash", "expiresAt", "createdAt") VALUES (${crypto.randomUUID()}, ${user.id}, ${tokenHash}, NOW() + INTERVAL '7 days', NOW())`;
    const redirect = user.role === 'ADMIN' ? '/admin' : '/dashboard';
    return json({ ok: true, redirect }, 200, {
      'Set-Cookie': `fpp_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`,
    });
  } catch (error) {
    console.error('OTP verification failed', error);
    return json({ error: 'Unable to verify sign-in at this time.' }, 503);
  }
};
