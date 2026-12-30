# FPP — Cloudflare Pages deployment

FPP is deployed as a static Next.js export (`out/`) with Cloudflare Pages Functions under `functions/api/`. The Pages Functions use Neon serverless SQL and private Cloudflare R2 storage; Resend sends OTP and account/release emails.

## Existing project setup

Keep the existing `.env` file and Cloudflare Pages environment variables. This source archive intentionally does not contain secrets.

From the project directory in Windows PowerShell:

```powershell
npm.cmd install
npx.cmd prisma db push
npm.cmd run build:pages
```

`prisma db push` is an additive schema sync for the new `Release.correctionFields`, `Release.streamCount`, rights-confirmation timestamps, and `Artist.profileRequestStatus` columns. Do not use `--force-reset` or `--accept-data-loss`.

## Preview deployment

After the local build completes successfully:

```powershell
npx.cmd wrangler pages deploy out --project-name fpp-platform --branch fpp-testing
```

Verify Preview before Production. When Preview is confirmed, Production can be deployed with:

```powershell
npx.cmd wrangler pages deploy out --project-name fpp-platform --branch main
```

## Required Pages environment variables

Keep the values already configured for Production and Preview:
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
- Blank UPC/EAN values are left for distributor assignment. The application does not fabricate unlicensed commercial barcodes.
- Keep `SESSION_SECRET` stable because encrypted bank payout details depend on it for decryption.
- The source update has been syntax/type checked, but it has not been verified with a full dependency-backed Next.js production build or live Neon/R2 end-to-end tests in this environment. Do not deploy to Production until the build and Preview workflow pass.
