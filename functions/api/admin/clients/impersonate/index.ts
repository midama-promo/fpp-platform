import {
  currentUser,
  db,
  json,
  readCookie,
  sha256,
  type Env,
} from '../../../../_lib/auth';

const IMPERSONATION_MAX_AGE_SECONDS = 7200; // 2 hours

export const onRequestPost = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) => {
  try {
    const admin = await currentUser(request, env);
    if (!admin || admin.role !== 'ADMIN') {
      return json({ error: 'Administrator access required.' }, 403);
    }

    if (readCookie(request, 'fpp_admin_session')) {
      return json(
        { error: 'An impersonation session is already active. Exit it first.' },
        409
      );
    }

    let body: { clientId?: unknown };
    try {
      body = (await request.json()) as { clientId?: unknown };
    } catch {
      return json({ error: 'Invalid request body.' }, 400);
    }

    const clientId = String(body.clientId || '').trim();
    if (!clientId || clientId.length > 120) {
      return json({ error: 'A valid client account ID is required.' }, 400);
    }

    const sql = db(env);
    const clients = await sql`
      SELECT "id", "email"
      FROM "User"
      WHERE "id" = ${clientId}
        AND "role" = 'CLIENT'
        AND "isActive" = TRUE
      LIMIT 1
    `;
    if (!clients.length) {
      return json({ error: 'Active client account not found.' }, 404);
    }

    const adminToken = readCookie(request, 'fpp_session');
    if (!adminToken) {
      return json({ error: 'Admin session is missing.' }, 401);
    }

    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const clientToken = Array.from(bytes, (value) =>
      value.toString(16).padStart(2, '0')
    ).join('');
    const clientHash = await sha256(clientToken);

    await sql`
      INSERT INTO "Session" ("id", "userId", "tokenHash", "expiresAt", "createdAt")
      VALUES (
        ${crypto.randomUUID()},
        ${clientId},
        ${clientHash},
        NOW() + INTERVAL '2 hours',
        NOW()
      )
    `;

    await sql`
      INSERT INTO "AuditLog" ("id", "actorId", "action", "entityType", "entityId", "metadata", "createdAt")
      VALUES (
        ${crypto.randomUUID()},
        ${admin.id},
        'CLIENT_IMPERSONATION_STARTED',
        'User',
        ${clientId},
        ${JSON.stringify({ targetEmail: clients[0].email })}::jsonb,
        NOW()
      )
    `;

    const response = json({ ok: true, redirect: '/dashboard' });
    response.headers.append(
      'Set-Cookie',
      `fpp_session=${clientToken}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${IMPERSONATION_MAX_AGE_SECONDS}`
    );
    response.headers.append(
      'Set-Cookie',
      `fpp_admin_session=${adminToken}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${IMPERSONATION_MAX_AGE_SECONDS}`
    );
    return response;
  } catch (error) {
    console.error('Client impersonation failed:', error);
    return json({ error: 'Could not open client view.' }, 500);
  }
};
