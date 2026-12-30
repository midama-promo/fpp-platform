import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { currentUser, db, json, type Env } from '../../../_lib/auth';
import {
  ASSET_BUCKET,
  SIGNED_DOWNLOAD_TTL_SECONDS,
  createR2Client,
  hasR2Config,
  sanitizeDownloadFilename,
} from '../../../_lib/r2';

const INLINE_MIME_TYPES: Record<string, string[]> = {
  COVER_ART: ['image/jpeg', 'image/png', 'image/webp'],
  AUDIO: ['audio/mpeg'],
  INSTRUMENTAL: ['audio/mpeg'],
};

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

    if (!hasR2Config(env)) {
      return json(
        { error: 'File storage is not configured in this environment.' },
        503
      );
    }

    const url = new URL(request.url);
    const assetId = url.searchParams.get('assetId')?.trim();
    const wantInline = url.searchParams.get('inline') === '1';

    if (!assetId || assetId.length > 120) {
      return json({ error: 'Asset ID is required.' }, 400);
    }

    const sql = db(env);
    const rows = await sql`
      SELECT a."objectKey", a."fileName", a."mimeType", a."kind"
      FROM "Asset" a
      JOIN "Release" r ON r."id" = a."releaseId"
      WHERE a."id" = ${assetId}
      LIMIT 1
    `;

    if (!rows.length) {
      return json({ error: 'Asset not found.' }, 404);
    }

    const asset = rows[0];
    const objectKey = String(asset.objectKey || '');
    if (
      !objectKey ||
      objectKey.includes('\\') ||
      objectKey.split('/').some((part) => part === '..')
    ) {
      return json({ error: 'Invalid asset location.' }, 400);
    }

    const safeName = sanitizeDownloadFilename(String(asset.fileName || 'file'));
    const kind = String(asset.kind || '');
    if (kind === 'VIDEO') {
      return json({ error: 'Video assets are not enabled in FPP.' }, 403);
    }
    const storedMime = String(asset.mimeType || '').split(';')[0].trim().toLowerCase();
    const allowedInlineMimes = INLINE_MIME_TYPES[kind] || [];
    const responseMime = allowedInlineMimes.includes(storedMime)
      ? storedMime
      : 'application/octet-stream';
    const disposition =
      wantInline && allowedInlineMimes.includes(storedMime)
        ? `inline; filename="${safeName}"`
        : `attachment; filename="${safeName}"`;

    const s3 = createR2Client(env);
    const signedUrl = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: ASSET_BUCKET,
        Key: objectKey,
        ResponseContentDisposition: disposition,
        ResponseContentType: responseMime,
      }),
      { expiresIn: SIGNED_DOWNLOAD_TTL_SECONDS }
    );

    return new Response(null, {
      status: 302,
      headers: {
        Location: signedUrl,
        'Cache-Control': 'no-store, private',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Admin asset download failed:', error);
    return json({ error: 'Could not prepare asset download.' }, 500);
  }
};
