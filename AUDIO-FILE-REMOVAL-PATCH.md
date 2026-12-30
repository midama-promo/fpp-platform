# FPP audio and artwork removal patch

This patch adds removal controls for cover artwork, main MP3 audio, and optional instrumental MP3s while a release is in DRAFT status.

Files changed:
- `app/dashboard/releases/view/page.tsx`
- `app/dashboard/releases/new/page.tsx`
- `functions/api/assets/[id].ts` (new authenticated DELETE endpoint)

The API checks the signed-in user, release ownership, and DRAFT status. It clears only the matching track asset reference, deletes the Asset row, then attempts to delete the object from the existing R2 bucket. No financial, royalty, currency, or withdrawal code is changed.

After extracting, run `npm.cmd run typecheck` and then `npm.cmd run build:pages`. Do not deploy until both pass and the remove actions are tested on a draft release.
