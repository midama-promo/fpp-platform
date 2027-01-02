import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('client analytics returns every own Live release and nulls when no report exists', () => {
  const api = read('functions/api/analytics/index.ts');
  assert.match(api, /r\."ownerId" = \$\{user\.id\} AND r\."status" = 'LIVE'/);
  assert.match(api, /history\.length \? history\.reduce/);
  assert.match(api, /: null/);
});

test('admin analytics is admin-only, lists Live releases, and preserves weekly upsert', () => {
  const api = read('functions/api/admin/analytics/index.ts');
  assert.match(api, /user\.role !== 'ADMIN'/);
  assert.match(api, /WHERE r\."status" = 'LIVE'/);
  assert.match(api, /ON CONFLICT \("releaseId", "weekStart"\) DO UPDATE SET/);
  assert.match(api, /"spotifyStreams" = EXCLUDED\."spotifyStreams"/);
  assert.match(api, /"youtubeStreams" = EXCLUDED\."youtubeStreams"/);
});

test('client takedown changes the real release status and prevents duplicate active requests', () => {
  const api = read('functions/api/takedowns/index.ts');
  assert.match(api, /r\."status" = 'LIVE'/);
  assert.match(api, /'TAKEDOWN_REQUESTED'::"ReleaseStatus"/);
  assert.match(api, /t\."status" IN \('SUBMITTED', 'IN_PROCESS'\)/);
  assert.match(api, /'RELEASE_STATUS_UPDATED'/);
});

test('admin release processing supports the full takedown lifecycle and mandatory rejection reason', () => {
  const api = read('functions/api/admin/releases/[id].ts');
  for (const status of ['TAKEDOWN_REQUESTED', 'TAKEDOWN_PROCESSING', 'TAKEDOWN_COMPLETED', 'TAKEDOWN_REJECTED']) assert.ok(api.includes(status));
  assert.match(api, /status === 'TAKEDOWN_REJECTED'\) && !reason/);
  assert.match(api, /'RELEASE_STATUS_UPDATED'/);
  assert.match(api, /"royaltyEligible" = CASE WHEN \$\{status\} = 'LIVE' THEN TRUE ELSE "royaltyEligible" END/);
});

test('client release deletion is owner- and status-enforced and admins cannot use it', () => {
  const api = read('functions/api/releases/[id].ts');
  assert.match(api, /user\.role !== 'CLIENT'/);
  assert.match(api, /r\."ownerId" = \$\{user\.id\}/);
  assert.match(api, /r\."status" IN \('DRAFT', 'SUBMITTED'\)/);
  assert.match(api, /'RELEASE_DELETED'/);
  const admin = read('functions/api/admin/releases/[id].ts');
  assert.match(admin, /Release deletion is available only to the owning client/);
});

test('new migration adds takedown statuses and persistent analytics/storage repair', () => {
  const migration = read('prisma/migrations/202612310003_release_takedown_lifecycle_and_analytics_repair/migration.sql');
  assert.match(migration, /TAKEDOWN_PROCESSING/);
  assert.match(migration, /TAKEDOWN_COMPLETED/);
  assert.match(migration, /TAKEDOWN_REJECTED/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "StreamReport"/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "StorageCleanup"/);
  const legacy = read('prisma/migrations/202612310004_preserve_legacy_takedown_states/migration.sql');
  assert.match(legacy, /TAKEDOWN_COMPLETED/);
  assert.match(legacy, /TakedownRequest/);
});

test('failed R2 deletions are durably queued and admin-only retries are exposed', () => {
  const api = read('functions/api/releases/[id].ts');
  const retry = read('functions/api/admin/storage-cleanup/index.ts');
  assert.match(api, /INSERT INTO \"StorageCleanup\"/);
  assert.match(retry, /user\.role !== 'ADMIN'/);
  assert.match(retry, /DeleteObjectCommand/);
  assert.match(retry, /DELETE FROM \"StorageCleanup\"/);
});


test('admin takedown lifecycle updates release, request, and audit atomically', () => {
  const api = read('functions/api/admin/releases/[id].ts');
  assert.match(api, /WITH latest_request AS/);
  assert.match(api, /updated_release AS/);
  assert.match(api, /updated_request AS/);
  assert.match(api, /WHERE EXISTS \(SELECT 1 FROM updated_request\)/);
  assert.match(api, /No takedown request exists for this release/);
});

test('defensive migration ensures all takedown lifecycle enum values exist', () => {
  const migration = read('prisma/migrations/202701010001_repair_takedown_status_enums/migration.sql');
  for (const status of ['TAKEDOWN_REQUESTED', 'TAKEDOWN_PROCESSING', 'TAKEDOWN_COMPLETED', 'TAKEDOWN_REJECTED']) {
    assert.match(migration, new RegExp(`ADD VALUE IF NOT EXISTS '${status}'`));
  }
});

test('takedown endpoints ensure lifecycle enum values exist before writing statuses', () => {
  const admin = read('functions/api/admin/releases/[id].ts');
  const client = read('functions/api/takedowns/index.ts');
  for (const status of ['TAKEDOWN_REQUESTED', 'TAKEDOWN_PROCESSING', 'TAKEDOWN_COMPLETED', 'TAKEDOWN_REJECTED']) {
    assert.ok(admin.includes(`ADD VALUE IF NOT EXISTS '${status}'`));
  }
  assert.ok(client.includes(`ADD VALUE IF NOT EXISTS 'TAKEDOWN_REQUESTED'`));
});
