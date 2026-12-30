# FPP update — follow-up UI and download fixes (29 December 2026)

This update builds on the existing Cloudflare Pages / Neon / R2 FPP project. It does not include `.env`, credentials, or a database reset.

## Changes

- Admin release review now presents clearly labelled download actions for Cover Artwork, each track MP3, and each instrumental MP3. Downloads use the admin-only signed R2 download endpoint.
- Kept the release detail page because clients need it to reopen and complete saved drafts. Removed the obsolete one-line `First name|Surname|Role|Instrument` credits editor and replaced it with the same structured Composer / Producer / Lyricist / Performer editor used in the submission form.
- Added structured credit editing to saved drafts, including a performer instrument/role dropdown.
- Added a native time picker for TikTok start time in new submissions and saved drafts, with the value stored as milliseconds.
- The two-week delivery recommendation now appears only when the chosen date is fewer than seven days away.
- Removed the duplicate release-wide instrumental switch. Instrumental status is selected per track; lyrics and lyricist fields are hidden only on that track.
- Entering a Version line automatically turns YouTube Content ID off. The Version field explains to leave it blank when no version applies, and Content ID cannot be re-enabled while a version is present.
- Artist creation is a single action above the Primary and Featured artist dropdowns. Saving a new artist no longer assigns it a role automatically; clients select it from either dropdown afterwards.
- Added separate request checkboxes for a missing Spotify artist profile and a missing Apple Music artist profile. The selected services are saved on the Artist record.
- Added the FPP logo to client and admin dashboard headers, browser favicon / Apple touch icon, and link-sharing Open Graph / Twitter preview image.
- Replaced the basic loading spinner with a branded animated loader.
- The admin service-request page continues to show OAC, takedowns and withdrawals only; the removed Artist Profile Requests dashboard section has not been restored.

## Database change required

The Artist model now includes `profileRequestServices` (JSON) to remember whether the client separately requested Spotify and/or Apple Music profile creation. From the existing project directory, run:

```powershell
npx.cmd prisma db push
```

This is an additive nullable field. Do not reset the database or use `--force-reset` / `--accept-data-loss`.

## Build and Preview deployment

```powershell
npm.cmd run build:pages
npx.cmd wrangler pages deploy out --project-name fpp-platform --branch fpp-testing
```

Keep `.env`, Cloudflare environment variables, Neon data, R2 bucket, and secrets unchanged. Do not deploy Production until Preview is checked.

## Verification note

All 53 TypeScript / TSX source files passed TypeScript parser syntax checks in the packaging environment. A full Next.js build was not run here: dependencies could not be installed offline because the local package cache did not contain every package. Run the build command above in the existing project environment before deploying.
