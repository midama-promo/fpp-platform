# FPP audio release workflow - implementation notes

This update adds the first end-to-end audio release workflow on the existing Cloudflare Pages Functions + Neon + R2 architecture.

## Features included
- Client release creation for SINGLE, EP and ALBUM.
- Multiple tracks per release, each with required audio and optional instrumental.
- Cover artwork upload; direct-to-R2 uploads use the existing presigned upload endpoints.
- Track ISRC, ISWC, lyrics, explicit flag and work type fields.
- Per-track songwriter / producer / contributor credits (one per line as `First|Last|Role`).
- Store and territory selection saved to the existing JSON columns.
- Client release list and track metadata/credits editing.
- Submission validation requires artwork and audio for every track.
- Admin review queue, metadata editing, status updates and correction/rejection notes.
- Resend email notification attempts on submission and admin status changes.
- API ownership checks for client reads/updates and admin-only review endpoints.
- Video release and video asset types remain removed.

## Required local steps before testing
1. Keep the existing `.env` private and unchanged.
2. Install dependencies: `npm.cmd install`.
3. Apply the one new database column: `npx.cmd prisma db push` (the Prisma schema adds `Release.primaryArtistName`). Review Prisma's output before accepting changes.
4. Build: `npm.cmd run build:pages`.
5. Test locally with the configured environment and verify login, draft creation, R2 upload, submit, admin review, correction request, client edit/resubmit and email delivery.

## Important limitations to verify
- The source archive does not include secrets or production data. Runtime integrations cannot be tested without the user's Cloudflare/Neon/Resend environment.
- Email delivery is best-effort; check Resend logs and sender/domain verification during testing.
- Store and territory lists are initial editable choices, not a guarantee that every store or territory is enabled by the distributor.
- Uploads are performed sequentially from the browser. Keep the submission page open until all files finish uploading.
- A failed upload can leave a draft with some assets uploaded; inspect and retry before submitting. Production hardening should add resumable/retry controls and cleanup of abandoned R2 objects.
