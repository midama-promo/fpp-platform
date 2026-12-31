import { currentUser, db, json, type Env } from '../../_lib/auth';
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';

const WORK_TYPES = new Set([
  'ORIGINAL',
  'COVER',
  'AI_ASSISTED',
  'FULLY_AI_GENERATED',
]);

export const onRequestGet = async ({
  request,
  env,
  params,
}: {
  request: Request;
  env: Env;
  params: { id: string };
}) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);

    const sql = db(env);
    const rows =
      user.role === 'ADMIN'
        ? await sql`
            SELECT r.*, u."email" AS "clientEmail", u."name" AS "clientName",
                   EXISTS (SELECT 1 FROM "TakedownRequest" td WHERE td."releaseId" = r."id") AS "hasTakedown"
            FROM "Release" r
            JOIN "User" u ON u."id" = r."ownerId"
            WHERE r."id" = ${params.id}
            LIMIT 1
          `
        : await sql`
            SELECT r.*,
                   EXISTS (SELECT 1 FROM "TakedownRequest" td WHERE td."releaseId" = r."id") AS "hasTakedown"
            FROM "Release" r
            WHERE r."id" = ${params.id}
              AND r."ownerId" = ${user.id}
            LIMIT 1
          `;

    if (!rows.length) return json({ error: 'Release not found.' }, 404);

    const tracks = await sql`
      SELECT
        t.*,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', c."id",
                'role', c."role",
                'firstName', c."firstName",
                'lastName', c."lastName",
                'instrument', c."instrument"
              )
            )
            FROM "TrackCredit" c
            WHERE c."trackId" = t."id"
          ),
          '[]'::json
        ) AS credits,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', a."id",
                'name', a."name",
                'role', ta."role"
              )
            )
            FROM "TrackArtist" ta
            JOIN "Artist" a ON a."id" = ta."artistId"
            WHERE ta."trackId" = t."id"
          ),
          '[]'::json
        ) AS artists
      FROM "Track" t
      WHERE t."releaseId" = ${params.id}
      ORDER BY t."trackNumber"
    `;

    const assets = await sql`
      SELECT
        a."id",
        a."kind",
        COALESCE(
          (
            SELECT t."id"
            FROM "Track" t
            WHERE t."audioAssetId" = a."id"
               OR t."instrumentalAssetId" = a."id"
            LIMIT 1
          ),
          NULL
        ) AS "trackId",
        a."fileName",
        a."mimeType",
        a."sizeBytes",
        a."createdAt"
      FROM "Asset" a
      WHERE a."releaseId" = ${params.id}
      ORDER BY a."createdAt" DESC
    `;

    const primaryArtists = await sql`
      SELECT a."id", a."name", a."spotifyUrl", a."appleMusicUrl"
      FROM "Artist" a
      JOIN "_PrimaryArtists" pa ON pa."A" = a."id"
      WHERE pa."B" = ${params.id}
      ORDER BY a."name"
    `;
    const takedownRows = await sql`
      SELECT "id", "status", "adminNote", "reason", "createdAt", "updatedAt"
      FROM "TakedownRequest" WHERE "releaseId" = ${params.id}
      ORDER BY "createdAt" DESC LIMIT 1
    `;

    return json({ release: rows[0], tracks, assets, primaryArtists, takedown: takedownRows[0] || null });
  } catch (error) {
    console.error('Release GET failed:', error);
    return json({ error: 'Could not load release.' }, 500);
  }
};

