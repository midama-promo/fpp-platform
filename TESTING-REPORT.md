# FPP corrective update — testing and implementation report

Date: 2026-12-31

## Scope of this corrective pass

This pass is based on the previously delivered complete FPP project ZIP. It is limited to the issues identified in the review: client audio-upload authorisation, weekly stream-report corrections, environment template cleanup, and safe migration/test deployment documentation. Existing royalty calculations, royalty eligibility fields, withdrawal endpoints, payout encryption, bank-detail access and payment-proof workflows were not edited in this pass.

## Changes made

### 1. Audio upload security

- `functions/api/assets/upload.ts` now checks release ownership and requires `DRAFT` status for clients before issuing a signed R2 upload URL. Admin access remains subject to the existing admin-capable branch.
- `functions/api/assets/complete.ts` independently repeats ownership and status checks. It does not trust the status observed when the signed URL was issued.
- Asset registration performs a final SQL-side eligibility check, using a locked eligible-release CTE, immediately before inserting the asset row. This closes the time gap around the R2 `HEAD` request.
- Track audio/instrumental linking repeats the eligibility predicate. If a release has become ineligible, the asset is not linked and the inserted asset row is cleaned up by the existing failure handling.
- The existing signed URL expiry, MIME/size checks, object-key prefix checks, R2 `HEAD` verification and track/release association checks remain in place.

### 2. Weekly Streams Analytics

- `functions/api/admin/analytics/index.ts` now uses `INSERT ... ON CONFLICT (releaseId, weekStart) DO UPDATE`.
- Existing report IDs and `createdAt` values are preserved; stream figures, week end, last editor and `updatedAt` are refreshed.
- The API returns whether the operation created or updated the row.
- The admin form preloads the existing figures when an existing release/week is selected and supports correcting historical weeks.
- The admin history endpoint no longer limits correction candidates to only the latest 30 records.
- Client analytics remains filtered by the authenticated user's `ownerId` and Live release status.
- No schema migration is required for this correction because the existing schema already has the unique `(releaseId, weekStart)` constraint.

### 3. Environment configuration

- `.env.example` no longer contains Gemini-related settings.
- It documents the actual FPP variable names used by the application and scripts: `DATABASE_URL`, `SESSION_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `FPP_ADMIN_EMAIL`, and `NODE_ENV`.
- All values are clearly placeholders. No production credentials were added.

### 4. Deployment and migration documentation

- `README-CLOUDFLARE.md` now specifies Node.js 22.19.0 or newer and npm 10 or newer.
- `.nvmrc` and `.node-version` pin the recommended Node.js 22.22.0 runtime.
- The documentation explains that the repository's timestamped SQL files are incremental SQL migrations, not a Prisma migration history that can safely be assumed to work with `prisma migrate deploy`.
- It gives an ordered SQL migration procedure for a test database, requires schema/state review and a backup first, and warns against blind replay because the takedown/royalty migration updates existing rows.
- It provides a Cloudflare test-project-only deployment procedure and does not provide a production deploy command.
- It explicitly does not recommend `prisma db push` against production.

### 5. Regression checks

Added `tests/security-and-analytics.test.mjs` and an `npm test` script. These are source-contract regression checks; they verify that critical predicates and SQL update patterns remain present. They do not replace runtime integration tests.

## Verification results

| Check | Result | Evidence / limitation |
|---|---|---|
| Node.js version requirement | **Not met in this environment** | Available runtime is v22.16.0; required minimum is v22.19.0. `.nvmrc`, `.node-version`, and `package.json` enforce/document the required version. Attempted to install Node 22.19.0 through nvm, but the version index was unavailable. |
| Dependency installation (`npm ci`) | **Not completed** | Attempted. npm reported `EBADENGINE` for Wrangler/Cloudflare packages under Node 22.16.0 and then exited with `Exit handler never called`. A clean install could not be established. |
| TypeScript full typecheck | **Not verified** | `tsc --noEmit` was attempted but dependencies/types were not installed, producing missing-module and JSX type errors. These errors are not a valid project typecheck result. |
| TypeScript/TSX syntax transpilation | **Passed** | Global TypeScript 5.8.3 transpile-only syntax pass over 63 `.ts`/`.tsx` files; zero syntax diagnostics. This is not semantic typechecking. |
| Regression tests | **Passed** | `node --test tests/*.test.mjs`: 5 passed, 0 failed. These are static source-contract tests. |
| Production build | **Not run / not verified** | Required dependencies were unavailable and the required Node version was not present. |
| Prisma schema validation/generation | **Not run** | Prisma package was not installed. |
| Live Neon database integration | **Not verified** | No live database credentials or connection were used. No production database was accessed or changed. |
| Cloudflare R2 upload/HEAD integration | **Not verified** | No R2 credentials or external R2 calls were used. |
| Cloudflare Pages deployment | **Not performed** | No deployment was attempted. |
| Resend email integration | **Not verified** | No external email calls were made. |

## Database migrations

No new database migration was introduced by this corrective pass. The weekly-report upsert uses the existing unique index. The earlier delivered migrations remain included in `prisma/migrations/`; see `README-CLOUDFLARE.md` for the test-database-only application sequence and safeguards.

## Financial and payout preservation

No files implementing royalty calculation, royalty eligibility, withdrawal processing, encrypted payout details, admin payout-detail retrieval, or payment-proof workflow were modified in this corrective pass. This was checked by comparing the project against the previously delivered ZIP and reviewing the changed-file list.

## Deployment readiness

**Not yet verified as deployment-ready.** The source corrections and regression checks are complete, but a compatible Node runtime, clean dependency install, full TypeScript check, Prisma validation, production build and external-service integration tests remain outstanding. This ZIP is supplied for independent review and further validation only. It has not been deployed and no production settings or database were changed.
