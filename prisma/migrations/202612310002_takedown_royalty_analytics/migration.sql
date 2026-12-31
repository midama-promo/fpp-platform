ALTER TABLE "Release"
  ADD COLUMN IF NOT EXISTS "royaltyEligible" BOOLEAN NOT NULL DEFAULT FALSE;

-- Preserve the previous royalty query's eligibility for every release that was
-- Live at migration time before its operational status is changed below.
UPDATE "Release" SET "royaltyEligible" = TRUE WHERE "status" = 'LIVE';

-- Reconcile older takedown requests created before release status was updated.
-- The newest request for each release is authoritative.
WITH latest_takedown AS (
  SELECT DISTINCT ON ("releaseId") "releaseId", "status"
  FROM "TakedownRequest"
  ORDER BY "releaseId", "updatedAt" DESC, "createdAt" DESC
)
UPDATE "Release" r
SET "status" = CASE t."status"
  WHEN 'SUBMITTED' THEN 'TAKEDOWN_REQUESTED'::"ReleaseStatus"
  WHEN 'IN_PROCESS' THEN 'PROCESSING'::"ReleaseStatus"
  WHEN 'COMPLETED' THEN 'COMPLETED'::"ReleaseStatus"
  WHEN 'REJECTED' THEN 'REJECTED'::"ReleaseStatus"
  ELSE r."status"
END,
"updatedAt" = NOW()
FROM latest_takedown t
WHERE r."id" = t."releaseId"
  AND r."status" = 'LIVE'
  AND t."status" IN ('SUBMITTED', 'IN_PROCESS', 'COMPLETED', 'REJECTED');

CREATE TABLE IF NOT EXISTS "StreamReport" (
  "id" TEXT NOT NULL,
  "releaseId" TEXT NOT NULL,
  "weekStart" DATE NOT NULL,
  "weekEnd" DATE NOT NULL,
  "spotifyStreams" BIGINT NOT NULL DEFAULT 0,
  "youtubeStreams" BIGINT NOT NULL DEFAULT 0,
  "reportedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StreamReport_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StreamReport_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "Release"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StreamReport_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "StreamReport_releaseId_weekStart_key"
  ON "StreamReport"("releaseId", "weekStart");
CREATE INDEX IF NOT EXISTS "StreamReport_releaseId_weekStart_idx"
  ON "StreamReport"("releaseId", "weekStart");
