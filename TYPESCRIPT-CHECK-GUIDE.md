# TypeScript check separation

The previous command `npx tsc --noEmit --strict --types @cloudflare/workers-types` applied Cloudflare Worker global types to the whole Next.js app. That is why ordinary frontend `response.json()` values were reported as `unknown` across many pages. Those reports should not be fixed by adding unsafe casts throughout the UI.

This handover separates the two TypeScript environments:

- The root `tsconfig.json` checks the Next.js app and excludes `functions/`.
- `functions/tsconfig.json` checks Cloudflare Pages Functions with `@cloudflare/workers-types`.
- `package.json` includes commands to run each check or both.

From the project folder in PowerShell, after `npm.cmd ci`, run:

```powershell
npm.cmd run typecheck:app
npm.cmd run typecheck:functions
```

Or run both:

```powershell
npm.cmd run typecheck
```

Do not use `--types @cloudflare/workers-types` on the root project.

Note: The ZIP was inspected and its TypeScript configuration was updated. A full dependency install and build could not be completed in this environment because `npm ci` timed out, so run the checks above locally before deploying. Do not deploy if either check reports errors.
