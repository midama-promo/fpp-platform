import { currentUser, json, readCookie, type Env } from '../../_lib/auth';

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ user: null }, 401);
    return json({ user, impersonating: Boolean(readCookie(request, 'fpp_admin_session')) });
  } catch (error) {
    console.error('Session lookup failed', error);
    return json({ error: 'Unable to verify your session.' }, 503);
  }
};
