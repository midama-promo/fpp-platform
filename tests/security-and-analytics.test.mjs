import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = async (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('upload URL endpoint gates client uploads to owned Draft releases', async () => {
  const text = await source('functions/api/assets/upload.ts');
  assert.match(text, /"ownerId"\s*=\s*\$\{user\.id\}/);
  assert.match(text, /\$\{user\.role\}\s*=\s*'ADMIN'\s+OR\s+"status"\s*=\s*'DRAFT'/);
});

test('upload completion independently re-checks Draft status and ownership', async () => {
  const text = await source('functions/api/assets/complete.ts');
  assert.match(text, /Re-check ownership and operational status at completion time/);
  assert.match(text, /"ownerId"\s*=\s*\$\{user\.id\}/);
  assert.match(text, /\$\{user\.role\}\s*=\s*'ADMIN'\s+OR\s+"status"\s*=\s*'DRAFT'/);
  assert.match(text, /HeadObjectCommand/);
  assert.match(text, /WITH eligible_release AS/);
  assert.match(text, /FOR UPDATE/);
  assert.match(text, /INSERT INTO \"Asset\"/);
});

test('weekly analytics corrections use the unique release/week key to update in place', async () => {
  const text = await source('functions/api/admin/analytics/index.ts');
  assert.match(text, /ON CONFLICT\s*\("releaseId",\s*"weekStart"\)\s*DO UPDATE SET/s);
  assert.match(text, /"spotifyStreams"\s*=\s*EXCLUDED\."spotifyStreams"/);
  assert.match(text, /"youtubeStreams"\s*=\s*EXCLUDED\."youtubeStreams"/);
  assert.match(text, /"updatedAt"\s*=\s*NOW\(\)/);
});

test('client analytics query is scoped to the authenticated owner', async () => {
  const text = await source('functions/api/analytics/index.ts');
  assert.match(text, /WHERE r\."ownerId"\s*=\s*\$\{user\.id\}/);
  assert.match(text, /WHERE r\."ownerId"\s*=\s*\$\{user\.id\} AND r\."status"\s*=\s*'LIVE'/);
});

test('environment example contains no Gemini or real-looking credentials', async () => {
  const text = await source('.env.example');
  assert.doesNotMatch(text, /GEMINI/i);
  assert.match(text, /DATABASE_URL=/);
  assert.match(text, /SESSION_SECRET=/);
  assert.match(text, /R2_SECRET_ACCESS_KEY=/);
  assert.match(text, /RESEND_API_KEY=/);
  assert.match(text, /REPLACE_WITH/);
});
