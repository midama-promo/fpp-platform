import { db, type Env } from './auth';

type TemplateVariables = Record<string, string | number>;

export async function sendFppTemplate(
  env: Env,
  to: string | string[],
  templateId: string,
  variables: TemplateVariables,
  idempotencyKey?: string,
) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    console.error('FPP email not sent: Resend configuration is missing.');
    return false;
  }

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    };
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: Array.isArray(to) ? to : [to],
        template: { id: templateId, variables },
      }),
    });

    if (!response.ok) {
      console.error('Resend template send failed:', templateId, response.status, await response.text());
      return false;
    }
    return true;
  } catch (error) {
    console.error('FPP email send failed:', templateId, error);
    return false;
  }
}

export async function getFppAdminEmails(env: Env): Promise<string[]> {
  try {
    const sql = db(env);
    const rows = await sql`
      SELECT "email" FROM "User"
      WHERE "role" = 'ADMIN' AND "isActive" = TRUE
      ORDER BY "createdAt" ASC
    `;
    return rows.map((row: any) => String(row.email || '').trim()).filter(Boolean);
  } catch (error) {
    console.error('Could not load FPP admin notification recipients:', error);
    return [];
  }
}

export function displayName(name: unknown, fallback = 'there') {
  const value = String(name || '').trim();
  return value || fallback;
}
