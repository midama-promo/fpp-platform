# FPP submission workflow fixes

## Submission flow
- Reworked the new-release page into three guided steps: release details/artwork, distribution/tracks, and confirmation/submission.
- Replaced the visible Save Draft -> release review detour with one Submit for Review action.
- The release record is still staged internally as a DRAFT while its files upload, because uploads need a release ID. Clients are not sent to the draft review page; after successful verification and submission they return to My Releases.
- Upload progress now identifies the current file/stage. Network and storage failures show actionable messages.
- If an upload fails after the release record is created, the form remains open. Retrying checks the server for already-registered artwork/audio and only retries missing files.
- The submission endpoint verifies that each track's audio asset is an AUDIO asset belonging to that release, and checks cover artwork before changing status.

## Artists
- Release primary artists and track primary/featured artists are selected from dropdowns instead of displaying every saved artist as a checkbox list.
- Selected artists are shown as removable chips.
- Prevents selecting the same track artist as both an additional primary artist and featured artist.

## Releases
- Successful submissions return to the My Releases card catalogue with a submission confirmation.
- Added entrance and click feedback animations.

## Royalties and withdrawals
- Preserved per-release royalty assignment and bank-transfer withdrawals.
- The royalty API now returns per-delivered-release earnings and calculates available balance as delivered royalties minus pending, processing and completed withdrawals.
- Bank payout details remain encrypted at rest; the admin review flow still requires payment proof before a withdrawal can be marked completed.

## Validation note
- All 48 TypeScript/TSX source files passed TypeScript parser syntax checks.
- A full Next.js build could not be run in this container because dependencies were not available offline (npm cache missing the locked `zod` package). Run `npm.cmd run build:pages` in the existing Windows project before deploying.
- No database schema or migration changes are included. Do not run `prisma db push` for this update.
