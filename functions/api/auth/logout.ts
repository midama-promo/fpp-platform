import { db, json, readCookie, sha256, type Env } from '../../_lib/auth';

export const onRequestPost = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) => {
  const clearCookies = (res: Response) => {
    res.headers.append(
      'Set-Cookie',
      'fpp_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
    );
    res.headers.append(
      'Set-Cookie',
      'fpp_admin_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
    );
    return res;
  };

  try {
    const raw = readCookie(request, 'fpp_session');
    const adminRaw = readCookie(request, 'fpp_admin_session');
    const sql = db(env);

    if (raw) {
      await sql`DELETE FROM "Session" WHERE "tokenHash" = ${await sha256(raw)}`;
    }
    if (adminRaw) {
      await sql`DELETE FROM "Session" WHERE "tokenHash" = ${await sha256(adminRaw)}`;
    }

    return clearCookies(json({ ok: true }, 200));
  } catch (error) {
    console.error('Logout failed', error);
    return clearCookies(json({ error: 'Unable to sign out.' }, 503));
  }
};
