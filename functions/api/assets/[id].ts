import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { currentUser, db, json, type Env } from '../../_lib/auth';

const BUCKET_NAME = 'fpp-platform-files';

export const onRequestDelete = async ({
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
    if (!user) return json({ error: 'Please sign in first.' }, 401);

    const sql = db(env);
    const rows = user.role === 'ADMIN'
      ? await sql`
          SELECT a."id", a."releaseId", a."kind", a."objectKey",
                 r."ownerId", r."status"
          FROM "Asset" a
          JOIN "Release" r ON r."id" = a."releaseId"
          WHERE a."id" = ${params.id}
          LIMIT 1
        `
      : await sql`
          SELECT a."id", a."releaseId", a."kind", a."objectKey",
                 r."ownerId", r."status"
          FROM "Asset" a
          JOIN "Release" r ON r."id" = a."releaseId"
          WHERE a."id" = ${params.id} AND r."ownerId" = ${user.id}
          LIMIT 1
        `;

    if (!rows.length) return json({ error: 'File not found.' }, 404);
    const asset = rows[0];
    if (String(asset.status) !== 'DRAFT') {
      return json({ error: 'Files can only be removed while the release is a draft.' }, 409);
    }
    const kind = String(asset.kind);
    if (!['COVER_ART', 'AUDIO', 'INSTRUMENTAL'].includes(kind)) {
      return json({ error: 'This file type cannot be removed here.' }, 400);
    }

    if (kind === 'AUDIO') {
      await sql`UPDATE "Track" SET "audioAssetId" = NULL, "updatedAt" = NOW()
                WHERE "releaseId" = ${asset.releaseId} AND "audioAssetId" = ${asset.id}`;
    } else if (kind === 'INSTRUMENTAL') {
      await sql`UPDATE "Track" SET "instrumentalAssetId" = NULL, "updatedAt" = NOW()
                WHERE "releaseId" = ${asset.releaseId} AND "instrumentalAssetId" = ${asset.id}`;
    }

    await sql`DELETE FROM "Asset" WHERE "id" = ${asset.id} AND "releaseId" = ${asset.releaseId}`;

    // The database link is removed first. If R2 cleanup fails, the object is
    // orphaned but no longer downloadable through FPP because its Asset row is gone.
    try {
      const client = new S3Client({
        region: 'auto',
        endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        },
      });
      await client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: String(asset.objectKey) }));
    } catch (storageError) {
      console.error('Removed asset link but R2 cleanup failed:', storageError);
    }

    return json({ ok: true });
  } catch (error) {
    console.error('Asset removal failed:', error);
    return json({ error: 'Could not remove this file. Please try again.' }, 500);
  }
};
