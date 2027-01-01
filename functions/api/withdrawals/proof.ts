import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { currentUser, db, json, type Env } from '../../_lib/auth';
import {
  ASSET_BUCKET,
  SIGNED_DOWNLOAD_TTL_SECONDS,
  createR2Client,
  hasR2Config,
} from '../../_lib/r2';

/** Client-only, owner-scoped access to a completed withdrawal's payment proof. */
export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    const withdrawalId = new URL(request.url).searchParams.get('withdrawalId')?.trim();
    if (!withdrawalId || withdrawalId.length > 120) {
      return json({ error: 'A valid withdrawal ID is required.' }, 400);
    }
    const sql = db(env);
    const rows = await sql`
      SELECT "proofAssetKey", "status"
      FROM "Withdrawal"
      WHERE "id"=${withdrawalId} AND "userId"=${user.id}
      LIMIT 1
    `;
    if (!rows.length) return json({ error: 'Withdrawal not found or access denied.' }, 404);
    if (String(rows[0].status) !== 'COMPLETED' || !rows[0].proofAssetKey) {
      return json({ error: 'Payment proof is available after the withdrawal is completed.' }, 404);
    }
    if (!hasR2Config(env)) return json({ error: 'File storage is not configured.' }, 503);
    const objectKey = String(rows[0].proofAssetKey);
    if (!objectKey.startsWith(`withdrawals/${withdrawalId}/`) || objectKey.includes('..') || objectKey.includes('\\')) {
      return json({ error: 'Invalid payment proof location.' }, 400);
    }
    const signedUrl = await getSignedUrl(
      createR2Client(env),
      new GetObjectCommand({
        Bucket: ASSET_BUCKET,
        Key: objectKey,
        ResponseContentDisposition: 'attachment; filename="FPP-payment-proof"',
      }),
      { expiresIn: SIGNED_DOWNLOAD_TTL_SECONDS }
    );
    return new Response(null, {
      status: 302,
      headers: { Location: signedUrl, 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch (error) {
    console.error('Client withdrawal proof download failed:', error);
    return json({ error: 'Could not prepare payment proof download.' }, 500);
  }
};