export const onRequestPatch = async ({
  request,
  env,
  params,
}: {
  request: Request;
  env: Env;
  params: { id: string };
}) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);

    const sql = db(env);
    const own =
      user.role === 'ADMIN'
        ? await sql`SELECT "id", "ownerId", "status", "correctionFields" FROM "Release" WHERE "id" = ${params.id} LIMIT 1`
        : await sql`SELECT "id", "ownerId", "status", "correctionFields" FROM "Release" WHERE "id" = ${params.id} AND "ownerId" = ${user.id} LIMIT 1`;

    if (!own.length) return json({ error: 'Release not found.' }, 404);

    const releaseOwnerId = String(own[0].ownerId);
    const status = String(own[0].status);

    if (user.role !== 'ADMIN' && !['DRAFT', 'CORRECTIONS_REQUIRED'].includes(status)) {
      return json(
        { error: 'Only drafts or releases requiring corrections can be edited.' },
        409
      );
    }

    const fields = Array.isArray(own[0].correctionFields)
      ? own[0].correctionFields.map(String)
      : [];
    const can = (field: string) =>
      user.role === 'ADMIN' || status === 'DRAFT' || fields.includes(field);

    if (
      user.role !== 'ADMIN' &&
      status === 'CORRECTIONS_REQUIRED' &&
      fields.length === 0
    ) {
      return json(
        {
          error:
            'The administrator has not enabled any fields for correction. Please contact support.',
        },
        409
      );
    }

    const body = (await request.json()) as Record<string, any>;

    if (body.rightsConfirmed === true) {
      await sql`UPDATE "Release" SET "rightsConfirmedAt" = NOW(), "updatedAt" = NOW() WHERE "id" = ${params.id}`;
    }

    if (body.title !== undefined && can('release.title')) {
      const nextTitle = String(body.title).trim();
      if (!nextTitle || nextTitle.length > 200) {
        return json({ error: 'Release title must be between 1 and 200 characters.' }, 400);
      }
      await sql`UPDATE "Release" SET "title" = ${nextTitle}, "updatedAt" = NOW() WHERE "id" = ${params.id}`;
    }

    if (body.genre !== undefined && can('release.genre')) {
      await sql`UPDATE "Release" SET "genre" = ${String(body.genre).trim() || null}, "updatedAt" = NOW() WHERE "id" = ${params.id}`;
    }

    if (body.releaseDate !== undefined && can('release.releaseDate')) {
      if (body.releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(body.releaseDate))) {
        return json({ error: 'Invalid release date.' }, 400);
      }
      await sql`UPDATE "Release" SET "releaseDate" = ${body.releaseDate || null}, "updatedAt" = NOW() WHERE "id" = ${params.id}`;
    }

    if (body.label !== undefined && can('release.label')) {
      await sql`UPDATE "Release" SET "label" = ${String(body.label).trim() || 'Mid-Ama Promo'}, "updatedAt" = NOW() WHERE "id" = ${params.id}`;
    }

    if (Array.isArray(body.tracks)) {
      for (const track of body.tracks) {
        if (!track.id) continue;
        const allowed = await sql`
          SELECT "id", "instrumental"
          FROM "Track"
          WHERE "id" = ${track.id} AND "releaseId" = ${params.id}
          LIMIT 1
        `;
        if (!allowed.length) continue;

        if (
          (user.role === 'ADMIN' || status === 'DRAFT') &&
          (Array.isArray(track.primaryArtistIds) || Array.isArray(track.featuredArtistIds))
        ) {
          const primary = Array.isArray(track.primaryArtistIds)
            ? Array.from(new Set(track.primaryArtistIds.map(String)))
            : [];
          const featured = Array.isArray(track.featuredArtistIds)
            ? Array.from(new Set(track.featuredArtistIds.map(String)))
            : [];
          const all = [...new Set([...primary, ...featured])];
          if (all.length) {
            const owned = await sql`
              SELECT "id" FROM "Artist"
              WHERE "ownerId" = ${releaseOwnerId}
                AND "id" = ANY(${all}::text[])
            `;
            if (owned.length !== all.length) {
              return json(
                { error: 'One or more selected artists do not belong to this release account.' },
                400
              );
            }
          }
          await sql`DELETE FROM "TrackArtist" WHERE "trackId" = ${track.id}`;
          for (const artistId of primary) {
            await sql`INSERT INTO "TrackArtist" ("trackId", "artistId", "role") VALUES (${track.id}, ${artistId}, 'PRIMARY') ON CONFLICT DO NOTHING`;
          }
          for (const artistId of featured) {
            await sql`INSERT INTO "TrackArtist" ("trackId", "artistId", "role") VALUES (${track.id}, ${artistId}, 'FEATURED') ON CONFLICT DO NOTHING`;
          }
        }

        if (track.title !== undefined && can('track.title')) {
          await sql`UPDATE "Track" SET "title" = ${String(track.title).trim()}, "updatedAt" = NOW() WHERE "id" = ${track.id}`;
        }
        if (track.isrc !== undefined && can('track.isrc')) {
          await sql`UPDATE "Track" SET "isrc" = ${track.isrc || null}, "updatedAt" = NOW() WHERE "id" = ${track.id}`;
        }
        if (track.workType !== undefined && can('track.workType')) {
          const nextWorkType = String(track.workType || '').toUpperCase();
          if (!WORK_TYPES.has(nextWorkType)) {
            return json({ error: 'Invalid track work type.' }, 400);
          }
          await sql`UPDATE "Track" SET "workType" = ${nextWorkType}::"TrackWorkType", "updatedAt" = NOW() WHERE "id" = ${track.id}`;
        }
        if (track.explicit !== undefined && can('track.explicit')) {
          await sql`UPDATE "Track" SET "explicit" = ${!!track.explicit}, "updatedAt" = NOW() WHERE "id" = ${track.id}`;
        }
        if (track.iswc !== undefined && can('track.iswc')) {
          await sql`UPDATE "Track" SET "iswc" = ${track.iswc || null}, "updatedAt" = NOW() WHERE "id" = ${track.id}`;
        }
        if (track.tiktokStartMs !== undefined && can('track.tiktokStartMs')) {
          const value = track.tiktokStartMs == null ? null : Number(track.tiktokStartMs);
          if (value !== null && (!Number.isInteger(value) || value < 0 || value > 86400000)) {
            return json({ error: 'TikTok start time must be a valid duration.' }, 400);
          }
          await sql`UPDATE "Track" SET "tiktokStartMs" = ${value}, "updatedAt" = NOW() WHERE "id" = ${track.id}`;
        }
        if (track.lyrics !== undefined && can('track.lyrics')) {
          await sql`UPDATE "Track" SET "lyrics" = ${track.lyrics || null}, "updatedAt" = NOW() WHERE "id" = ${track.id}`;
        }
        if (Array.isArray(track.credits) && can('track.credits')) {
          await sql`DELETE FROM "TrackCredit" WHERE "trackId" = ${track.id}`;
          for (const credit of track.credits) {
            const role = String(credit.role || '').toUpperCase();
            if (!['COMPOSER', 'PRODUCER', 'LYRICIST', 'PERFORMER'].includes(role)) continue;
            if (role === 'LYRICIST' && Boolean(allowed[0].instrumental)) continue;
            if (
              String(credit.firstName || '').trim() &&
              String(credit.lastName || '').trim()
            ) {
              await sql`
                INSERT INTO "TrackCredit" ("id", "trackId", "role", "firstName", "lastName", "instrument")
                VALUES (
                  ${crypto.randomUUID()},
                  ${track.id},
                  ${role},
                  ${String(credit.firstName).trim().slice(0, 100)},
                  ${String(credit.lastName).trim().slice(0, 100)},
                  ${String(credit.instrument || '').trim().slice(0, 100) || null}
                )
              `;
            }
          }
        }
      }
    }

    return json({ ok: true });
  } catch (error) {
    console.error('Release PATCH failed:', error);
    return json({ error: 'Could not save release changes.' }, 500);
  }
};


