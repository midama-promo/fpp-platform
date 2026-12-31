import { currentUser, db, json, type Env } from '../../../_lib/auth';

const dateOnly = (value: unknown) => value instanceof Date ? value.toISOString().slice(0, 10) : String(value || '').slice(0, 10);

function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`));
}

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const sql = db(env);
    const releases = await sql`
      SELECT r."id", r."title", r."primaryArtistName", r."status", u."name" AS "clientName", u."email" AS "clientEmail",
             cover."id" AS "coverAssetId", latest."spotifyStreams" AS "latestSpotifyStreams",
             latest."youtubeStreams" AS "latestYoutubeStreams", latest."weekStart" AS "latestWeekStart",
             latest."weekEnd" AS "latestWeekEnd", latest."updatedAt" AS "latestUpdatedAt"
      FROM "Release" r
      JOIN "User" u ON u."id" = r."ownerId"
      LEFT JOIN LATERAL (
        SELECT a."id" FROM "Asset" a WHERE a."releaseId" = r."id" AND a."kind" = 'COVER_ART'
        ORDER BY a."createdAt" DESC LIMIT 1
      ) cover ON TRUE
      LEFT JOIN LATERAL (
        SELECT sr."spotifyStreams", sr."youtubeStreams", sr."weekStart", sr."weekEnd", sr."updatedAt"
        FROM "StreamReport" sr WHERE sr."releaseId" = r."id"
        ORDER BY sr."weekStart" DESC LIMIT 1
      ) latest ON TRUE
      WHERE r."status" = 'LIVE'
      ORDER BY r."updatedAt" DESC
    `;
    const recent = await sql`
      SELECT sr."id", sr."releaseId", sr."weekStart", sr."weekEnd", sr."spotifyStreams", sr."youtubeStreams", sr."updatedAt",
             r."title" AS "releaseTitle", u."email" AS "clientEmail"
      FROM "StreamReport" sr JOIN "Release" r ON r."id" = sr."releaseId"
      JOIN "User" u ON u."id" = r."ownerId"
      WHERE r."status" = 'LIVE'
      ORDER BY sr."weekStart" DESC, sr."updatedAt" DESC
    `;
    return json({
      releases: releases.map((item: any) => ({ ...item,
        latestSpotifyStreams: item.latestSpotifyStreams == null ? null : Number(item.latestSpotifyStreams),
        latestYoutubeStreams: item.latestYoutubeStreams == null ? null : Number(item.latestYoutubeStreams),
        latestWeekStart: item.latestWeekStart ? dateOnly(item.latestWeekStart) : null,
        latestWeekEnd: item.latestWeekEnd ? dateOnly(item.latestWeekEnd) : null,
        latestUpdatedAt: item.latestUpdatedAt || null,
        latestTotalStreams: item.latestSpotifyStreams == null ? null : Number(item.latestSpotifyStreams) + Number(item.latestYoutubeStreams || 0),
      })),
      recent: recent.map((item: any) => ({ ...item, weekStart: dateOnly(item.weekStart), weekEnd: dateOnly(item.weekEnd), spotifyStreams: Number(item.spotifyStreams || 0), youtubeStreams: Number(item.youtubeStreams || 0) }))
    });
  } catch (error) {
    console.error('Admin streams analytics failed:', error);
    return json({ error: 'Could not load analytics reporting.' }, 500);
  }
};

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const body = await request.json() as any;
    const releaseId = String(body.releaseId || '').trim();
    const weekStart = body.weekStart;
    const spotifyRaw = String(body.spotifyStreams ?? '').trim();
    const youtubeRaw = String(body.youtubeStreams ?? '').trim();
    const spotifyStreams = Number(spotifyRaw);
    const youtubeStreams = Number(youtubeRaw);
    if (!releaseId || !validDate(weekStart) || !/^\d+$/.test(spotifyRaw) || !/^\d+$/.test(youtubeRaw) || !Number.isSafeInteger(spotifyStreams) || spotifyStreams < 0 || !Number.isSafeInteger(youtubeStreams) || youtubeStreams < 0) {
      return json({ error: 'Select a Live release, a valid week start and non-negative whole-number stream figures.' }, 400);
    }
    const start = new Date(`${weekStart}T00:00:00.000Z`);
    if (start.toISOString().slice(0, 10) !== weekStart) return json({ error: 'Enter a real calendar date for the reporting week.' }, 400);
    if (start.getUTCDay() !== 1) return json({ error: 'The reporting period must start on a Monday.' }, 400);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    const weekEnd = end.toISOString().slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (weekEnd > today) return json({ error: 'A reporting week can only be submitted after it has ended.' }, 400);

    const sql = db(env);
    // One row per release/week. Corrections update the existing row in place,
    // preserving the original id and createdAt while refreshing figures,
    // editor attribution and updatedAt.
    const id = crypto.randomUUID();
    const saved = await sql`
      WITH eligible_release AS (
        SELECT r."id" FROM "Release" r
        WHERE r."id" = ${releaseId} AND r."status" = 'LIVE'
        FOR UPDATE
      )
      INSERT INTO "StreamReport" ("id", "releaseId", "weekStart", "weekEnd", "spotifyStreams", "youtubeStreams", "reportedById", "createdAt", "updatedAt")
      SELECT ${id}, r."id", ${weekStart}::date, ${weekEnd}::date, ${spotifyStreams}, ${youtubeStreams}, ${user.id}, NOW(), NOW()
      FROM eligible_release r
      ON CONFLICT ("releaseId", "weekStart") DO UPDATE SET
        "weekEnd" = EXCLUDED."weekEnd",
        "spotifyStreams" = EXCLUDED."spotifyStreams",
        "youtubeStreams" = EXCLUDED."youtubeStreams",
        "reportedById" = EXCLUDED."reportedById",
        "updatedAt" = NOW()
      RETURNING "id", (xmax = 0) AS "created"
    `;
    if (!saved.length) return json({ error: 'The selected release is no longer Live or does not exist.' }, 404);
    const savedId = String(saved[0].id);
    const created = saved[0].created === true;
    return json({ ok: true, id: savedId, weekStart, weekEnd, created, updated: !created }, created ? 201 : 200);
  } catch (error) {
    console.error('Weekly stream report submission failed:', error);
    return json({ error: 'Could not save the weekly stream report.' }, 500);
  }
};
