import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('withdrawals enforce a $10 minimum on the server and in the form', () => {
  const api = read('functions/api/royalties/index.ts');
  const page = read('app/dashboard/royalties/page.tsx');
  assert.match(api, /const MIN_WITHDRAWAL_AMOUNT = 10/);
  assert.match(api, /amount < MIN_WITHDRAWAL_AMOUNT/);
  assert.match(page, /min="10"/);
  assert.match(page, /Number\(amount\) < 10/);
});

test('bank transfer validation accepts optional SWIFT/BIC while rejecting other fields', () => {
  const api = read('functions/api/royalties/index.ts');
  const adminApi = read('functions/api/admin/requests/index.ts');
  const adminPage = read('app/admin/requests/page.tsx');
  assert.match(api, /'accountName', 'bankName', 'accountNumber', 'branchCode', 'swiftCode', 'country'/);
  assert.match(api, /bank\.swiftCode !== undefined/);
  assert.match(adminApi, /swiftCode: String\(decoded\.swiftCode \|\| ''\)/);
  assert.match(adminPage, /\['SWIFT \/ BIC', data\.swiftCode\]/);
});
