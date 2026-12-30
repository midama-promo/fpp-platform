import { currentUser, db, json, type Env } from '../../../_lib/auth';
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const admin = await currentUser(request, env);
    if (!admin) return json({ error: 'Please sign in.' }, 401);
    if (admin.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const body = await request.json() as any;
    const releaseId = String(body.releaseId || '');
    const sql = db(env);
    const releases = await sql`SELECT "id" FROM "Release" WHERE "id"=${releaseId} AND "isLegacyCatalogue"=TRUE LIMIT 1`;
    if (!releases.length) return json({ error: 'Legacy release not found.' }, 404);
    const [cover, tracks] = await Promise.all([
      sql`SELECT "id" FROM "Asset" WHERE "releaseId"=${releaseId} AND "kind"='COVER_ART' LIMIT 1`,
      sql`SELECT "id" FROM "Track" WHERE "releaseId"=${releaseId} ORDER BY "trackNumber"`,
    ]);
    if (!cover.length || !tracks.length) return json({ error: 'Upload cover artwork and add at least one track before completing the catalogue entry.' }, 400);
    await sql`UPDATE "Release" SET "status"='IN_REVIEW',"updatedAt"=NOW() WHERE "id"=${releaseId}`;
    return json({ ok: true, status: 'IN_REVIEW' });
  } catch (error) {
    console.error(error);
    return json({ error: 'Could not complete legacy catalogue registration.' }, 500);
  }
};
