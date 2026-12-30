import { currentUser, db, json, type Env } from '../../../_lib/auth';

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const admin = await currentUser(request, env);
    if (!admin) return json({ error: 'Please sign in.' }, 401);
    if (admin.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const clientId = new URL(request.url).searchParams.get('clientId');
    if (!clientId) return json({ error: 'Client ID is required.' }, 400);
    const sql = db(env);
    const clients = await sql`SELECT "id" FROM "User" WHERE "id"=${clientId} AND "role"='CLIENT' LIMIT 1`;
    if (!clients.length) return json({ error: 'Client not found.' }, 404);
    const artists = await sql`SELECT "id","name","spotifyUrl","appleMusicUrl" FROM "Artist" WHERE "ownerId"=${clientId} ORDER BY "name"`;
    return json({ artists });
  } catch (error) {
    console.error(error);
    return json({ error: 'Could not load this client’s saved artists.' }, 500);
  }
};
