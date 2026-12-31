import { HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { currentUser, db, json, type Env } from '../../_lib/auth';

const BUCKET_NAME = 'fpp-platform-files';

const ALLOWED_KINDS = [
  'AUDIO',
  'INSTRUMENTAL',
  'COVER_ART',
  'PAYMENT_PROOF',
  'OTHER',
];

const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  AUDIO: ['audio/mpeg'],
  INSTRUMENTAL: ['audio/mpeg'],
  COVER_ART: ['image/jpeg', 'image/png', 'image/webp'],
  PAYMENT_PROOF: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ],
  OTHER: ['application/pdf'],
};

const MAX_SIZES: Record<string, number> = {
  AUDIO: 500 * 1024 * 1024,
  INSTRUMENTAL: 500 * 1024 * 1024,
  COVER_ART: 20 * 1024 * 1024,
  PAYMENT_PROOF: 20 * 1024 * 1024,
  OTHER: 20 * 1024 * 1024,
};

export const onRequestPost = async ({
  request,
  env,
}: {
  request: Request;
  env: Env;
}) => {
  try {
    const user = await currentUser(request, env);

    if (!user) {
      return json({ error: 'Please sign in first.' }, 401);
    }

    let body: {
      releaseId?: string;
      objectKey?: string;
      fileName?: string;
      mimeType?: string;
      sizeBytes?: number;
      kind?: string;
      trackId?: string;
    };

    try {
      body = await request.json();
    } catch {
      return json({ error: 'Invalid request body.' }, 400);
    }

    const {
      releaseId,
      objectKey,
      fileName,
      mimeType,
      sizeBytes,
      kind,
      trackId,
    } = body;

    if (
      typeof releaseId !== 'string' ||
      typeof objectKey !== 'string' ||
      typeof fileName !== 'string' ||
      typeof mimeType !== 'string' ||
      typeof sizeBytes !== 'number' ||
      !Number.isSafeInteger(sizeBytes) ||
      typeof kind !== 'string'
    ) {
      return json({ error: 'Missing or invalid file information.' }, 400);
    }

    if (
      !releaseId.trim() ||
      !objectKey.trim() ||
      !fileName.trim() ||
      fileName.length > 255 ||
      mimeType.length > 100 ||
      objectKey.length > 1024 ||
      !ALLOWED_KINDS.includes(kind) ||
      sizeBytes <= 0
    ) {
      return json({ error: 'Invalid upload information.' }, 400);
    }

    if (
      ((kind === 'AUDIO' || kind === 'INSTRUMENTAL') && !fileName.toLowerCase().endsWith('.mp3')) ||
      !ALLOWED_MIME_TYPES[kind] ||
      !ALLOWED_MIME_TYPES[kind].includes(mimeType) ||
      sizeBytes > MAX_SIZES[kind]
    ) {
      return json({ error: 'File type or size is not allowed.' }, 400);
    }

    const isTrackAudio =
      kind === 'AUDIO' || kind === 'INSTRUMENTAL';

    if (isTrackAudio && (typeof trackId !== 'string' || !trackId.trim())) {
      return json(
        { error: 'A valid track must be selected for audio uploads.' },
        400
      );
    }

    if (
      trackId !== undefined &&
      (typeof trackId !== 'string' || !trackId.trim())
    ) {
      return json({ error: 'Invalid track.' }, 400);
    }

    const expectedPrefix = `releases/${releaseId}/`;

    if (
      !objectKey.startsWith(expectedPrefix) ||
      objectKey.includes('\\') ||
      objectKey.split('/').some((part) => part === '..')
    ) {
      return json({ error: 'Invalid file location.' }, 400);
    }

    const sql = db(env);

    // Re-check ownership and operational status at completion time. A signed
    // URL issued while Draft must not be usable to attach an asset after the
    // client release has moved to another status.
    const releases = await sql`
      SELECT "id", "status"
      FROM "Release"
      WHERE "id" = ${releaseId}
        AND ("ownerId" = ${user.id} OR ${user.role} = 'ADMIN')
        AND (${user.role} = 'ADMIN' OR "status" = 'DRAFT')
      LIMIT 1
    `;

    if (releases.length === 0) {
      return json(
        { error: 'Release not found or you do not have permission.' },
        404
      );
    }

    if (trackId) {
      const tracks = await sql`
        SELECT "id"
        FROM "Track"
        WHERE "id" = ${trackId}
          AND "releaseId" = ${releaseId}
        LIMIT 1
      `;

      if (tracks.length === 0) {
        return json(
          { error: 'Track not found in this release.' },
          404
        );
      }
    }

    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    });

    const uploadedFile = await s3.send(
      new HeadObjectCommand({
        Bucket: BUCKET_NAME,
        Key: objectKey,
      })
    );

    const actualMime = String(uploadedFile.ContentType || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const expectedMime = mimeType.split(';')[0].trim().toLowerCase();

    if (
      uploadedFile.ContentLength !== sizeBytes ||
      actualMime !== expectedMime
    ) {
      return json(
        { error: 'Uploaded file details do not match the request.' },
        400
      );
    }

    const assetId = crypto.randomUUID();
    const cleanFileName = fileName.trim();

    // Final, atomic eligibility check at asset registration. This closes the
    // gap between the initial authorisation check and the R2 HEAD request.
    const registered = await sql`
      WITH eligible_release AS (
        SELECT "id"
        FROM "Release"
        WHERE "id" = ${releaseId}
          AND ("ownerId" = ${user.id} OR ${user.role} = 'ADMIN')
          AND (${user.role} = 'ADMIN' OR "status" = 'DRAFT')
        FOR UPDATE
      )
      INSERT INTO "Asset" (
        "id", "releaseId", "kind", "objectKey", "fileName", "mimeType", "sizeBytes"
      )
      SELECT ${assetId}, eligible_release."id", ${kind}, ${objectKey}, ${cleanFileName}, ${mimeType}, ${sizeBytes}
      FROM eligible_release
      RETURNING "id"
    `;
    if (registered.length === 0) {
      return json({ error: 'The release is no longer eligible for this upload.' }, 409);
    }

    if (trackId && kind === 'AUDIO') {
      const updatedTracks = await sql`
        WITH eligible_release AS (
          SELECT r."id" FROM "Release" r
          WHERE r."id" = ${releaseId}
            AND (r."ownerId" = ${user.id} OR ${user.role} = 'ADMIN')
            AND (${user.role} = 'ADMIN' OR r."status" = 'DRAFT')
          FOR UPDATE
        )
        UPDATE "Track"
        SET "audioAssetId" = ${assetId}, "updatedAt" = NOW()
        WHERE "id" = ${trackId}
          AND "releaseId" = ${releaseId}
          AND EXISTS (SELECT 1 FROM eligible_release)
        RETURNING "id"
      `;

      if (updatedTracks.length === 0) {
        await sql`
          DELETE FROM "Asset"
          WHERE "id" = ${assetId}
        `;

        return json(
          { error: 'The audio file could not be linked to its track.' },
          404
        );
      }
    }

    if (trackId && kind === 'INSTRUMENTAL') {
      const updatedTracks = await sql`
        WITH eligible_release AS (
          SELECT r."id" FROM "Release" r
          WHERE r."id" = ${releaseId}
            AND (r."ownerId" = ${user.id} OR ${user.role} = 'ADMIN')
            AND (${user.role} = 'ADMIN' OR r."status" = 'DRAFT')
          FOR UPDATE
        )
        UPDATE "Track"
        SET "instrumentalAssetId" = ${assetId}, "updatedAt" = NOW()
        WHERE "id" = ${trackId}
          AND "releaseId" = ${releaseId}
          AND EXISTS (SELECT 1 FROM eligible_release)
        RETURNING "id"
      `;

      if (updatedTracks.length === 0) {
        await sql`
          DELETE FROM "Asset"
          WHERE "id" = ${assetId}
        `;

        return json(
          { error: 'The instrumental could not be linked to its track.' },
          404
        );
      }
    }

    return json({
      success: true,
      asset: {
        id: assetId,
        releaseId,
        kind,
        trackId: trackId ?? null,
        fileName: cleanFileName,
        mimeType,
        sizeBytes,
      },
    });
  } catch (error) {
    console.error('Upload completion failed:', error);

    return json(
      { error: 'Unable to verify and register the uploaded file.' },
      500
    );
  }
};