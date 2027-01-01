# FPP Resend email templates

This project uses nine published Resend templates. The template aliases are stable identifiers used by the FPP application; Resend also returns the account-specific template IDs and the setup script saves them in `resend-template-ids.json`.

## Create all templates in one run

1. Confirm your sending domain is verified in Resend.
2. Open PowerShell in the project folder.
3. Run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\create-resend-templates.ps1
   ```

4. Enter your Resend API key at the secure prompt. It is not written to a file.
5. Enter the exact verified sender configured for FPP, for example `FPP <mail@yourdomain.com>`.
6. The script creates or updates and publishes all nine templates, then writes the generated IDs and aliases to `resend-template-ids.json`.

The script is safe to rerun: it updates templates with the same aliases rather than creating duplicate copies.

## Template inventory

| Alias | Purpose | Recipient |
|---|---|---|
| `fpp-verification-code` | Sign-in and email-change verification codes | Client |
| `fpp-client-welcome` | Client account invitation / welcome | Client |
| `fpp-release-submitted` | Release submission confirmation | Client |
| `fpp-release-status` | Release processing and takedown lifecycle updates | Client |
| `fpp-takedown-admin` | New takedown request alert | Active admins |
| `fpp-oac-admin` | New YouTube OAC request alert | Active admins |
| `fpp-oac-status` | OAC request status update | Client |
| `fpp-withdrawal-admin` | New withdrawal request alert | Active admins |
| `fpp-withdrawal-status` | Withdrawal status update | Client |

All messages use the same dark FPP / Mid-Ama Promo identity and responsive email layout.

## Security and behavior

- No Resend API key is stored in this repository or generated ID file.
- The application sends through the published Resend templates.
- The sender address comes from the existing `EMAIL_FROM` runtime environment variable.
- Notification failures are logged and do not roll back a release, OAC, takedown, or withdrawal database operation.
- Withdrawal notification emails intentionally omit bank account details. Admins must view payout information through the authenticated FPP admin workspace.
- No email is sent to clients about another client's request.
- The app uses stable Resend template aliases as template identifiers. Resend accepts a template ID or alias when sending.

## After creation

The template IDs are account-specific. Keep `resend-template-ids.json` as a reference. No new Cloudflare environment variables are required because the application uses the stable aliases.
