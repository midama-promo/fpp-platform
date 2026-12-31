import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { currentUser, db, json, type Env } from '../../_lib/auth';

const BUCKET_NAME = 'fpp-platform-files';

const ALLOWED_TYPES: Record<string, string[]> = {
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
      fileName?: string;
      mimeType?: string;
      sizeBytes?: number;
      kind?: string;
    };

    try {
      body = await request.json();
    } catch {
      return json({ error: 'Invalid request body.' }, 400);
    }

    const { releaseId, fileName, mimeType, sizeBytes, kind } = body;

    if (
      typeof releaseId !== 'string' ||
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
      !fileName.trim() ||
      fileName.length > 255 ||
      mimeType.length > 100
    ) {
      return json({ error: 'Invalid release or file information.' }, 400);
    }

    if (!Object.prototype.hasOwnProperty.call(ALLOWED_TYPES, kind)) {
      return json({ error: 'Unsupported asset type.' }, 400);
    }

    if (
      ((kind === 'AUDIO' || kind === 'INSTRUMENTAL') && !fileName.toLowerCase().endsWith('.mp3')) ||
      !ALLOWED_TYPES[kind].includes(mimeType) ||
      sizeBytes <= 0 ||
      sizeBytes > MAX_SIZES[kind]
    ) {
      return json({ error: 'File type or size is not allowed.' }, 400);
    }

    const sql = db(env);

    // Client uploads are permitted only for their own Draft releases.
    // Admin access remains available for authorised administrative workflows.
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
        {
          error:
            'Release not found or you do not have permission to upload to it.',
        },
        404
      );
    }

    const safeFileName = fileName
      .trim()
      .replace(/[^\w.\-]+/g, '_')
      .slice(0, 120);

    if (!safeFileName) {
      return json({ error: 'Invalid filename.' }, 400);
    }

    const objectKey = `releases/${releaseId}/${crypto.randomUUID()}-${safeFileName}`;

    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    });

    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: objectKey,
      ContentType: mimeType,
    });

    const expiresIn = 900;

    const uploadUrl = await getSignedUrl(s3, command, {
      expiresIn,
    });

    return json({
      uploadUrl,
      objectKey,
      method: 'PUT',
      expiresIn,
      headers: {
        'Content-Type': mimeType,
      },
    });
  } catch (error) {
    console.error('Upload URL generation failed:', error);

    return json(
      { error: 'Unable to prepare your upload.' },
      500
    );
  }
};