# FPP — Cloudflare Pages deployment

FPP is deployed as a static Next.js export (`out/`) with Cloudflare Pages Functions under `functions/api/`. The Pages Functions use Neon serverless SQL and private Cloudflare R2 storage; Resend sends OTP and account/release emails.

## Local setup

Use Node.js **22.19.0 or newer in the Node.js 22 line** (the locked Cloudflare toolchain requires at least 22.19.0) and npm 10 or newer.

```bash
node --version
npm ci
npx prisma generate
npm run typecheck
npm run build:pages
```

Copy `.env.example` to `.env` for local development and replace placeholders with credentials for a dedicated development/test environment only. Never put production credentials in source control or this file.

## Database migrations — review before applying

The SQL files in `prisma/migrations/` are ordered, incremental SQL migrations for an existing FPP database. They are not a Prisma migration history created by `prisma migrate`; do not run `prisma migrate deploy` against this directory without first establishing a proper baseline and migration-history strategy.

For a new or existing **test database**, first take a database backup/snapshot and inspect the current schema. Apply only migrations that are not already present, in timestamp order, using a PostgreSQL client with `ON_ERROR_STOP` enabled. Example (run from the repository root; replace the URL with a test-only connection string):

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612290001_add_correction_fields/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612290002_add_stream_count/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612290003_artist_profile_request_status/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612290004_rights_confirmation_timestamps/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612290005_fpp_catalogue_live_profile/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612310001_add_takedown_status/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612310002_takedown_royalty_analytics/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612310003_release_takedown_lifecycle_and_analytics_repair/migration.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/202612310004_preserve_legacy_takedown_states/migration.sql
```

Run each file as a separate `psql` invocation. Migration 003 adds the explicit takedown status values, repairs the `StreamReport.updatedAt`/date schema expected by both analytics endpoints, and creates the durable R2 cleanup retry queue. Migration 004 runs after those enum additions have committed and translates legacy takedown request states into the explicit release statuses while retaining the original `TakedownRequest` rows. Do not blindly replay migrations: some changes are additive/idempotent, but migrations 002 and 004 update existing release rows. Confirm the target database's current schema and migration state first. Run the migration sequence against a disposable test copy, inspect row counts and the resulting schema, then validate the application against that test database. **Do not use `prisma db push` on production** as a substitute for reviewed migrations. No production migration is authorised by this documentation.

## Safe Cloudflare test deployment

1. Create or select a separate Cloudflare Pages **test project**; do not point the test build at the production project.
2. Configure test-only Pages variables/secrets for `DATABASE_URL`, `SESSION_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`. Use a dedicated test Neon database and test R2 bucket/access key where possible.
3. Apply the reviewed SQL migrations to the test database only, following the instructions above.
4. Build locally and inspect the `out/` directory.
5. Deploy only to the explicitly named test project and test branch:

```bash
npx wrangler pages deploy out --project-name YOUR-FPP-TEST-PROJECT --branch fpp-testing
```

6. Verify sign-in, client/admin permissions, upload and removal, client Draft/Submitted release deletion, the release-based takedown lifecycle, weekly analytics placeholders and corrections, withdrawals, and payout-detail access using test accounts and test data. If R2 object deletion fails during an eligible release deletion, failed object keys are retained in `StorageCleanup`; an administrator can inspect `GET /api/admin/storage-cleanup` and retry up to 100 pending objects with `POST /api/admin/storage-cleanup`.
7. Do not run a production deploy command from this guide. Production deployment and production database changes require separate explicit approval.

## Required Pages environment variables

Configure the following names separately in the test project's environment settings (use placeholders in local examples; never commit credentials):
- `DATABASE_URL`
- `SESSION_SECRET`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `APP_URL`
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`

Do not paste secrets into chat or commit `.env`.

## Important operational details

- The application supports audio releases only: Single, EP and Album. Legacy VIDEO enum values remain in the database schema only for compatibility; there is no video submission interface or video upload route.
- Streams Analytics contains only Live releases. A Live release appears before any figures are entered; absent reports are represented as `-` (null), never as zero. Admin weekly reports use one unique row per release/week and corrections update that row.
- Takedown requests change the release's own status and are processed from the normal admin release queue. Historical takedown request rows and release status audit logs remain available; royalty eligibility is not cleared by takedown statuses.
- Client deletion is restricted server-side to the owning client's Draft or Submitted releases. Financially eligible releases and releases with stream/takedown history are protected. Failed R2 cleanup is retained in the StorageCleanup retry queue.
- Blank UPC/EAN values are left for distributor assignment. The application does not fabricate unlicensed commercial barcodes.
- Keep the test `SESSION_SECRET` stable because encrypted bank payout details depend on it for decryption. Never reuse or expose production secrets in the test project.
- A successful local build does not prove live Neon, Cloudflare R2, Resend or deployment behaviour. Record external-service checks separately from local automated tests.
