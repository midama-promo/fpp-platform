import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Resend setup defines all nine unique published FPP template aliases', async () => {
  const script = await read('scripts/create-resend-templates.mjs');
  const aliases = [...script.matchAll(/alias:\s*'([^']+)'/g)].map((match) => match[1]);
  assert.equal(aliases.length, 9);
  assert.equal(new Set(aliases).size, 9);
  for (const alias of [
    'fpp-verification-code', 'fpp-client-welcome', 'fpp-release-submitted',
    'fpp-release-status', 'fpp-takedown-admin', 'fpp-oac-admin',
    'fpp-oac-status', 'fpp-withdrawal-admin', 'fpp-withdrawal-status',
  ]) assert.ok(aliases.includes(alias), `Missing template ${alias}`);
});

test('email workflows use the shared published templates', async () => {
  const paths = [
    'functions/api/auth/request-code.ts',
    'functions/api/profile/index.ts',
    'functions/api/admin/clients/index.ts',
    'functions/api/releases/submit.ts',
    'functions/api/admin/releases/[id].ts',
    'functions/api/takedowns/index.ts',
    'functions/api/oac/index.ts',
    'functions/api/royalties/index.ts',
    'functions/api/admin/requests/[id].ts',
    'lib/otp.ts',
  ];
  const contents = await Promise.all(paths.map(read));
  const all = contents.join('\n');
  for (const alias of [
    'fpp-verification-code', 'fpp-client-welcome', 'fpp-release-submitted',
    'fpp-release-status', 'fpp-takedown-admin', 'fpp-oac-admin',
    'fpp-oac-status', 'fpp-withdrawal-admin', 'fpp-withdrawal-status',
  ]) assert.ok(all.includes(alias), `No application sender found for ${alias}`);
});

test('withdrawal admin email does not contain payout account or card credentials', async () => {
  const script = await read('scripts/create-resend-templates.mjs');
  const start = script.indexOf("alias: 'fpp-withdrawal-admin'");
  const end = script.indexOf("\n  },", start);
  const template = script.slice(start, end);
  for (const forbidden of ['ACCOUNT_NUMBER', 'BANK_NAME', 'BRANCH_CODE', 'CVV', 'CARD_NUMBER']) {
    assert.ok(!template.includes(forbidden), `Sensitive field ${forbidden} must not be emailed`);
  }
});
