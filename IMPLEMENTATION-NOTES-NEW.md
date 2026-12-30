# FPP implementation batch — 29 December 2026

This batch adds working application surfaces and Cloudflare Pages Functions for:
- Admin overview metrics.
- Admin client registration/reactivation and Resend invitation emails.
- Client-owned reusable artist profiles.
- YouTube OAC request submission and history (minimum 100 subscribers).
- Release takedown request submission and history.
- Royalty balance summary and withdrawal requests. Payout details are encrypted with AES-GCM using a key derived from SESSION_SECRET before storage.
- Admin queue for OAC, takedown and withdrawal requests, with status updates and admin notes.
- Client dashboard navigation to the added features.

## Deployment safety
- No database reset is required.
- Do not run `prisma db push` as part of this batch without first reviewing the schema diff against the live Neon database.
- Legacy VIDEO enum values are retained for database compatibility, but application release creation and upload endpoints must continue to reject video submissions.
- Admin/client pages and APIs use the existing session authentication and role checks.

## Known limitations still requiring a separate implementation/test pass
- Artist selection is stored in the artist library but must still be wired into the release form and per-track artist relation editor.
- Admin impersonation is not included; it requires a carefully audited, time-limited, reversible session-switch flow and visible impersonation banner.
- Withdrawal proof upload and encrypted payout-detail decryption for admin processing are not included. Admin can update status and notes; proof attachment remains to be wired.
- Legacy catalogue creation workflow and pre-save URL client display need completion.
- Correction-specific field locks and complete validation of all release metadata need completion.
- No live runtime tests against Cloudflare, Neon or Resend were possible in this environment.
