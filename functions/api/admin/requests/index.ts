import { currentUser, db, json, type Env } from '../../../_lib/auth';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

async function decrypt(secret: string, encoded: string) {
  const raw = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  const iv = raw.slice(0, 12);
  const encrypted = raw.slice(12);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encrypted);
  return new TextDecoder().decode(plain);
}

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const sql = db(env);
    const [oac, takedowns, withdrawals] = await Promise.all([
      sql`SELECT o.*,u."email",u."name" FROM "OacRequest" o JOIN "User" u ON u."id"=o."userId" ORDER BY o."createdAt" DESC`,
      sql`SELECT t.*,r."title" AS "releaseTitle",r."status" AS "releaseStatus",u."email",u."name" FROM "TakedownRequest" t JOIN "Release" r ON r."id"=t."releaseId" JOIN "User" u ON u."id"=t."userId" ORDER BY t."createdAt" DESC`,
      sql`SELECT w."id",w."userId",w."amount",w."currency",w."payoutName",w."payoutMethod",w."payoutDetailsEncrypted",w."status",w."adminNote",w."proofAssetKey",w."createdAt",u."email",u."name" FROM "Withdrawal" w JOIN "User" u ON u."id"=w."userId" ORDER BY w."createdAt" DESC`,
    ]);
    const s3 = new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } });
    const safeWithdrawals = await Promise.all(withdrawals.map(async (item: any) => {
      let payoutDetails = '';
      if (item.payoutDetailsEncrypted) {
        try {
          const decoded = JSON.parse(await decrypt(env.SESSION_SECRET, String(item.payoutDetailsEncrypted)));
          // Return only the bank-transfer fields supported by FPP. Never expose
          // legacy or unexpected card/security fields to the admin interface.
          payoutDetails = JSON.stringify({
            accountName: String(decoded.accountName || ''),
            bankName: String(decoded.bankName || ''),
            accountNumber: String(decoded.accountNumber || ''),
            branchCode: String(decoded.branchCode || ''),
            country: String(decoded.country || ''),
          });
        } catch {
          payoutDetails = '[Payout details unavailable]';
        }
      }
      return {
        ...item,
        payoutDetails,
        payoutDetailsEncrypted: undefined,
        proofUrl: item.proofAssetKey ? await getSignedUrl(s3, new GetObjectCommand({ Bucket: 'fpp-platform-files', Key: String(item.proofAssetKey) }), { expiresIn: 900 }).catch(() => null) : null,
      };
    }));
    return json({ oac, takedowns, withdrawals: safeWithdrawals });
  } catch (error) {
    console.error(error);
    return json({ error: 'Could not load service requests.' }, 500);
  }
};
