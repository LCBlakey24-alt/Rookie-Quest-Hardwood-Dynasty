# Private beta runtime (not deployed)

This candidate adds a server-only composition boundary and membership discovery. It does **not** expose a route or activate the public game. The existing separate Hardwood Supabase project must be the only Auth issuer; no shared Rookie Quest account is assumed.

## Trust boundaries

- `createPrivateSharedLeagueRuntime` is disabled unless the operator explicitly passes `enabled:true`, canonical configured project URL/ref, a **publishable** key, a nonempty allowlist of verified Hardwood user UUIDs, an actual restricted PostgreSQL pool and the compiled world engine. No configuration is read from a browser.
- The server SDK calls `auth.getUser(accessToken)` on the configured project for every request. There is no local JWT decoding or session trust. Auth persistence, URL detection and automatic refresh are disabled on the server. Anonymous or unconfirmed users and identities not on the private allowlist cannot access the runtime.
- The production account database, secrets and roles are not touched. Use a dedicated private beta test project or explicitly isolated disposable accounts before real testing. Do not expose the private schema through PostgREST or the service-role key to a browser.
- The SDK contract is documented at [Supabase getUser](https://supabase.com/docs/reference/javascript/auth-getuser) and [client initializing](https://supabase.com/docs/reference/javascript/initializing). Unit/native tests replace only the upstream Auth network response; they do not claim verification against a hosted project.

## Endpoint contract

After a separately reviewed deployment maps its authenticated same-origin prefix to this handler, provide a fresh access token as `Authorization: Bearer …`. Never put it in a URL or retain it in a debug log.

- `GET /worlds`: returns `{campaigns:[{worldId,phase,revision,difficulty,isHost,clubId}],nextCursor}`. The server joins only rows whose membership account ID matches the verified user. No world snapshot, private plan, invitation secret or other account ID is selected.
- `GET /worlds?after=<nextCursor>`: next 25 own campaign rows; omit when cursor is null.
- `GET /worlds/:id` and existing invitation/claim/ready/action routes use the same verifier and durable transaction adapter. The client must retain an action ID for retries and refresh on revision conflict.
- `POST /worlds` is intentionally unsupported. There is no public signup, campaign creation, matchmaking or untrusted save import.

`createPrivateLeagueProvisioner` is a separate, trusted operator-only operation using a separately provisioned restricted pool and unapplied `shared-league-provisioner-role.sql`. It builds an authored balanced opening world with at most two leagues, and commits world + initial host membership atomically. It never accepts a caller-supplied world snapshot. An existing world UUID conflicts and rolls back rather than replacing anything. The operator should verify creation via the user's authenticated campaign list if a response is lost.

## Remaining release gates (not optional)

1. Native CI role tests pass; test the exact compiled engine and private beta migration on a disposable database.
2. Deploy an isolated, authenticated private endpoint using least-privileged DB credentials and TLS, enforce service-level/IP/account rate limits, timeout and monitoring, validate hosted-project tokens with disposable identities (including expired, wrong-project, revoked and anonymous). Never deploy the synthetic Auth fetch.
3. Run a server-owned durable scheduler polling due world IDs and using the existing deadline processor. UI countdown is not authoritative; a browser cannot advance an expired day alone. Test scheduler restart and concurrent all-ready/deadline races.
4. Provide a player-facing private beta entry, separate login, membership discovery, invitation join, lobby and Ready states, explicit reconnect/conflict/offline handling, and mobile/desktop two-device acceptance with the same save. Keep public multiplayer locked.
5. Only after explicit review, privacy/reporting/moderation, production observability and complete multiplayer GM features should the public mode be unlocked.

## Test-only browser acceptance

The private client panel is deliberately not imported by any public route. `test/private-beta/browser/harness.mjs` requires an explicit QA opt-in and binds loopback only. It compiles a separate fixture entry, uses two independent synthetic browser identities and actual shared-world adapter/engine, and uses an in-memory test store. Native DB/SDK verification is still the separate private runtime gate.

The browser regression uses real Chromium at 1280×720, 1920×1080 and 844×390. It checks single-viewport enabled controls, membership discovery, invite/claim, host settings, readiness barrier, tactical privacy, ambiguous post-commit 503 exact-action retry, reconnect, campaign switching while an old read is held, and keyboard pagination. Host settings/invitations are separate bounded tabs; campaign identity is not discarded from the server when navigating back. No real project/accounts, public endpoint or production feature activation occurs.
