# FPP follow-up — draft uploads, royalties and motion

## Changes in this update

- Draft detail pages now show a dedicated upload control for cover artwork and every track's main MP3 and optional instrumental, whether the asset is missing or already present.
- Existing files can be replaced from the draft page. New uploads continue to use the authenticated signed-URL flow and the upload-complete endpoint, which links main audio and instrumental assets to their matching track.
- Upload status is shown from the start of preparation through transfer, with a timeout message for stalled transfers.
- The royalty overview now includes a prominent total-streams figure across the live releases returned by the royalty API.
- Per-release stream counts and royalty amounts have stronger visual hierarchy. Currency formatting and existing USD behavior are unchanged.
- Existing iOS-inspired glass surfaces, route transitions, scroll reveals, tactile button feedback, branded loader and reduced-motion rules are retained.

## Important deployment configuration

The browser uploads directly to the private R2 bucket. The R2 bucket CORS policy must include the production custom domain `https://fpp.midamapromo.co.za`, as documented in `R2-CORS-SETUP.md`. This configuration is outside the application source and cannot be changed by a ZIP update.

## Verification status

- This package is a source update, not a production deployment.
- Run both TypeScript checks and the Pages production build in the existing Windows project.
- Test a draft with missing artwork, main audio and optional instrumental; confirm the new assets appear on the draft and are downloadable.
- Test replacing existing assets and confirm the track points to the newly uploaded asset.
- Verify the royalty totals against live release records and manually recorded royalty values.
- No database migration, database push, seed, or currency logic change is required for these UI/upload changes.