export const onRequestDelete = async ({ request, env, params }: { request: Request; env: Env; params: { id: string } }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'CLIENT') return json({ error: 'Only the owning client can delete a release.' }, 403);
    const sql = db(env);
    const existing = await sql`
      SELECT r."id", r."status", r."royaltyEligible", r."royaltyCount",
        EXISTS (SELECT 1 FROM "TakedownRequest" td WHERE td."releaseId" = r."id") AS "hasTakedown",
        EXISTS (SELECT 1 FROM "StreamReport" sr WHERE sr."releaseId" = r."id") AS "hasStreamReports"
      FROM "Release" r WHERE r."id" = ${params.id} AND r."ownerId" = ${user.id} LIMIT 1
    `;
    if (!existing.length) return json({ error: 'Release not found.' }, 404);
    const release = existing[0];
    if (!['DRAFT', 'SUBMITTED'].includes(String(release.status))) {
      return json({ error: 'Only Draft or Submitted releases can be deleted.' }, 409);
    }
    if (release.royaltyEligible || Number(release.royaltyCount || 0) !== 0 || release.hasTakedown || release.hasStreamReports) {
      return json({ error: 'This release has historical or financial records and is protected from deletion.' }, 409);
    }
    const assets = await sql`SELECT "objectKey" FROM "Asset" WHERE "releaseId" = ${params.id}`;
    const deleted = await sql`
      WITH removed_release AS (
        DELETE FROM "Release" r
        WHERE r."id" = ${params.id} AND r."ownerId" = ${user.id}
          AND r."status" IN ('DRAFT', 'SUBMITTED')
          AND r."royaltyEligible" = FALSE AND r."royaltyCount" = 0
          AND NOT EXISTS (SELECT 1 FROM "TakedownRequest" td WHERE td."releaseId" = r."id")
          AND NOT EXISTS (SELECT 1 FROM "StreamReport" sr WHERE sr."releaseId" = r."id")
        RETURNING r."id", r."status"
      ), audit AS (
        INSERT INTO "AuditLog" ("id", "actorId", "action", "entityType", "entityId", "metadata", "createdAt")
        SELECT ${crypto.randomUUID()}, ${user.id}, 'RELEASE_DELETED', 'Release', r."id",
          ${JSON.stringify({ assetCount: assets.length })}::jsonb || jsonb_build_object('previousStatus', r."status"), NOW()
        FROM removed_release r
        RETURNING "id"
      )
      SELECT r."id", r."status" FROM removed_release r CROSS JOIN audit
    `;
    if (!deleted.length) return json({ error: 'The release changed or is protected. Refresh and try again.' }, 409);
    let storageCleanupComplete = true;
    if (assets.length && env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY) {
      const client = new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
      for (const asset of assets) {
        try { await client.send(new DeleteObjectCommand({ Bucket: 'fpp-platform-files', Key: String(asset.objectKey) })); }
        catch (error) {
          storageCleanupComplete = false;
          const detail = error instanceof Error ? error.message.slice(0, 1000) : 'Unknown R2 delete error';
          await sql`INSERT INTO "StorageCleanup" ("id", "objectKey", "reason", "attempts", "lastError", "createdAt", "updatedAt") VALUES (${crypto.randomUUID()}, ${String(asset.objectKey)}, 'RELEASE_DELETED', 1, ${detail}, NOW(), NOW()) ON CONFLICT ("objectKey") DO UPDATE SET "attempts" = "StorageCleanup"."attempts" + 1, "lastError" = EXCLUDED."lastError", "updatedAt" = NOW()`;
          console.error('Release asset cleanup queued for retry:', error);
        }
      }
    } else if (assets.length) {
      storageCleanupComplete = false;
      for (const asset of assets) {
        await sql`INSERT INTO "StorageCleanup" ("id", "objectKey", "reason", "attempts", "lastError", "createdAt", "updatedAt") VALUES (${crypto.randomUUID()}, ${String(asset.objectKey)}, 'RELEASE_DELETED', 0, 'R2 credentials unavailable during release deletion', NOW(), NOW()) ON CONFLICT ("objectKey") DO NOTHING`;
      }
    }
    return json({ ok: true, storageCleanupComplete, message: storageCleanupComplete ? 'Release deleted.' : 'Release deleted from FPP; one or more stored files need cleanup.' });
  } catch (error) {
    console.error('Client release deletion failed:', error);
    return json({ error: 'Could not delete release.' }, 500);
  }
};
