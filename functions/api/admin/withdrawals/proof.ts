import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { currentUser, db, json, type Env } from '../../../_lib/auth';

const BUCKET = 'fpp-platform-files';
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
function client(env: Env) {
  return new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
}
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const body = await request.json() as any;
    const withdrawalId = String(body.withdrawalId || '');
    const sql = db(env);
    const rows = await sql`SELECT "id" FROM "Withdrawal" WHERE "id"=${withdrawalId} LIMIT 1`;
    if (!rows.length) return json({ error: 'Withdrawal not found.' }, 404);
    const s3 = client(env);
    if (!body.objectKey) {
      const fileName = String(body.fileName || '').trim().replace(/[^\w.\-]+/g, '_').slice(0, 120);
      const mimeType = String(body.mimeType || '');
      const sizeBytes = Number(body.sizeBytes);
      if (!fileName || !TYPES.includes(mimeType) || !Number.isSafeInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > 20 * 1024 * 1024) return json({ error: 'Payment proof must be a PDF, JPG, PNG or WebP file up to 20 MB.' }, 400);
      const objectKey = `withdrawals/${withdrawalId}/${crypto.randomUUID()}-${fileName}`;
      const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: BUCKET, Key: objectKey, ContentType: mimeType }), { expiresIn: 900 });
      return json({ uploadUrl, objectKey, headers: { 'Content-Type': mimeType } });
    }
    const objectKey = String(body.objectKey);
    if (!objectKey.startsWith(`withdrawals/${withdrawalId}/`)) return json({ error: 'Invalid payment proof location.' }, 400);
    const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: objectKey }));
    if (!head.ContentLength || head.ContentLength > 20 * 1024 * 1024 || !TYPES.includes(String(head.ContentType || ''))) return json({ error: 'Payment proof file is invalid.' }, 400);
    await sql`UPDATE "Withdrawal" SET "proofAssetKey"=${objectKey},"updatedAt"=NOW() WHERE "id"=${withdrawalId}`;
    return json({ ok: true, objectKey });
  } catch (error) {
    console.error('Withdrawal proof upload failed:', error);
    return json({ error: 'Could not upload payment proof.' }, 500);
  }
};
