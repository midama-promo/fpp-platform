# FPP update — 29 December 2026

This is an additive update to the existing FPP Cloudflare Pages / Neon / R2 project. It does not include `.env`, account credentials, or a database reset.

## Included in this update

- Removed release-level artist selection/creation from the client release-details step. Primary and featured artists are assigned per track, using saved artist dropdowns; new profiles can be created from either track selector.
- Added multi-entry track credits for Composer, Producer, Lyricist (when the track has lyrics), and Performer. Performer credits include an instrument/role field.
- Added in-browser MP3 preview after selecting a track file.
- Added server-side draft creation. Drafts can be reopened from My Releases; the release detail page supports continuing track metadata, artist selections, artwork and audio uploads, and then submitting.
- Added editable artist profiles, Spotify / Apple Music links, and additional labelled HTTPS links. Profile photo upload is intentionally not included.
- Reworked OAC topic-channel entry into separate addable URL fields. Admin can view requests and set Pending / Processing / Approved / Rejected; rejection requires a reason.
- Removed Artist Profile Requests from the admin service-request dashboard.
- Added Live release status, required pre-save URL for Delivered and smartlink URL for Live, plus client-side progress bars and smartlink display.
- Added a random FPP catalogue number to client and admin catalogue entries.
- Admin catalogue entry no longer asks for or uploads MP3 files; it uploads cover artwork only and enters the review pipeline.
- Added admin asset download links for files already attached to releases, and editable UPC / track ISRC fields.
- Added client profile editing for first name and surname, plus email change with OTP verification.
- Added admin client suspension / restoration (Ban / Unban). Existing impersonation remains available.
- Updated the OTP sign-in screen to automatically verify when all six digits have been entered.
- Added translucent card surfaces, rounded controls and subtle motion styling.
- Royalty totals and withdrawal limits are calculated from Live releases and outstanding withdrawals.

## Database schema sync

The Prisma schema now includes:
- `ReleaseStatus.LIVE`
- `Release.catalogueNumber` and `Release.smartlinkUrl`
- `TrackCredit.instrument`
- `Artist.otherLinks` and `Artist.updatedAt`
- `User.surname` and `User.pendingEmail`
- `OtpCode.purpose`

From the existing project directory, run:

```powershell
npx.cmd prisma db push
```

This is intended to be additive. Do not use `--force-reset` or `--accept-data-loss`. If Prisma proposes dropping data or destructive changes, stop and share the output before accepting anything.

## Important limitations / verification

- Wise is not connected to this project. The requested “Royalties assigned automatically by Wise Royalty Payout” wording is displayed, but royalty values are still entered by the admin per release. No automatic Wise data import or Wise payout execution is claimed by this update.
- The admin catalogue entry is audio-free and follows the release/track metadata pattern, but remains a separate admin form rather than a pixel-identical copy of the client wizard.
- No production build or live Neon/R2/Resend end-to-end test was run in this packaging environment because the project dependencies and account services are not present here. TypeScript/TSX syntax transpilation passed. Run the normal local build and verify the Preview deployment before Production.
- Keep the existing `.env`, Cloudflare environment variables, Neon data, R2 bucket and `SESSION_SECRET` unchanged.
