import {
  currentUser,
  db,
  json,
  readCookie,
  sha256,
  type Env,
} from '../../../../_lib/auth';

export const onRequestPost = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) => {
  try {
    const adminToken = readCookie(request, 'fpp_admin_session');
    if (!adminToken) {
      return json({ error: 'No active impersonation session.' }, 409);
    }

    const clientToken = readCookie(request, 'fpp_session');
    const sql = db(env);

    // Always look up the impersonated user ID before deleting so we can audit exit.
    const impersonatedUser = clientToken
      ? await currentUser(request, env).catch(() => null)
      : null;

    if (clientToken) {
      await sql`
        DELETE FROM "Session"
        WHERE "tokenHash" = ${await sha256(clientToken)}
      `;
    }

    const adminRequest = new Request(request.url, {
      headers: { Cookie: `fpp_session=${adminToken}` },
    });
    const admin = await currentUser(adminRequest, env);

    if (!admin || admin.role !== 'ADMIN') {
      const expiredResponse = json(
        {
          error: 'The original administrator session has expired. Please sign in again.',
          redirect: '/login',
        },
        401
      );
      expiredResponse.headers.append(
        'Set-Cookie',
        'fpp_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
      );
      expiredResponse.headers.append(
        'Set-Cookie',
        'fpp_admin_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
      );
      return expiredResponse;
    }

    try {
      await sql`
        INSERT INTO "AuditLog" ("id", "actorId", "action", "entityType", "entityId", "metadata", "createdAt")
        VALUES (
          ${crypto.randomUUID()},
          ${admin.id},
          'CLIENT_IMPERSONATION_ENDED',
          'User',
          ${impersonatedUser ? String(impersonatedUser.id) : String(admin.id)},
          ${JSON.stringify({
            targetEmail: impersonatedUser ? impersonatedUser.email : null,
          })}::jsonb,
          NOW()
        )
      `;
    } catch (auditError) {
      console.error('Could not write impersonation exit audit log:', auditError);
    }

    const response = json({ ok: true, redirect: '/admin' });
    response.headers.append(
      'Set-Cookie',
      `fpp_session=${adminToken}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
    );
    response.headers.append(
      'Set-Cookie',
      'fpp_admin_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
    );
    return response;
  } catch (error) {
    console.error('Exiting impersonation failed:', error);
    return json({ error: 'Could not restore administrator session.' }, 500);
  }
};
