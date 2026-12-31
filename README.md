# Further Processing Project (FPP)

Audio-release processing platform for Single, EP and Album releases. See [Cloudflare deployment and migration instructions](README-CLOUDFLARE.md) before running or deploying.


## Implemented workflows

- Streams Analytics is scoped to Live releases. Releases without a weekly report display `-` until an admin records figures; weekly corrections update the existing release/week record.
- Takedowns are part of release processing. Clients request them from Live release details, and admins advance the release through Takedown Requested, Takedown Processing, Takedown Completed, or Takedown Rejected.
- Clients can delete only their own Draft or Submitted releases. The server enforces the restriction and protects releases with financial or historical records.

See `TESTING-REPORT.md` for the current verification status and `README-CLOUDFLARE.md` for reviewed test-only migration and deployment steps.
