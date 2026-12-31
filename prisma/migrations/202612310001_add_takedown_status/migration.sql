-- Add the operational status used when a client requests a release takedown.
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'TAKEDOWN_REQUESTED';
ALTER TYPE "ReleaseStatus" ADD VALUE IF NOT EXISTS 'COMPLETED';
