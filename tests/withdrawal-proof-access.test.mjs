import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('client proof download is scoped to the authenticated withdrawal owner', () => {
  const api = read('functions/api/withdrawals/proof.ts');
  assert.match(api, /WHERE "id"=\$\{withdrawalId\} AND "userId"=\$\{user\.id\}/);
  assert.match(api, /String\(rows\[0\]\.status\) !== 'COMPLETED'/);
  assert.match(api, /getSignedUrl/);
  assert.match(api, /SIGNED_DOWNLOAD_TTL_SECONDS/);
});

test('completed withdrawal history exposes a secure proof endpoint', () => {
  const page = read('app/dashboard/royalties/page.tsx');
  assert.match(page, /withdrawal\.status === 'COMPLETED' && withdrawal\.proofAssetKey/);
  assert.match(page, /api\/withdrawals\/proof\?withdrawalId=/);
  const admin = read('functions/api/admin/requests/[id].ts');
  assert.match(admin, /dashboard\/royalties/);
});
