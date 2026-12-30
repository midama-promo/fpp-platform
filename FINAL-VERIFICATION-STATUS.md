# FPP final handover — verification status

This archive is the cleaned Next.js FPP application, not the separate Gemini Vite reference app.

## Included
- Existing Next.js application, Cloudflare Pages Functions, Prisma schema and migrations.
- Gemini-inspired glass UI integrated into the real login, admin and client pages.
- Authenticated client/admin release asset download endpoints with five-minute signed URLs.
- R2 helper and impersonation exit banner/flows.
- `.env.example` only; no `.env` secrets, dependency folders, build output or Git history.

## Checks completed in this packaging environment
- ZIP integrity: passed.
- TypeScript/TSX transpilation syntax scan: 57 files, zero syntax diagnostics.
- Download endpoint review: client ownership is checked against the release owner; admin route requires ADMIN; legacy VIDEO assets are rejected; inline MIME types are allowlisted.
- No deployment, database mutation, R2 object deletion or production changes were performed.

## Checks not completed — do not treat as a production certification
- Full `npm ci`, Next.js production build and semantic TypeScript check. Dependency installation timed out; offline installation also failed because required packages are not cached. The available Node.js runtime is v22.16.0 while the locked Wrangler dependency tree requires Node.js >=22.19.0.
- Live Neon database, Cloudflare R2 upload/download, Resend email/OTP, browser sessions, impersonation, client/admin CRUD, and end-to-end release lifecycle tests. These require the real staging environment and its configured secrets/services.

## Required staging verification before inviting clients
1. Use Node.js 22.19.0 or newer and run `npm.cmd ci`.
2. Run `npm.cmd run build:pages` and `npx.cmd tsc --noEmit`.
3. Deploy only to the Cloudflare Pages preview branch, never Production for this test.
4. With staging credentials configured, test login/OTP, client registration, draft and SINGLE/EP/ALBUM submission, per-track MP3/instrumental uploads, artwork, artist profiles, correction requests, admin edit/review, all release status transitions, rejection reasons, client/admin downloads, impersonation start/exit, profile email OTP, OAC/takedown requests, royalties and withdrawals.
5. Confirm the Preview database and R2 bucket are the intended test resources. Do not delete existing records or objects as part of this verification.

A successful syntax scan is not a substitute for a successful production build or live integration test.
