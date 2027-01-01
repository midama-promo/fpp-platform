-- Idempotently ensure every takedown lifecycle value exists in deployed databases.
-- Keep this migration separate from any statements that use the newly-added enum values.
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_REQUESTED';
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_PROCESSING';
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_COMPLETED';
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_REJECTED';

-- The request lifecycle uses the existing RequestStatus values; these statements
-- are intentionally defensive for databases created from older schema snapshots.
ALTER TYPE "RequestStatus" ADD VALUE IF NOT EXISTS 'SUBMITTED';
ALTER TYPE "RequestStatus" ADD VALUE IF NOT EXISTS 'IN_PROCESS';
ALTER TYPE "RequestStatus" ADD VALUE IF NOT EXISTS 'COMPLETED';
ALTER TYPE "RequestStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
