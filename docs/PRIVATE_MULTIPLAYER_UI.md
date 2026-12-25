# Private shared league UI (development only)

The production menu remains locked. No route imports this panel, and no account or
database change is made by this patch. The test harness injects a token provider
and uses synthetic members; the production boundary must use separately verified
Hardwood sessions and the dedicated private allowlist.

- Find membership-only campaigns, join by a single-use private invitation, or open
  a known league. Only the operator can provision worlds.
- Reserve distinct clubs, choose shared difficulty and optional 5–60 minute
  timed days (default 10), manage invitations, and start when all are ready.
- Read the shared day, results and fixtures; Ready decisions are revision checked
  by the server. Polling only reads, never settles games. Retry retains an action
  identifier after network/5xx ambiguity.
- Change a basic private tactical plan while authorized. No trade, roster mutation,
  full franchise UI, or public account sign-up is enabled.
- Tests exercise the actual server request adapter and engine with two independent
  synthetic members, plus malformed responses, membership listing and token privacy.
  Native database runtime tests remain part of the separate server gate.

Before an invitation-only release: complete exact build/type/lint tests, actual
two-browser UI acceptance, viewport/controller navigation and accessibility,
dedicated hosted identity/allowlist, restricted database credentials/migration,
durable out-of-band deadline scheduler, operational monitoring, privacy and
account rights. Do not unlock production or claim cross-device multiplayer ready
until those checks pass. See PRIVATE_BETA_RUNTIME.md for runtime prerequisites.

