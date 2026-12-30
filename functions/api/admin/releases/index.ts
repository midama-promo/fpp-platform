import { currentUser, db, json, type Env } from '../../../_lib/auth';

export const onRequestGet = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') {
      return json({ error: 'Administrator access required.' }, 403);
    }

    const sql = db(env);
    const releases = await sql`
      SELECT
        r."id",
        r."title",
        r."primaryArtistName",
        r."catalogueNumber",
        r."upc",
        r."genre",
        r."type",
        r."status",
        r."releaseDate",
        r."createdAt",
        r."updatedAt",
        r."correctionReason",
        r."rejectionReason",
        r."presaveUrl",
        r."smartlinkUrl",
        u."email" AS "clientEmail",
        u."name" AS "clientName",
        COUNT(t."id")::int AS "trackCount"
      FROM "Release" r
      JOIN "User" u ON u."id" = r."ownerId"
      LEFT JOIN "Track" t ON t."releaseId" = r."id"
      GROUP BY r."id", u."email", u."name"
      ORDER BY r."updatedAt" DESC
    `;

    return json({ releases });
  } catch (error) {
    console.error('Admin releases list failed:', error);
    return json({ error: 'Could not load review queue.' }, 500);
  }
};
