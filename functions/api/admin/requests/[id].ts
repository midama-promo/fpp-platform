import { currentUser, db, json, type Env } from '../../../_lib/auth';
import { displayName, sendFppTemplate } from '../../../_lib/email';

export const onRequestPatch = async ({ request, env, params }: {
  request: Request;
  env: Env;
  params: { id: string };
}) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);

    const body = await request.json() as any;
    const status = String(body.status || '');
    const note = String(body.adminNote || '').trim().slice(0, 4000) || null;
    const sql = db(env);

    const oac = await sql`
      SELECT o."id", o."userId", o."status", u."email", u."name"
      FROM "OacRequest" o
      JOIN "User" u ON u."id" = o."userId"
      WHERE o."id" = ${params.id}
      LIMIT 1
    `;
    if (oac.length) {
      if (!['SUBMITTED', 'IN_PROCESS', 'COMPLETED', 'REJECTED'].includes(status)) {
        return json({ error: 'Invalid OAC status.' }, 400);
      }
      await sql`
        UPDATE "OacRequest"
        SET "status"=${status}, "adminNote"=${note}, "updatedAt"=NOW()
        WHERE "id"=${params.id}
      `;
      const emailSent = String(oac[0].status) !== status
        ? await sendFppTemplate(env, String(oac[0].email), '403285ef-8e21-45bf-a9ab-f60015f2711b', {
            CLIENT_NAME: displayName(oac[0].name),
            STATUS: status.replaceAll('_', ' '),
            STATUS_MESSAGE: status === 'COMPLETED'
              ? 'Your request has been marked as completed.'
              : status === 'REJECTED'
                ? 'Your request could not be approved. Please review the note below.'
                : status === 'IN_PROCESS'
                  ? 'Your request is now being reviewed.'
                  : 'Your request has been received.',
            ADMIN_NOTE: note || 'No additional note was provided.',
            APP_URL: env.APP_URL || 'https://fpp.midamapromo.co.za',
          }, `fpp-oac-status:${params.id}:${oac[0].status}:${status}`)
        : false;
      return json({ ok: true, emailSent });
    }

    const takedown = await sql`SELECT "id" FROM "TakedownRequest" WHERE "id"=${params.id} LIMIT 1`;
    if (takedown.length) {
      return json({ error: 'Takedown statuses are managed from the release-processing interface.' }, 409);
    }

    const withdrawal = await sql`
      SELECT w."id", w."proofAssetKey", w."status", w."amount", w."currency",
             u."email", u."name"
      FROM "Withdrawal" w
      JOIN "User" u ON u."id"=w."userId"
      WHERE w."id"=${params.id}
      LIMIT 1
    `;
    if (withdrawal.length) {
      if (!['PENDING', 'PROCESSING', 'COMPLETED', 'REJECTED'].includes(status)) {
        return json({ error: 'Invalid withdrawal status.' }, 400);
      }
      if (status === 'COMPLETED' && !withdrawal[0].proofAssetKey) {
        return json({ error: 'Upload payment proof before marking this withdrawal completed.' }, 400);
      }
      await sql`
        UPDATE "Withdrawal"
        SET "status"=${status}, "adminNote"=${note}, "updatedAt"=NOW()
        WHERE "id"=${params.id}
      `;
      const emailSent = String(withdrawal[0].status) !== status
        ? await sendFppTemplate(env, String(withdrawal[0].email), 'a794502d-3223-4b45-91fd-7c6636b36546', {
            CLIENT_NAME: displayName(withdrawal[0].name),
            STATUS: status,
            AMOUNT: Number(withdrawal[0].amount || 0).toFixed(2),
            CURRENCY: String(withdrawal[0].currency || 'USD'),
            ADMIN_NOTE: note || 'No additional note was provided.',
            APP_URL: status === 'COMPLETED'
              ? `${env.APP_URL || 'https://fpp.midamapromo.co.za'}/dashboard/royalties`
              : (env.APP_URL || 'https://fpp.midamapromo.co.za'),
          }, `fpp-withdrawal-status:${params.id}:${withdrawal[0].status}:${status}`)
        : false;
      return json({ ok: true, emailSent });
    }

    return json({ error: 'Request not found.' }, 404);
  } catch (error) {
    console.error(error);
    return json({ error: 'Could not update request.' }, 500);
  }
};
