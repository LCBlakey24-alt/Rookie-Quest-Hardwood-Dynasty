# Private account and cloud-career foundation

The game remains fully playable offline without an account. The account panel is deliberately disabled
unless all three web build environment variables are configured:

- VITE_HARDWOOD_CLOUD_BETA=true
- VITE_HARDWOOD_CLOUD_URL (the dedicated project's HTTPS API)
- VITE_HARDWOOD_CLOUD_PUBLISHABLE_KEY (sb_publishable_... only; **never a secret or service key**)

It is hidden in the native desktop build until secure native sign-in callbacks are implemented and tested.
Email/password is the first beta identity method; Google/Apple and console provider linking are not yet configured.
Before enabling a public beta, configure the precise site/redirect URL, verified email sending and password recovery,
rate limits, account deletion, privacy disclosures and retention. Test confirmation and recovery on real devices.
The default Supabase email service is limited and not a production email provider.

From Load Game, a verified account can explicitly back up the last committed checkpoint of a named GM
career. The client does not sync automatically, overwrite a remote version, or upload the current unsaved
game. Each account/career/revision key is immutable: a repeat of the same revision is an idempotent
"already backed up" result. Restore downloads and validates a copy using the same importer, then
asks for a new local career name. This deliberately avoids silently overwriting saves on two devices.
Removal affects only the chosen cloud checkpoint and requires a second click. The free prototype
limits each checkpoint to 8 MiB, each account to 16 checkpoints and 32 MiB. Export/download remains
available without a cloud account. Public signup is not yet a release decision.

Database migration: db/hardwood/account-foundation.sql. It was applied to the newly created
**separate Hardwood project**, not the Rookie Quest website. Run db/hardwood/checkpoint-policy-test.sql
only in an isolated test transaction; it uses two synthetic UUIDs and rolls back all fixtures.
The schema uses verified Supabase identities, row-level access, explicit permissions, immutable
checkpoints and a quota trigger. No server credentials appear in source or browser variables.
Security advisor informational notices about no RLS policies on the private tables are expected:
they are inaccessible to anonymous and authenticated client roles.

The private schema has server-only world snapshots, exclusive club claims, expiring invite hashes,
durable action receipts and fixture settlement keys. The game-server implementation must authorize
verified identity, lock world rows transactionally, validate/recompute commands, and commit receipts,
memberships and settlement together; no public direct writes, no trusting a client's score/seed,
no private rival data returned. The local HTTP prototype is not hosted and is not production authentication.
Actual shared-league UI, full season/calendar, two-device real identity test, and a protected
transactional service are future work. Do not deploy server/privateLeagueTestService.mjs.

The pinned Supabase SDK requires Node 22 or newer. GitHub CI uses Node 22 for builds/tests,
Vercel project uses Node 24. The account SDK loads only when the beta panel is enabled.
