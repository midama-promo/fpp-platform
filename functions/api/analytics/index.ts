import { currentUser, db, json, type Env } from '../../_lib/auth';

const dateOnly = (value: unknown) => value instanceof Date ? value.toISOString().slice(0, 10) : String(value || '').slice(0, 10);

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    const sql = db(env);
    const releases = await sql`
      SELECT r."id", r."title", r."primaryArtistName", r."type", r."releaseDate",
             r."status", cover."id" AS "coverAssetId",
             COALESCE((
               SELECT STRING_AGG(DISTINCT a."name", ', ')
               FROM "TrackArtist" ta JOIN "Artist" a ON a."id" = ta."artistId"
               JOIN "Track" t ON t."id" = ta."trackId"
               WHERE t."releaseId" = r."id" AND ta."role" = 'PRIMARY'
             ), r."primaryArtistName") AS "artistName"
      FROM "Release" r
      LEFT JOIN LATERAL (
        SELECT a."id" FROM "Asset" a
        WHERE a."releaseId" = r."id" AND a."kind" = 'COVER_ART'
        ORDER BY a."createdAt" DESC LIMIT 1
      ) cover ON TRUE
      WHERE r."ownerId" = ${user.id} AND r."status" = 'LIVE'
      ORDER BY r."updatedAt" DESC
    `;
    const reports = await sql`
      SELECT sr."id", sr."releaseId", sr."weekStart", sr."weekEnd",
             sr."spotifyStreams", sr."youtubeStreams", sr."updatedAt"
      FROM "StreamReport" sr
      JOIN "Release" r ON r."id" = sr."releaseId"
      WHERE r."ownerId" = ${user.id} AND r."status" = 'LIVE'
      ORDER BY sr."weekStart" ASC
    `;
    const byRelease = new Map<string, any[]>();
    for (const report of reports) {
      const list = byRelease.get(String(report.releaseId)) || [];
      list.push({
        id: report.id,
        weekStart: dateOnly(report.weekStart),
        weekEnd: dateOnly(report.weekEnd),
        spotifyStreams: Number(report.spotifyStreams || 0),
        youtubeStreams: Number(report.youtubeStreams || 0),
        totalStreams: Number(report.spotifyStreams || 0) + Number(report.youtubeStreams || 0),
        updatedAt: report.updatedAt,
      });
      byRelease.set(String(report.releaseId), list);
    }
    const analytics = releases.map((release: any) => {
      const history = byRelease.get(String(release.id)) || [];
      const latest = history[history.length - 1] || null;
      return {
        ...release,
        // null means no admin report has been recorded; never imply zero streams.
        spotifyStreams: history.length ? history.reduce((sum, item) => sum + item.spotifyStreams, 0) : null,
        youtubeStreams: history.length ? history.reduce((sum, item) => sum + item.youtubeStreams, 0) : null,
        totalStreams: history.length ? history.reduce((sum, item) => sum + item.totalStreams, 0) : null,
        reportingPeriod: latest ? { start: latest.weekStart, end: latest.weekEnd } : null,
        lastUpdated: history.reduce((latestUpdate: any, item: any) => !latestUpdate || new Date(item.updatedAt).getTime() > new Date(latestUpdate).getTime() ? item.updatedAt : latestUpdate, null as any),
        latestWeek: latest,
        history,
      };
    });
    return json({ releases: analytics });
  } catch (error) {
    console.error('Client streams analytics failed:', error);
    return json({ error: 'Could not load streams analytics.' }, 500);
  }
};
