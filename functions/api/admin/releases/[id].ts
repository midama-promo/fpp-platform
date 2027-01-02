import { currentUser, db, json, type Env } from '../../../_lib/auth';
import { displayName, sendFppTemplate } from '../../../_lib/email';
import { isValidHttpsUrl } from '../../../_lib/r2';

const STATUSES = [
  'IN_REVIEW',
  'CORRECTIONS_REQUIRED',
  'PROCESSING',
  'DELIVERED',
  'LIVE',
  'TAKEDOWN_REQUESTED',
  'TAKEDOWN_PROCESSING',
  'TAKEDOWN_COMPLETED',
  'TAKEDOWN_REJECTED',
  'REJECTED',
] as const;

const WORK_TYPES = new Set([
  'ORIGINAL',
  'COVER',
  'AI_ASSISTED',
  'FULLY_AI_GENERATED',
]);

const CREDIT_ROLES = new Set(['COMPOSER', 'PRODUCER', 'LYRICIST', 'PERFORMER']);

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
    if (user.role !== 'ADMIN') {
      return json({ error: 'Administrator access required.' }, 403);
    }

    let body: Record<string, any>;
    try {
      body = (await request.json()) as Record<string, any>;
    } catch {
      return json({ error: 'Invalid request body.' }, 400);
    }

    const status = String(body.status || '');
    if (!STATUSES.includes(status as (typeof STATUSES)[number])) {
      return json({ error: 'Invalid release status.' }, 400);
    }

    const sql = db(env);

    // Runtime compatibility guard: some Cloudflare deployments publish the
    // Pages Functions before the Neon migration has been applied. Add the
    // lifecycle enum labels in separate committed statements before using them.
    await sql`ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_REQUESTED'`;
    await sql`ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_PROCESSING'`;
    await sql`ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_COMPLETED'`;
    await sql`ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_REJECTED'`;

    const existing = await sql`
      SELECT
        r."id",
        r."title",
        r."status",
        r."ownerId",
        r."presaveUrl",
        r."smartlinkUrl",
        r."type",
        EXISTS (SELECT 1 FROM "TakedownRequest" td WHERE td."releaseId" = r."id") AS "hasTakedown",
        u."email", u."name" AS "clientName"
      FROM "Release" r
      JOIN "User" u ON u."id" = r."ownerId"
      WHERE r."id" = ${params.id}
      LIMIT 1
    `;

    if (!existing.length) {
      return json({ error: 'Release not found.' }, 404);
    }

    const old = existing[0];
    const previousStatus = String(old.status);


    const nextPresaveUrl =
      body.presaveUrl === undefined
        ? (old.presaveUrl ? String(old.presaveUrl) : null)
        : (String(body.presaveUrl || '').trim() || null);
    const nextSmartlinkUrl =
      body.smartlinkUrl === undefined
        ? (old.smartlinkUrl ? String(old.smartlinkUrl) : null)
        : (String(body.smartlinkUrl || '').trim() || null);

    if (nextPresaveUrl && !isValidHttpsUrl(nextPresaveUrl)) {
      return json({ error: 'Pre-save URL must be a valid HTTPS link.' }, 400);
    }
    if (nextSmartlinkUrl && !isValidHttpsUrl(nextSmartlinkUrl)) {
      return json({ error: 'Smartlink URL must be a valid HTTPS link.' }, 400);
    }

    if (status === 'DELIVERED' && !nextPresaveUrl) {
      return json(
        { error: 'Add a valid HTTPS pre-save URL before marking this release Delivered.' },
        400
      );
    }
    if (status === 'LIVE' && !nextSmartlinkUrl) {
      return json(
        { error: 'Add a valid HTTPS smartlink URL before marking this release Live.' },
        400
      );
    }

    const reason = String(body.correctionReason ?? body.rejectionReason ?? '')
      .trim()
      .slice(0, 5000);

    if ((status === 'CORRECTIONS_REQUIRED' || status === 'REJECTED' || status === 'TAKEDOWN_REJECTED') && !reason) {
      return json(
        {
          error:
            status === 'REJECTED'
              ? 'Please explain why this release is being rejected.'
              : status === 'TAKEDOWN_REJECTED'
                ? 'Explain why the takedown request is being rejected.'
                : 'Explain what the client must correct.',
        },
        400
      );
    }

    const metadata = body.metadata;
    const correctionFields = Array.isArray(body.correctionFields)
      ? body.correctionFields
          .map((v: unknown) => String(v))
          .filter((v: string) => v.length <= 80)
      : [];
    let newTitle = String(old.title);

    if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
      newTitle = String(metadata.title ?? old.title).trim();

      if (!newTitle || newTitle.length > 200) {
        return json(
          { error: 'Release title must be between 1 and 200 characters.' },
          400
        );
      }

      const releaseDate = metadata.releaseDate
        ? String(metadata.releaseDate).trim()
        : null;

      if (releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
        return json({ error: 'Invalid release date. Use YYYY-MM-DD.' }, 400);
      }

      const upc = String(metadata.upc || '').trim() || null;
      if (upc && !/^\d{12,13}$/.test(upc)) {
        return json({ error: 'UPC/EAN must contain 12 or 13 digits.' }, 400);
      }

      const nextType = metadata.type ? String(metadata.type).toUpperCase() : String(old.type);
      if (!['SINGLE', 'EP', 'ALBUM'].includes(nextType)) {
        return json(
          { error: 'Release type must be SINGLE, EP, or ALBUM.' },
          400
        );
      }

      const stores = Array.isArray(metadata.stores)
        ? metadata.stores.map((v: unknown) => String(v).trim()).filter(Boolean)
        : ['ALL_STORES'];

      const territories = Array.isArray(metadata.territories)
        ? metadata.territories.map((v: unknown) => String(v).trim()).filter(Boolean)
        : ['WORLDWIDE'];

      const copyrightYear =
        metadata.copyrightYear !== undefined && metadata.copyrightYear !== '' && metadata.copyrightYear !== null
          ? Number(metadata.copyrightYear)
          : null;
      const phonogramYear =
        metadata.phonogramYear !== undefined && metadata.phonogramYear !== '' && metadata.phonogramYear !== null
          ? Number(metadata.phonogramYear)
          : null;

      if (copyrightYear !== null && (!Number.isInteger(copyrightYear) || copyrightYear < 1900 || copyrightYear > 2100)) {
        return json({ error: 'Copyright year must be a valid 4-digit year.' }, 400);
      }
      if (phonogramYear !== null && (!Number.isInteger(phonogramYear) || phonogramYear < 1900 || phonogramYear > 2100)) {
        return json({ error: 'Phonogram year must be a valid 4-digit year.' }, 400);
      }

      const licenseType =
        metadata.licenseType === 'CREATIVE_COMMONS'
          ? 'CREATIVE_COMMONS'
          : metadata.licenseType === 'COPYRIGHT'
            ? 'COPYRIGHT'
            : null;

      await sql`
        UPDATE "Release"
        SET
          "title" = ${newTitle},
          "primaryArtistName" = ${String(metadata.primaryArtistName || '').trim() || null},
          "type" = ${nextType}::"ReleaseType",
          "genre" = ${String(metadata.genre || '').trim() || null},
          "lyricsLanguage" = ${
            metadata.lyricsLanguage === undefined
              ? (await sql`SELECT "lyricsLanguage" FROM "Release" WHERE "id"=${params.id}`)[0]?.lyricsLanguage ?? null
              : String(metadata.lyricsLanguage || '').trim() || null
          },
          "releaseDate" = ${releaseDate}::date,
          "label" = ${String(metadata.label || 'Mid-Ama Promo').trim().slice(0, 160)},
          "upc" = ${upc},
          "catalogueNumber" = ${
            metadata.catalogueNumber === undefined
              ? (await sql`SELECT "catalogueNumber" FROM "Release" WHERE "id"=${params.id}`)[0]?.catalogueNumber ?? null
              : String(metadata.catalogueNumber || '').trim().slice(0, 80) || null
          },
          "copyrightYear" = COALESCE(${copyrightYear}, "copyrightYear"),
          "copyrightHolder" = CASE WHEN ${metadata.copyrightHolder === undefined} THEN "copyrightHolder" ELSE ${String(metadata.copyrightHolder || '').trim().slice(0, 160) || null} END,
          "phonogramYear" = COALESCE(${phonogramYear}, "phonogramYear"),
          "phonogramHolder" = CASE WHEN ${metadata.phonogramHolder === undefined} THEN "phonogramHolder" ELSE ${String(metadata.phonogramHolder || '').trim().slice(0, 160) || null} END,
          "versionLine" = CASE WHEN ${metadata.versionLine === undefined} THEN "versionLine" ELSE ${String(metadata.versionLine || '').trim().slice(0, 160) || null} END,
          "licenseType" = COALESCE(${licenseType}::"LicenseType", "licenseType"),
          "storeNotes" = CASE WHEN ${metadata.storeNotes === undefined} THEN "storeNotes" ELSE ${String(metadata.storeNotes || '').trim().slice(0, 2000) || null} END,
          "itunesAlbumPricing" = CASE WHEN ${metadata.itunesAlbumPricing === undefined} THEN "itunesAlbumPricing" ELSE ${String(metadata.itunesAlbumPricing || '').trim().slice(0, 80) || null} END,
          "itunesTrackPricing" = CASE WHEN ${metadata.itunesTrackPricing === undefined} THEN "itunesTrackPricing" ELSE ${String(metadata.itunesTrackPricing || '').trim().slice(0, 80) || null} END,
          "youtubeContentId" = CASE WHEN ${typeof metadata.youtubeContentId !== 'boolean'} THEN "youtubeContentId" ELSE ${Boolean(metadata.youtubeContentId)} END,
          "metaRightsManager" = CASE WHEN ${typeof metadata.metaRightsManager !== 'boolean'} THEN "metaRightsManager" ELSE ${Boolean(metadata.metaRightsManager)} END,
          "soundcloudMonetization" = CASE WHEN ${typeof metadata.soundcloudMonetization !== 'boolean'} THEN "soundcloudMonetization" ELSE ${Boolean(metadata.soundcloudMonetization)} END,
          "storeSelection" = ${JSON.stringify(stores)}::jsonb,
          "territories" = ${JSON.stringify(territories)}::jsonb,
          "updatedAt" = NOW()
        WHERE "id" = ${params.id}
      `;
    }

    if (Array.isArray(body.tracks)) {
      for (const track of body.tracks) {
        if (!track?.id) continue;
        const trackId = String(track.id);
        const trackRows = await sql`
          SELECT "id", "title", "instrumental"
          FROM "Track"
          WHERE "id" = ${trackId}
            AND "releaseId" = ${params.id}
          LIMIT 1
        `;
        if (!trackRows.length) continue;

        const isrc =
          track.isrc === undefined ? undefined : String(track.isrc || '').trim();
        if (isrc !== undefined && isrc.length > 20) {
          return json({ error: 'ISRC must be 20 characters or fewer.' }, 400);
        }

        const iswc =
          track.iswc === undefined ? undefined : String(track.iswc || '').trim();
        if (iswc !== undefined && iswc.length > 30) {
          return json({ error: 'ISWC must be 30 characters or fewer.' }, 400);
        }

        const nextTrackTitle =
          track.title === undefined ? undefined : String(track.title || '').trim();
        if (nextTrackTitle !== undefined && (!nextTrackTitle || nextTrackTitle.length > 200)) {
          return json({ error: 'Track title must be between 1 and 200 characters.' }, 400);
        }

        const nextWorkType =
          track.workType === undefined ? undefined : String(track.workType || '').toUpperCase();
        if (nextWorkType !== undefined && !WORK_TYPES.has(nextWorkType)) {
          return json({ error: 'Invalid track work type.' }, 400);
        }

        const nextInstrumental =
          track.instrumental === undefined ? Boolean(trackRows[0].instrumental) : Boolean(track.instrumental);

        let nextTiktokMs: number | null | undefined = undefined;
        if (track.tiktokStartMs !== undefined) {
          if (track.tiktokStartMs === null || track.tiktokStartMs === '') {
            nextTiktokMs = null;
          } else {
            const parsedMs = Number(track.tiktokStartMs);
            if (!Number.isInteger(parsedMs) || parsedMs < 0 || parsedMs > 86400000) {
              return json({ error: 'TikTok start time must be a valid non-negative duration.' }, 400);
            }
            nextTiktokMs = parsedMs;
          }
        }

        await sql`
          UPDATE "Track"
          SET
            "title" = COALESCE(${nextTrackTitle ?? null}, "title"),
            "isrc" = CASE WHEN ${isrc === undefined} THEN "isrc" ELSE ${isrc || null} END,
            "iswc" = CASE WHEN ${iswc === undefined} THEN "iswc" ELSE ${iswc || null} END,
            "workType" = COALESCE(${nextWorkType ?? null}::"TrackWorkType", "workType"),
            "explicit" = CASE WHEN ${track.explicit === undefined} THEN "explicit" ELSE ${Boolean(track.explicit)} END,
            "instrumental" = ${nextInstrumental},
            "tiktokStartMs" = CASE WHEN ${nextTiktokMs === undefined} THEN "tiktokStartMs" ELSE ${nextTiktokMs ?? null} END,
            "lyrics" = CASE
              WHEN ${nextInstrumental} THEN NULL
              WHEN ${track.lyrics === undefined} THEN "lyrics"
              ELSE ${String(track.lyrics || '').slice(0, 50000) || null}
            END,
            "updatedAt" = NOW()
          WHERE "id" = ${trackId}
            AND "releaseId" = ${params.id}
        `;

        if (Array.isArray(track.credits)) {
          await sql`DELETE FROM "TrackCredit" WHERE "trackId" = ${trackId}`;
          for (const credit of track.credits) {
            const role = String(credit?.role || '').toUpperCase();
            if (!CREDIT_ROLES.has(role)) continue;
            if (role === 'LYRICIST' && nextInstrumental) continue;
            const firstName = String(credit?.firstName || '').trim().slice(0, 100);
            const lastName = String(credit?.lastName || '').trim().slice(0, 100);
            if (!firstName || !lastName) continue;
            await sql`
              INSERT INTO "TrackCredit" ("id", "trackId", "role", "firstName", "lastName", "instrument")
              VALUES (
                ${crypto.randomUUID()},
                ${trackId},
                ${role},
                ${firstName},
                ${lastName},
                ${String(credit?.instrument || '').trim().slice(0, 100) || null}
              )
            `;
          }
        }
      }
    }

    if (
      body.royaltyCount !== undefined ||
      body.streamCount !== undefined ||
      body.presaveUrl !== undefined ||
      body.smartlinkUrl !== undefined
    ) {
      const royalty =
        body.royaltyCount === undefined ? null : Number(body.royaltyCount);
      const streams =
        body.streamCount === undefined ? null : Number(body.streamCount);
      if (
        royalty !== null &&
        (!Number.isFinite(royalty) || royalty < 0 || royalty > 1000000000)
      ) {
        return json({ error: 'Enter a valid non-negative royalty amount.' }, 400);
      }
      if (streams !== null && (!Number.isSafeInteger(streams) || streams < 0)) {
        return json({ error: 'Enter a valid non-negative stream count.' }, 400);
      }
      await sql`
        UPDATE "Release"
        SET
          "royaltyCount" = COALESCE(${royalty}, "royaltyCount"),
          "streamCount" = COALESCE(${streams}, "streamCount"),
          "presaveUrl" = ${nextPresaveUrl},
          "smartlinkUrl" = ${nextSmartlinkUrl},
          "updatedAt" = NOW()
        WHERE "id" = ${params.id}
      `;
    }

    if (status.startsWith('TAKEDOWN_')) {
      const requestStatus = status === 'TAKEDOWN_REQUESTED' ? 'SUBMITTED'
        : status === 'TAKEDOWN_PROCESSING' ? 'IN_PROCESS'
        : status === 'TAKEDOWN_COMPLETED' ? 'COMPLETED' : 'REJECTED';

      // Keep the release and its latest takedown request in sync atomically.
      // Requiring the request row here prevents an admin status change from
      // silently updating only the Release when the request record is missing.
      const changed = await sql`
        WITH latest_request AS (
          SELECT "id"
          FROM "TakedownRequest"
          WHERE "releaseId" = ${params.id}
          ORDER BY "createdAt" DESC, "id" DESC
          LIMIT 1
        ), updated_release AS (
          UPDATE "Release"
          SET "status" = ${status}::"ReleaseStatus",
              "correctionReason" = NULL,
              "rejectionReason" = NULL,
              "correctionFields" = '[]'::jsonb,
              "updatedAt" = NOW()
          WHERE "id" = ${params.id}
            AND EXISTS (SELECT 1 FROM latest_request)
          RETURNING "id"
        ), updated_request AS (
          UPDATE "TakedownRequest"
          SET "status" = ${requestStatus}::"RequestStatus",
              "adminNote" = CASE WHEN ${status === 'TAKEDOWN_REJECTED'} THEN ${reason} ELSE "adminNote" END,
              "updatedAt" = NOW()
          WHERE "id" = (SELECT "id" FROM latest_request)
            AND EXISTS (SELECT 1 FROM updated_release)
          RETURNING "id"
        ), audit AS (
          INSERT INTO "AuditLog"
            ("id", "actorId", "action", "entityType", "entityId", "metadata", "createdAt")
          SELECT ${crypto.randomUUID()}, ${user.id}, 'RELEASE_STATUS_UPDATED', 'Release', ${params.id},
            ${JSON.stringify({ previousStatus, newStatus: status, reason: reason || null })}::jsonb, NOW()
          WHERE EXISTS (SELECT 1 FROM updated_request)
          RETURNING "id"
        )
        SELECT "id" FROM updated_request
      `;
      if (!changed.length) {
        return json({ error: 'No takedown request exists for this release. Ask the client to submit a takedown request first.' }, 409);
      }
    } else {
      await sql`
        UPDATE "Release"
        SET
          "status" = ${status}::"ReleaseStatus",
          "royaltyEligible" = CASE WHEN ${status} = 'LIVE' THEN TRUE ELSE "royaltyEligible" END,
          "correctionReason" = ${status === 'CORRECTIONS_REQUIRED' ? reason : null},
          "rejectionReason" = ${status === 'REJECTED' ? reason : null},
          "correctionFields" = ${JSON.stringify(
            status === 'CORRECTIONS_REQUIRED' ? correctionFields : []
          )}::jsonb,
          "updatedAt" = NOW()
        WHERE "id" = ${params.id}
      `;

      await sql`
          INSERT INTO "AuditLog"
            ("id", "actorId", "action", "entityType", "entityId", "metadata", "createdAt")
          VALUES (
            ${crypto.randomUUID()},
            ${user.id},
            'RELEASE_STATUS_UPDATED',
            'Release',
            ${params.id},
            ${JSON.stringify({
              previousStatus,
              newStatus: status,
              reason: reason || null,
            })}::jsonb,
            NOW()
          )
        `;
    }

    let emailSent = false;
    if (previousStatus !== status) {
      const statusLabel = status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
      const statusMessages: Record<string, string> = {
        IN_REVIEW: 'Your release has entered the review queue.',
        PROCESSING: 'Your release is being processed.',
        DELIVERED: 'Your release has been delivered to stores. Store processing times may vary.',
        LIVE: 'Your release is now live. Use the smartlink below to access it.',
        CORRECTIONS_REQUIRED: 'Please review the requested corrections and update your submission.',
        REJECTED: 'Your release has been rejected. Please review the reason below.',
        TAKEDOWN_REQUESTED: 'Your takedown request has been received and is awaiting processing.',
        TAKEDOWN_PROCESSING: 'Your takedown request is being processed.',
        TAKEDOWN_COMPLETED: 'The takedown process has been marked as completed.',
        TAKEDOWN_REJECTED: 'Your takedown request has been rejected. Please review the reason below.',
      };
      const resourceUrl = status === 'LIVE'
        ? (nextSmartlinkUrl || env.APP_URL || 'https://fpp.midamapromo.co.za')
        : status === 'DELIVERED'
          ? (nextPresaveUrl || env.APP_URL || 'https://fpp.midamapromo.co.za')
          : (env.APP_URL || 'https://fpp.midamapromo.co.za');
      const resourceLabel = status === 'LIVE'
        ? 'Open release smartlink'
        : status === 'DELIVERED'
          ? 'Open pre-save link'
          : 'Open your FPP workspace';
      emailSent = await sendFppTemplate(env, old.email, 'ee4040ab-0f9f-425b-8bd0-eba1281c830a', {
        CLIENT_NAME: displayName(old.clientName),
        RELEASE_TITLE: newTitle,
        RELEASE_STATUS: statusLabel,
        STATUS_MESSAGE: statusMessages[status] || 'Your release status has been updated.',
        REASON: reason || 'No additional note was provided.',
        RESOURCE_LINK_LABEL: resourceLabel,
        RESOURCE_LINK_URL: resourceUrl,
        APP_URL: env.APP_URL || 'https://fpp.midamapromo.co.za',
      }, `fpp-release-status:${params.id}:${previousStatus}:${status}`);
    }

    return json({
      ok: true,
      status,
      emailSent,
      message: emailSent
        ? 'Release updated and client notified.'
        : 'Release updated. Email notification was not sent or could not be confirmed.',
    });
  } catch (error) {
    console.error('Admin release update failed:', error);
    return json({ error: 'Could not update release.' }, 500);
  }
};

export const onRequestDelete = async () => json({ error: 'Release deletion is available only to the owning client for Draft or Submitted releases.' }, 403);
