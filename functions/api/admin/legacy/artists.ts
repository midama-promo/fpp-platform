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


export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const admin = await currentUser(request, env);
    if (!admin) return json({ error: 'Please sign in.' }, 401);
    if (admin.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const body = await request.json() as any;
    const clientId = String(body.clientId || '');
    const name = String(body.name || '').trim();
    if (!clientId) return json({ error: 'Select a client first.' }, 400);
    if (!name || name.length > 160) return json({ error: 'Enter an artist name.' }, 400);
    const sql = db(env);
    const clients = await sql`SELECT "id" FROM "User" WHERE "id"=${clientId} AND "role"='CLIENT' LIMIT 1`;
    if (!clients.length) return json({ error: 'Selected client was not found.' }, 404);
    const duplicate = await sql`SELECT "id" FROM "Artist" WHERE "ownerId"=${clientId} AND LOWER("name")=LOWER(${name}) LIMIT 1`;
    if (duplicate.length) return json({ error: 'This artist is already saved for the selected client.' }, 409);
    const id = crypto.randomUUID();
    await sql`INSERT INTO "Artist" ("id","ownerId","name","spotifyUrl","appleMusicUrl","profileRequest","profileRequestStatus","profileRequestServices","otherLinks","createdAt","updatedAt") VALUES (${id},${clientId},${name},NULL,NULL,FALSE,NULL,'[]'::jsonb,'[]'::jsonb,NOW(),NOW())`;
    return json({ ok: true, artist: { id, name } }, 201);
  } catch (error) {
    console.error('Admin legacy artist creation failed:', error);
    return json({ error: 'Could not save this artist.' }, 500);
  }
};
