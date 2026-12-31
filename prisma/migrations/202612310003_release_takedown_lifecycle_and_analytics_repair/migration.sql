-- Complete operational takedown lifecycle without altering royalty/withdrawal data.
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_PROCESSING';
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_COMPLETED';
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_REJECTED';

-- Repair older partially-created StreamReport tables that may be missing the
-- updatedAt column expected by both analytics APIs. The table/index/FKs are
-- created idempotently for environments where the earlier migration did not run.
CREATE TABLE IF NOT EXISTS "StreamReport" (
  "id" TEXT NOT NULL,
  "releaseId" TEXT NOT NULL,
  "weekStart" DATE NOT NULL,
  "weekEnd" DATE NOT NULL,
  "spotifyStreams" BIGINT NOT NULL DEFAULT 0,
  "youtubeStreams" BIGINT NOT NULL DEFAULT 0,
  "reportedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StreamReport_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "StreamReport" ADD COLUMN IF NOT EXISTS "weekEnd" DATE;
ALTER TABLE "StreamReport" ADD COLUMN IF NOT EXISTS "spotifyStreams" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "StreamReport" ADD COLUMN IF NOT EXISTS "youtubeStreams" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "StreamReport" ADD COLUMN IF NOT EXISTS "reportedById" TEXT;
ALTER TABLE "StreamReport" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "StreamReport" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "StreamReport" SET "weekEnd" = "weekStart" + 6 WHERE "weekEnd" IS NULL;
ALTER TABLE "StreamReport" ALTER COLUMN "weekEnd" SET NOT NULL;
ALTER TABLE "StreamReport" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StreamReport_releaseId_fkey') THEN
    ALTER TABLE "StreamReport" ADD CONSTRAINT "StreamReport_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "Release"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StreamReport_reportedById_fkey') THEN
    ALTER TABLE "StreamReport" ADD CONSTRAINT "StreamReport_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "StreamReport_releaseId_weekStart_key" ON "StreamReport"("releaseId", "weekStart");
CREATE INDEX IF NOT EXISTS "StreamReport_releaseId_weekStart_idx" ON "StreamReport"("releaseId", "weekStart");

-- Persistent retry queue for uploaded objects belonging to client-deleted releases.
CREATE TABLE IF NOT EXISTS "StorageCleanup" (
  "id" TEXT NOT NULL,
  "objectKey" TEXT NOT NULL UNIQUE,
  "reason" TEXT NOT NULL DEFAULT 'RELEASE_DELETED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StorageCleanup_pkey" PRIMARY KEY ("id")
);

