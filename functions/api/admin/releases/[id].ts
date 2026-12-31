import { currentUser, db, json, type Env } from '../../../_lib/auth';
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { isValidHttpsUrl } from '../../../_lib/r2';

const STATUSES = [
  'IN_REVIEW',
  'CORRECTIONS_REQUIRED',
  'PROCESSING',
  'DELIVERED',
  'LIVE',
  'REJECTED',
] as const;

const WORK_TYPES = new Set([
  'ORIGINAL',
  'COVER',
  'AI_ASSISTED',
  'FULLY_AI_GENERATED',
]);

const CREDIT_ROLES = new Set(['COMPOSER', 'PRODUCER', 'LYRICIST', 'PERFORMER']);

/**
 * Valid status transitions enforcing the FPP release progression:
 * IN_REVIEW -> PROCESSING -> DELIVERED -> LIVE
 * Admins can always re-save the current status when editing metadata or links.
 */
const ALLOWED_TRANSITIONS: Record<string, Set<string>> = {
  DRAFT: new Set(['IN_REVIEW', 'CORRECTIONS_REQUIRED', 'REJECTED']),
  SUBMITTED: new Set(['IN_REVIEW', 'CORRECTIONS_REQUIRED', 'REJECTED']),
  IN_REVIEW: new Set(['IN_REVIEW', 'CORRECTIONS_REQUIRED', 'PROCESSING', 'REJECTED']),
  CORRECTIONS_REQUIRED: new Set([
    'CORRECTIONS_REQUIRED',
    'IN_REVIEW',
    'PROCESSING',
    'REJECTED',
  ]),
  PROCESSING: new Set([
    'PROCESSING',
    'IN_REVIEW',
    'CORRECTIONS_REQUIRED',
    'DELIVERED',
    'REJECTED',
  ]),
  DELIVERED: new Set(['DELIVERED', 'PROCESSING', 'LIVE', 'REJECTED']),
  LIVE: new Set(['LIVE', 'DELIVERED', 'REJECTED']),
  REJECTED: new Set(['REJECTED', 'IN_REVIEW']),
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
        u."email"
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
    if (old.hasTakedown) {
      return json({ error: 'This release has a takedown request. Manage its lifecycle from Service Requests.' }, 409);
    }
    const allowedNext = ALLOWED_TRANSITIONS[previousStatus] ?? new Set(STATUSES);
    if (!allowedNext.has(status)) {
      return json(
        {
          error: `Cannot move release from ${previousStatus.replaceAll('_', ' ')} directly to ${status.replaceAll('_', ' ')}. Follow the progression: IN REVIEW → PROCESSING → DELIVERED → LIVE.`,
        },
        409
      );
    }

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

    if ((status === 'CORRECTIONS_REQUIRED' || status === 'REJECTED') && !reason) {
      return json(
        {
          error:
            status === 'REJECTED'
              ? 'Please explain why this release is being rejected.'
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

    try {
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
    } catch (error) {
      console.error('Could not write release audit log:', error);
    }

    let emailSent = false;
    if (env.RESEND_API_KEY && env.EMAIL_FROM) {
      try {
        const message =
          status === 'LIVE'
            ? `Your release "${newTitle}" is now live. Smartlink: ${nextSmartlinkUrl || ''}`
            : status === 'DELIVERED'
              ? `Your release "${newTitle}" has been delivered to stores. Pre-save link: ${nextPresaveUrl || ''}`
              : status === 'CORRECTIONS_REQUIRED'
                ? `Your release "${newTitle}" needs corrections:\n\n${reason}`
                : status === 'REJECTED'
                  ? `Your release "${newTitle}" was rejected.\n\nReason:\n${reason}`
                  : `Your release "${newTitle}" is now ${status.toLowerCase().replaceAll('_', ' ')}.`;

        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: env.EMAIL_FROM,
            to: [old.email],
            subject: `FPP release update: ${newTitle}`,
            text: `${message}\n\nSign in to your FPP workspace:\n${env.APP_URL || 'https://fpp-platform.pages.dev'}`,
          }),
        });

        if (!response.ok) {
          console.error(
            'Resend rejected status email:',
            response.status,
            await response.text()
          );
        } else {
          emailSent = true;
        }
      } catch (error) {
        console.error('Status email failed:', error);
      }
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

export const onRequestDelete = async ({ request, env, params }: { request: Request; env: Env; params: { id: string } }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);

    const sql = db(env);
    const rows = await sql`
      SELECT r."id", r."status", r."royaltyCount", r."royaltyEligible", r."streamCount",
             (SELECT COUNT(*)::int FROM "StreamReport" sr WHERE sr."releaseId" = r."id") AS "streamReportCount",
             (SELECT COUNT(*)::int FROM "TakedownRequest" td WHERE td."releaseId" = r."id") AS "takedownCount"
      FROM "Release" r WHERE r."id" = ${params.id} LIMIT 1
    `;
    if (!rows.length) return json({ error: 'Release not found.' }, 404);
    const release = rows[0];
    if (String(release.status) !== 'SUBMITTED') {
      return json({ error: 'Only releases with status exactly SUBMITTED can be deleted.' }, 409);
    }
    if (release.royaltyEligible || Number(release.royaltyCount || 0) !== 0 || Number(release.streamCount || 0) !== 0 || Number(release.streamReportCount || 0) > 0 || Number(release.takedownCount || 0) > 0) {
      return json({ error: 'This release has financial or historical records and is protected from deletion.' }, 409);
    }

    const assets = await sql`SELECT "objectKey" FROM "Asset" WHERE "releaseId" = ${params.id}`;
    // Conditional delete rechecks status and financial guards to prevent a race.
    const deleted = await sql`
      DELETE FROM "Release" r
      WHERE r."id" = ${params.id}
        AND r."status" = 'SUBMITTED'
        AND r."royaltyEligible" = FALSE
        AND r."royaltyCount" = 0
        AND r."streamCount" = 0
        AND NOT EXISTS (SELECT 1 FROM "StreamReport" sr WHERE sr."releaseId" = r."id")
        AND NOT EXISTS (SELECT 1 FROM "TakedownRequest" td WHERE td."releaseId" = r."id")
      RETURNING r."id"
    `;
    if (!deleted.length) return json({ error: 'The release changed or became protected. Refresh and try again.' }, 409);

    try {
      await sql`
        INSERT INTO "AuditLog" ("id", "actorId", "action", "entityType", "entityId", "metadata", "createdAt")
        VALUES (${crypto.randomUUID()}, ${user.id}, 'RELEASE_DELETED', 'Release', ${params.id}, ${JSON.stringify({ previousStatus: 'SUBMITTED', assetCount: assets.length })}::jsonb, NOW())
      `;
    } catch (auditError) {
      console.error('Release deletion audit log failed:', auditError);
    }

    let storageCleanupComplete = true;
    if (assets.length && env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY) {
      const client = new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
      for (const asset of assets) {
        try {
          await client.send(new DeleteObjectCommand({ Bucket: 'fpp-platform-files', Key: String(asset.objectKey) }));
        } catch (storageError) {
          storageCleanupComplete = false;
          console.error('Deleted release but could not clean up its R2 object:', storageError);
        }
      }
    } else if (assets.length) {
      storageCleanupComplete = false;
    }
    return json({ ok: true, storageCleanupComplete, message: storageCleanupComplete ? 'Release deleted.' : 'Release deleted from FPP. One or more storage objects may require cleanup.' });
  } catch (error) {
    console.error('Release deletion failed:', error);
    return json({ error: 'Could not delete release.' }, 500);
  }
};
