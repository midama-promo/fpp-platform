-- Re-label legacy takedown request statuses as explicit takedown lifecycle
-- statuses. Request rows are retained as the historical request/audit detail.
UPDATE "Release" r SET "status" = 'TAKEDOWN_PROCESSING'::"ReleaseStatus", "updatedAt" = NOW()
WHERE r."status" = 'PROCESSING'
  AND EXISTS (SELECT 1 FROM "TakedownRequest" t WHERE t."releaseId" = r."id" AND t."status" = 'IN_PROCESS');
UPDATE "Release" r SET "status" = 'TAKEDOWN_COMPLETED'::"ReleaseStatus", "updatedAt" = NOW()
WHERE r."status" = 'COMPLETED'
  AND EXISTS (SELECT 1 FROM "TakedownRequest" t WHERE t."releaseId" = r."id" AND t."status" = 'COMPLETED');
UPDATE "Release" r SET "status" = 'TAKEDOWN_REJECTED'::"ReleaseStatus", "updatedAt" = NOW()
WHERE r."status" = 'REJECTED'
  AND EXISTS (SELECT 1 FROM "TakedownRequest" t WHERE t."releaseId" = r."id" AND t."status" = 'REJECTED');
