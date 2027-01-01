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

test('email workflows use the manually created Resend template IDs', async () => {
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
  ];
  const contents = await Promise.all(paths.map(read));
  const all = contents.join('\\n');
  for (const id of [
    '90471796-2ea3-4029-acd1-ac0dd4fbcf10',
    '322c3d12-99d4-4203-a8de-3ab21088f7b1',
    '37bf2abc-e88f-4ef3-adcb-b7fa1802b49e',
    'ee4040ab-0f9f-425b-8bd0-eba1281c830a',
    'd5e7fdb0-9799-424e-b54e-9749181d796f',
    'b237ba14-0b43-4080-8661-01bc2a7beb8c',
    '403285ef-8e21-45bf-a9ab-f60015f2711b',
    '439fdae5-4c24-4618-8936-12cb9fd74d85',
    'a794502d-3223-4b45-91fd-7c6636b36546',
  ]) assert.ok(all.includes(id), `No application sender found for template ${id}`);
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
