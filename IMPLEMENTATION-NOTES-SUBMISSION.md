# FPP platform implementation update

This archive builds on the existing FPP application. It preserves the existing authentication, account records, Neon database, R2 upload approach, Resend email integration, Cloudflare Pages configuration, and current dashboard/admin pages. It does not include a database reset, `.env`, or production credentials.

## Release submission and artist workflow
- Clients can save artist profiles with Spotify and Apple Music links, request a new profile, and reuse saved artists as release primary artists or track featured artists.
- Release-level primary artists are persisted in the Prisma implicit `PrimaryArtists` relation and copied into track-level `TrackArtist` records. Track-level featured artists are also persisted.
- Genre and language are dropdowns. The language selector is built from a broad ISO 639-1 language-code list using the browser's `Intl.DisplayNames` support; genre options are a broad music-industry taxonomy, not a claim that one universal exhaustive genre catalogue exists.
- Cover artwork has a minimum 1500 x 1500 pixel client-side check and separate upload area. Each track has its own MP3 audio upload and optional instrumental MP3 upload.
- Singles are restricted to exactly one track and their track title follows the release title. EPs and Albums support multiple tracks.
- Release date cannot be today or tomorrow. The two-week recommendation is shown as recommended, not mandatory.
- Release and track metadata includes UPC/EAN input, genre, language, label, C/P year and holder, store and territory preferences, content protection switches, version line, licensing type, iTunes pricing, ISRC, ISWC, TikTok start time, work type, explicit flag, lyrics, instrumental state, and legal-name composer/producer/lyricist credits.
- YouTube Content ID requires a separate confirmation of 100% exclusive rights. All releases also require a rights/permission declaration.
- All Stores (400+) and Worldwide are selected by default. Turning either off requires notes specifying the requested stores or territories.
- The client release list uses release cards. Release details show the status, permitted correction fields, uploaded files, stream count, royalties and presave URL.

## Admin and catalogue workflow
- Admin client registration sends an invitation email explaining the client has been automatically registered.
- Admin can open a client view and exit back to the original admin session. Impersonation start is written to the audit log.
- Artist profile requests appear in the admin service-request queue.
- Admin release review supports In Review, Corrections Required, Processing, Delivered and Rejected, with reason emails.
- Admin can choose the exact fields the client may edit when corrections are required.
- Admin release detail includes presave URL, royalty amount and stream count assignment.
- Admin can register a legacy catalogue release for a client, including release metadata, track credits, audio and artwork. It is added to the client's catalogue as Delivered after required uploads complete.
- Admin can view encrypted bank payout details, upload payment proof, and open the proof file. The API prevents a withdrawal from being marked Completed until proof is attached.
- Client bank payout details are encrypted before storage. The withdrawal form only collects bank-transfer details and explicitly tells clients not to enter card numbers, PINs or CVVs.
- OAC requests enforce a minimum of 100 subscribers and support multiple Topic channel URLs. Takedown requests remain available for all client catalogue releases, including legacy entries.

## Database update required (additive only)
Additive columns were added to the existing `Release` and `Artist` models:
- `correctionFields` (JSONB), used to lock client editing to admin-selected correction fields.
- `streamCount` (BIGINT, default 0), used for per-release stream totals.
- `Artist.profileRequestStatus` (TEXT), used to track submitted, in-process, completed and rejected artist profile requests.
- `Release.rightsConfirmedAt` and `Release.youtubeExclusiveRightsConfirmedAt` (TIMESTAMPTZ), used to record the rights declarations at submission.

After copying the source into the existing project, run this additive schema sync from the project folder:

```powershell
npx.cmd prisma db push
```

Do not use `--force-reset` or `--accept-data-loss`. The equivalent SQL is in:
- `prisma/migrations/202612290001_add_correction_fields/migration.sql`
- `prisma/migrations/202612290002_add_stream_count/migration.sql`
- `prisma/migrations/202612290003_artist_profile_request_status/migration.sql`
- `prisma/migrations/202612290004_rights_confirmation_timestamps/migration.sql`

No `.env` file is included. Keep the existing `.env` and Cloudflare environment variables unchanged.

## Validation status and limitations
- TypeScript syntax transpilation was run across the source files.
- Pages Functions type-check was run with temporary declarations for external packages; this checks project code types but does not replace a real dependency-backed build.
- App TSX type-check was run with temporary framework declarations; this does not replace Next.js's production build.
- A full `npm run build` could not be run in this environment because the archive's dependencies could not be installed before the package-install command timed out. Therefore this archive is not represented as production-build verified.
- Real database/API end-to-end tests against your Neon and R2 accounts have not been run. Apply the additive schema update and verify in Preview before deploying to Production.

## Important operational notes
- A blank UPC/EAN is left for distributor assignment; the app does not fabricate a barcode that might not be licensed for commercial distribution.
- The platform is audio-only. Legacy VIDEO enum values remain in the Prisma schema solely for compatibility with existing database values; no video submission UI or upload endpoint is offered.
- Keep `SESSION_SECRET` stable. Existing encrypted payout details depend on it for decryption.
