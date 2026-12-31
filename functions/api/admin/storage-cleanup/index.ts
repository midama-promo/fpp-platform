import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { currentUser, db, json, type Env } from '../../../_lib/auth';

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const sql = db(env);
    const pending = await sql`SELECT "id", "objectKey", "reason", "attempts", "lastError", "createdAt", "updatedAt" FROM "StorageCleanup" ORDER BY "createdAt" ASC`;
    return json({ pending });
  } catch (error) {
    console.error('Storage cleanup queue read failed:', error);
    return json({ error: 'Could not load storage cleanup queue.' }, 500);
  }
};

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) {
      return json({ error: 'Cloudflare R2 credentials are not configured.' }, 503);
    }
    const sql = db(env);
    const pending = await sql`SELECT "id", "objectKey", "attempts" FROM "StorageCleanup" ORDER BY "createdAt" ASC LIMIT 100`;
    const client = new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
    let cleaned = 0;
    let failed = 0;
    for (const item of pending) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: 'fpp-platform-files', Key: String(item.objectKey) }));
        await sql`DELETE FROM "StorageCleanup" WHERE "id" = ${item.id}`;
        cleaned++;
      } catch (error) {
        failed++;
        const detail = error instanceof Error ? error.message.slice(0, 1000) : 'Unknown R2 delete error';
        await sql`UPDATE "StorageCleanup" SET "attempts" = "attempts" + 1, "lastError" = ${detail}, "updatedAt" = NOW() WHERE "id" = ${item.id}`;
      }
    }
    return json({ ok: true, attempted: pending.length, cleaned, failed });
  } catch (error) {
    console.error('Storage cleanup retry failed:', error);
    return json({ error: 'Could not retry storage cleanup.' }, 500);
  }
};
