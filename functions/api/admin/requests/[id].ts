import { currentUser, db, json, type Env } from '../../../_lib/auth';

export const onRequestPatch = async ({ request, env, params }: { request: Request; env: Env; params: { id: string } }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'ADMIN') return json({ error: 'Administrator access required.' }, 403);
    const body = await request.json() as any;
    const status = String(body.status || '');
    const note = String(body.adminNote || '').slice(0, 4000) || null;
    const sql = db(env);

    const oac = await sql`SELECT "id" FROM "OacRequest" WHERE "id"=${params.id} LIMIT 1`;
    if (oac.length) {
      if (!['SUBMITTED', 'IN_PROCESS', 'COMPLETED', 'REJECTED'].includes(status)) return json({ error: 'Invalid OAC status.' }, 400);
      if(status==='REJECTED'&&!note)return json({error:'A rejection reason is required.'},400);
      await sql`UPDATE "OacRequest" SET "status"=${status},"adminNote"=${note},"updatedAt"=NOW() WHERE "id"=${params.id}`;
      return json({ ok: true });
    }
    const takedown = await sql`SELECT "id" FROM "TakedownRequest" WHERE "id"=${params.id} LIMIT 1`;
    if (takedown.length) {
      if (!['SUBMITTED', 'IN_PROCESS', 'COMPLETED', 'REJECTED'].includes(status)) return json({ error: 'Invalid takedown status.' }, 400);
      await sql`UPDATE "TakedownRequest" SET "status"=${status},"adminNote"=${note},"updatedAt"=NOW() WHERE "id"=${params.id}`;
      return json({ ok: true });
    }
    const withdrawal = await sql`SELECT "id","proofAssetKey" FROM "Withdrawal" WHERE "id"=${params.id} LIMIT 1`;
    if (withdrawal.length) {
      if (!['PENDING', 'PROCESSING', 'COMPLETED', 'REJECTED'].includes(status)) return json({ error: 'Invalid withdrawal status.' }, 400);
      if (status === 'COMPLETED' && !withdrawal[0].proofAssetKey) return json({ error: 'Upload payment proof before marking this withdrawal completed.' }, 400);
      await sql`UPDATE "Withdrawal" SET "status"=${status},"adminNote"=${note},"updatedAt"=NOW() WHERE "id"=${params.id}`;
      return json({ ok: true });
    }
    return json({ error: 'Request not found.' }, 404);
  } catch (error) {
    console.error(error);
    return json({ error: 'Could not update request.' }, 500);
  }
};
