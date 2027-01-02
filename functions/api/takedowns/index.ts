import { currentUser, db, json, type Env } from '../../_lib/auth';
import { displayName, getFppAdminEmails, sendFppTemplate } from '../../_lib/email';

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    const sql = db(env);

    // Runtime compatibility guard: some Cloudflare deployments publish the
    // Pages Functions before the Neon migration has been applied. Add the
    // lifecycle enum labels in separate committed statements before using them.
    await sql`ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_REQUESTED'`;
    await sql`ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_PROCESSING'`;
    await sql`ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_COMPLETED'`;
    await sql`ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_REJECTED'`;
    const requests = await sql`
      SELECT t."id", t."releaseId", r."title" AS "releaseTitle",
             r."status" AS "releaseStatus", t."reason", t."status",
             t."adminNote", t."createdAt", t."updatedAt"
      FROM "TakedownRequest" t
      JOIN "Release" r ON r."id" = t."releaseId"
      WHERE t."userId" = ${user.id}
      ORDER BY t."createdAt" DESC
    `;
    return json({ requests });
  } catch (error) {
    console.error('Takedown list failed:', error);
    return json({ error: 'Could not load takedown requests.' }, 500);
  }
};

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const user = await currentUser(request, env);
    if (!user) return json({ error: 'Please sign in.' }, 401);
    if (user.role !== 'CLIENT') return json({ error: 'Client access required.' }, 403);
    const body = await request.json() as any;
    const releaseId = String(body.releaseId || '');
    const reason = String(body.reason || '').trim();
    if (!releaseId || reason.length < 10 || reason.length > 4000) {
      return json({ error: 'Select a release and provide a reason of at least 10 characters.' }, 400);
    }

    const sql = db(env);
    const id = crypto.randomUUID();
    // One conditional statement prevents a second request racing the first and
    // changes the release's actual operational status at request creation.
    const inserted = await sql`
      WITH eligible_release AS (
        UPDATE "Release" r
        SET "status" = 'TAKEDOWN_REQUESTED'::"ReleaseStatus", "updatedAt" = NOW()
        WHERE r."id" = ${releaseId}
          AND r."ownerId" = ${user.id}
          AND r."status" = 'LIVE'
          AND NOT EXISTS (
            SELECT 1 FROM "TakedownRequest" t
            WHERE t."releaseId" = r."id"
              AND t."status" IN ('SUBMITTED', 'IN_PROCESS')
          )
        RETURNING r."id"
      ), created_request AS (
        INSERT INTO "TakedownRequest" ("id", "userId", "releaseId", "reason", "status", "createdAt", "updatedAt")
        SELECT ${id}, ${user.id}, "id", ${reason}, 'SUBMITTED', NOW(), NOW()
        FROM eligible_release
        RETURNING "id", "releaseId"
      ), audit AS (
        INSERT INTO "AuditLog" ("id", "actorId", "action", "entityType", "entityId", "metadata", "createdAt")
        SELECT ${crypto.randomUUID()}, ${user.id}, 'RELEASE_STATUS_UPDATED', 'Release', c."releaseId",
          ${JSON.stringify({ previousStatus: 'LIVE', newStatus: 'TAKEDOWN_REQUESTED', takedownRequestId: id, reason })}::jsonb, NOW()
        FROM created_request c
        RETURNING "id"
      )
      SELECT c."id" FROM created_request c CROSS JOIN audit
    `;
    if (!inserted.length) {
      const existing = await sql`SELECT "id", "status" FROM "Release" WHERE "id"=${releaseId} AND "ownerId"=${user.id} LIMIT 1`;
      if (!existing.length) return json({ error: 'Release not found.' }, 404);
      return json({ error: 'Only a Live release without an active takedown request can be submitted.' }, 409);
    }
    const release = await sql`SELECT "title" FROM "Release" WHERE "id"=${releaseId} LIMIT 1`;
    const releaseTitle = String(release[0]?.title || 'Untitled release');
    await sendFppTemplate(env, user.email, 'ee4040ab-0f9f-425b-8bd0-eba1281c830a', {
      CLIENT_NAME: displayName(user.name),
      RELEASE_TITLE: releaseTitle,
      RELEASE_STATUS: 'Takedown Requested',
      STATUS_MESSAGE: 'Your takedown request has been received and is awaiting processing.',
      REASON: reason,
      RESOURCE_LINK_LABEL: 'Open your FPP workspace',
      RESOURCE_LINK_URL: env.APP_URL || 'https://fpp.midamapromo.co.za',
      APP_URL: env.APP_URL || 'https://fpp.midamapromo.co.za',
    }, `fpp-takedown-client:${id}`);
    const admins = await getFppAdminEmails(env);
    if (admins.length) {
      await sendFppTemplate(env, admins, 'd5e7fdb0-9799-424e-b54e-9749181d796f', {
        CLIENT_NAME: displayName(user.name),
        CLIENT_EMAIL: user.email,
        RELEASE_TITLE: releaseTitle,
        REASON: reason,
        APP_URL: env.APP_URL || 'https://fpp.midamapromo.co.za',
      }, `fpp-takedown-admin:${id}`);
    }
    return json({ ok: true, id, status: 'TAKEDOWN_REQUESTED' }, 201);
  } catch (error) {
    console.error('Takedown request failed:', error);
    return json({ error: 'Could not submit takedown request.' }, 500);
  }
};
