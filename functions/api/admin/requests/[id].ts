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
    const takedown = await sql`
      SELECT t."id", t."releaseId", t."status", r."status" AS "releaseStatus"
      FROM "TakedownRequest" t
      JOIN "Release" r ON r."id" = t."releaseId"
      WHERE t."id" = ${params.id}
      LIMIT 1
    `;
    if (takedown.length) {
      const previous = String(takedown[0].status);
      const allowed = (previous === 'SUBMITTED' && ['IN_PROCESS', 'REJECTED'].includes(status)) ||
        (previous === 'IN_PROCESS' && status === 'COMPLETED');
      if (!allowed) return json({ error: 'Invalid takedown transition. Requests must move from requested to processing, then completed; rejection is only available while requested.' }, 409);
      if (status === 'REJECTED' && !note) return json({ error: 'A rejection reason is required.' }, 400);
      const nextReleaseStatus = status === 'IN_PROCESS' ? 'PROCESSING' : status === 'COMPLETED' ? 'COMPLETED' : 'REJECTED';
      const changed = await sql`
        WITH changed_request AS (
          UPDATE "TakedownRequest"
          SET "status" = ${status}::"RequestStatus", "adminNote" = ${note}, "updatedAt" = NOW()
          WHERE "id" = ${params.id} AND "status" = ${previous}::"RequestStatus"
          RETURNING "releaseId"
        )
        UPDATE "Release" r
        SET "status" = ${nextReleaseStatus}::"ReleaseStatus", "updatedAt" = NOW()
        FROM changed_request c
        WHERE r."id" = c."releaseId"
        RETURNING r."id", r."status"
      `;
      if (!changed.length) return json({ error: 'The takedown request changed. Refresh and try again.' }, 409);
      return json({ ok: true, status, releaseStatus: nextReleaseStatus });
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
