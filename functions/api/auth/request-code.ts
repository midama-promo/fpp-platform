
import { db, json, sha256, type Env } from '../../_lib/auth';

export const onRequestPost = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) => {
  let stage = 'initialization';

  try {
    stage = 'environment check';

    const missing = [
      !env.DATABASE_URL && 'DATABASE_URL',
      !env.SESSION_SECRET && 'SESSION_SECRET',
      !env.RESEND_API_KEY && 'RESEND_API_KEY',
      !env.EMAIL_FROM && 'EMAIL_FROM',
    ].filter(Boolean);

    if (missing.length) {
      console.error('OTP configuration missing:', missing);
      return json({ error: 'Sign-in service is not configured correctly.' }, 503);
    }

    stage = 'request validation';

    const body = await request.json() as { email?: unknown };

    if (
      typeof body.email !== 'string' ||
      body.email.trim().length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
    ) {
      return json({ error: 'Enter a valid email address.' }, 400);
    }

    const email = body.email.trim().toLowerCase();

    stage = 'database connection';

    const sql = db(env);

    const users = await sql`
      SELECT "id"
      FROM "User"
      WHERE "email" = ${email}
      AND "isActive" = TRUE
      LIMIT 1
    `;

    // Return the same response for unknown and known accounts.
    if (!users.length) {
      return json({ ok: true });
    }

    stage = 'rate limit check';

    const recent = await sql`
      SELECT COUNT(*)::int AS count
      FROM "OtpCode"
      WHERE "email" = ${email}
      AND "createdAt" >= NOW() - INTERVAL '15 minutes'
    `;

    if (Number(recent[0]?.count ?? 0) >= 5) {
      return json({
        error: 'Too many login codes requested. Please try again later.',
      }, 429);
    }

    stage = 'code creation';

    const random = new Uint32Array(1);
    crypto.getRandomValues(random);

    const code = String(random[0] % 1000000).padStart(6, '0');
    const codeHash = await sha256(`${env.SESSION_SECRET}:${code}`);
    const id = crypto.randomUUID();

    await sql`
      INSERT INTO "OtpCode"
        ("id", "email", "codeHash", "expiresAt", "attempts", "createdAt")
      VALUES (
        ${id},
        ${email},
        ${codeHash},
        NOW() + INTERVAL '10 minutes',
        0,
        NOW()
      )
    `;

    stage = 'email delivery';

    const mail = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [email],
        subject: 'Your FPP sign-in code',
        text: `Your Further Processing Project sign-in code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
      }),
    });

    if (!mail.ok) {
      const providerError = await mail.text();

      console.error('Resend email rejected:', {
        status: mail.status,
        response: providerError,
      });

      return json({
        error: 'The email provider could not send your sign-in code. Please try again later.',
      }, 503);
    }

    return json({ ok: true });
  } catch (error) {
    console.error('OTP request failed:', {
      stage,
      error: error instanceof Error ? error.message : String(error),
    });

    return json({
      error: 'Unable to send a sign-in code right now. Please try again later.',
    }, 503);
  }
};
