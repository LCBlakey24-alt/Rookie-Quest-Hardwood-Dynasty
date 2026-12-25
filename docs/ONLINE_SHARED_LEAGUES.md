# Online multiplayer: connected careers and leagues

Lewis's 24 December request: multiple managers should link their games and leagues, playing in the same basketball world. This is additional to [private cross-device career sync](CROSS_PLATFORM_CAREERS.md). No multiplayer network service or public matchmaking is currently enabled.

## First playable release

- A manager signs in with their Rookie Quest account (guest career remains separate), creates a **private shared world** and selects leagues/rules, starting season, fictional roster balance version, game speed, advance deadline and maximum managers. Invite friends via revocable, expiring links; invited users select distinct unclaimed clubs, either in the same league or different leagues within one world.
- All human and CPU teams share one global player registry, one calendar, one seed, fixtures, injuries, tables, market, budgets and player/staff movement. A player cannot exist at two clubs or receive two conflicting contracts; transfers, trades and loans involving two human managers need consent from both and league eligibility checks. AI fills vacant teams.
- Each manager sees their club office and private scouting evidence, messages, finances and tactical decisions. Public league tables, fixtures, completed results and allowed news are common. A manager cannot read another's private scouting or edit their roster.
- Asynchronous first: each manager makes decisions on their own device and explicitly selects Ready for that shared calendar date. The default private league advances only after every active human manager is ready for the same revision; an absent manager blocks advancement, and no host can silently force or skip a date. The host may pause and send optional reminders. Any future deadline or idle-manager substitution must be a separately agreed league rule, not the default. Support reconnect, host transfer, leave/rejoin and replacement manager without losing world history.
- Human-v-human scheduled games use the same engine on the server. First version resolves tactics submitted by both sides at the agreed deadline and streams recorded highlights to both. Later optional live coaching at legal stoppages, clock synchronization, spectators and notifications. Avoid forcing every player to be simultaneously online for an ordinary calendar day.
- Different independent single-player saves may be imported as **separate new shared worlds**, with explicit owner consent, validated versions and no duplicating players. Never silently merge two divergent calendars, player IDs or championships. For separate leagues joining the same universe, start from one chosen world snapshot and invite others to take clubs; later investigate a carefully validated migration or inter-world exhibition.

## Authority and data

Reuse the versioned simulation and save engine but move shared-world mutations into an authenticated server transaction. Keep world IDs, membership/club assignments, immutable league rules and engine version, public fixtures/results, private per-manager data, revision, action IDs, checkpoint and event history. Server determines the acting account from authentication, not from a posted account ID. Client commands have expected revision, unique idempotency key and an allowlisted payload; reject stale, repeated, or unauthorized actions, validate club ownership, date, budgets and roster limits. A host cannot impersonate another manager. Server advances a date once, atomically commits its result and broadcasts only authorized view projections. Never share entire career files containing private rival scouting or personal data with every browser.

Existing local save/import/export remains functional. This mode needs private account identity, authenticated server persistence, transaction conflict resolution, tests, backups, deletion/export and realistic multiplayer load/performance measurements before beta. A free/low-cost private prototype is preferred, with hosting/storage quotas and operating costs confirmed before creating paid infrastructure. No live multiplayer claim, public invite, platform provider credentials or paid service setup until actually supported.

## Implementation order and acceptance

1. Pure versioned shared-world command/lobby model: unique club claims, ready barrier, permission checks, retry-safe revisions; unit test with at least two managers, two leagues, simultaneous actions and stale clients. **Foundation only; not online by itself.**
2. Private account and server persistence: authorized invite redemption, ACL checks, atomic commits, projection tests, two browsers joining one test-only world. Add server-owned world generation and fixture engine. Both clients must see identical results after reconnect.
3. Asynchronous multiplayer game UI: create/join/manage clubs, calendar ready/deadline, shared standings/markets and private reports. Real two-manager and cross-league transfer tests, recovery and abuse checks; prevent duplicated registrations and result double settlement.
4. Both managers coaching one match: queued changes, deadline/timeouts and deterministic idempotent game events; disconnected manager uses agreed coach fallback.
5. Approved cross-platform accounts, real controller/mobile tests and optional online competition. Public matchmaking, rankings and live spectator mode follow private-league reliability.

## Local HTTP proof of concept (not a public game service)

Run `node --test test/shared-league-http.test.mjs` from this repository after installing its normal development dependencies. This is a real two-client HTTP test on an ephemeral loopback port with a disposable on-disk store. It does not require a paid service, credentials, an online account, or a browser. It does **not** implement production login or a live multiplayer UI. Do not deploy `server/privateLeagueTestService.mjs`; it uses Vite's development module loader and synthetic accounts provided directly by a local test harness.

The prototype uses one immutable opening snapshot per world, capturing its recipe (legacy names/ratings or balanced-v1), season, engine version, league-specific rule IDs, players, clubs and fixtures. It never calls the single-player `showOpeningNames` mutator to construct a world. Matching IDs in independent saves do not imply shared registrations. Both workers use fresh copies for simulation; the opening data and digest persist alongside results. Server-owned seed, fixtures, rules and scores are not accepted from browser requests.

A lobby starts only with two distinct claimed clubs and both managers Ready. The host may choose one common difficulty before start; switching it clears everyone's readiness. Difficulty is a genuine CPU-only coaching rule, not a rating or luck bonus: Rookie uses balanced CPU tactics, Standard chooses a legal preset based on the CPU roster's archetypes, Veteran compares approved presets with the existing win-probability engine against fixed default opposition tactics. It never consults private human tactical submissions; human-v-human matches retain the same engine and rules across all difficulties. New test worlds now use the existing regular-season fixture calendar across their selected leagues. The common date starts at the earliest scheduled fixture; every calendar day, including idle days, requires all managers to mark Ready for that exact date. All fixtures due that day, including CPU-v-CPU fixtures, settle in one transaction. This version covers first-season regular fixtures only using frozen opening rosters: standings, transfer/contract database, club/medical/financial progression, offseason, playoffs, and live coaching remain separate implementation work. Older opener-only snapshots retain their existing behavior.

After start, each manager submits (or accepts the defaults for) five normal tactical choices, then independently sets Day Ready with the exact shared date. A ready manager must cancel readiness before editing tactics; stale dates and new action IDs for duplicate readiness are rejected. Final Ready simulates all scheduled games for that day once with the real basketball engine and deterministic server seed, advances by one calendar day, and resets everyone’s readiness. Only the final regular-season date closes the phase. No timer or host override advances a date. With a revision mismatch, refresh the world and reuse the same action ID for an unsuccessful command; successful command replays return the current projection without rerolling; conflicting reuse rejects. All commands are serialized in a single process; each committed state, receipt ledger and result is written to a temporary file, synced, atomically renamed, and directory-synced. A directory lock prevents two instances from writing the same store. Reconnection/restart returns the persisted result and idempotency receipt. A failed/crashed writer needs explicit operator lock recovery, and production requires a transactional database, durability/backup tests and concurrency/load validation.

Only authenticated local test sessions can read the world. The host is not allowed to act on another manager's behalf. The API projects public club identity, claims, fixture IDs/status/rules, shared results and own club's roster/plan, current date and common dated schedule. It intentionally does not return the seed, raw save, account IDs, session hashes or private opponent tactics. Tokens are generated at random, returned once from the trusted test harness and stored only as hashes; there is no HTTP provisioning endpoint, no production user creation, no invites and no external/public listener. The exact test uses independent HTTP clients, checks cross-world token denial, simultaneous claims and Ready writes, one durable legacy human-v-human result and a multi-day calendar world with cross-league club claims, CPU fixtures, idle days, exact-date rejection, duplicate/parallel submissions and reconnect/restart; separate legacy/balanced worlds and different league rule IDs.

### Before a real private beta

- Replace synthetic sessions with audited platform/account authentication, expiring revocable invitation redemption, ACLs, authorization on every mutation, TLS and same-origin/CSRF protections appropriate to session method, secure account/secret storage and rate limits.
- Replace the one-process test JSON store with a transactional DB (optimistic revisions and unique membership, fixture and action keys); use atomic settlement and explicit persistent engine-version migrations. Add audit logs, backup/restore, deletion/export, crash and race tests. Never expose a file path or raw world to clients.
- Replace SSR/dev loading with a compiled, pinned server-only simulation entry that can be deployed independently. Apply snapshot rules and world-local data to every engine operation; no single-player global roster mutations, seed/hidden scouting leakage or account IDs in projections.
- Build private test UI for create/join, member/host controls, shared difficulty, Ready, own plans/roster, fixtures and result projections; implement refresh/retry/reconnect, accessibility, all-manager date readiness, full GM calendar progression, standings and private transfers, in that order.
- Then request a specific low-cost hosting/auth/storage proposal and conduct separate real two-device tests. Do not advertise or enable public online multiplayer on the strength of this loopback prototype.

### Manager-to-manager contact in a shared league
The requested in-game phone/email is a private channel between verified managers in the same
world, not a way to access their real email addresses or phone numbers. Send only after explicit
manager action; recipient can mute/block/report. Avoid public contact discovery. Trade proposal,
counteroffer, acceptance and cancellation must be durable records and require both parties'
explicit consent; verify roster, league, salary, deadline and registration on the server in one
transaction. Do not allow free-form chat to execute trades automatically. Shared-world state
must remain server-authoritative, with per-user message access checks and abuse/rate controls.

## Strict daily ready barrier (24 December refinement)
One authoritative date per world. Broadcast each manager’s displayed ready status with the server revision; do not reveal their private tactical or recruitment plans. A valid Ready is idempotent for that exact date, manager and revision. A changed decision clears the relevant readiness. Only the final human Ready triggers one server transaction to settle date-specific fixtures and other scheduled events, update standings and market once, advance the date, reset readiness, and publish the same snapshot to all members. Reconnect returns the current world date and readiness; stale commands are rejected. Single-player fast-forward remains separate. Invite users into one jointly selected new world/career, never merge two divergent careers implicitly. Test disconnected wait, two simultaneous last-ready actions, duplicate/replayed commands, same results, private scouting, transfer consent, calendar rollovers and permission isolation before private release.

### Authenticated server adapter candidate (no listener or deployment)

`server/sharedLeagueRequestAdapter.mjs` is a server-only Request/Response adapter. It requires an injected identity verifier, transaction store and the same server-owned simulation/projector. The provided Supabase verifier calls `auth.getUser(accessToken)` on a server-created client for Hardwood's dedicated Supabase project (publishable key, session storage/auto-refresh disabled). It accepts only a confirmed non-anonymous user ID returned by Auth, not a decoded JWT, custom header, posted account or service token. The route has no account-header fallback. The existing private schema is unchanged and remains inaccessible to browser roles.

An existing host alone can issue short-lived, single-use invitation tokens before the world starts; only a SHA-256 hash is stored in the private record. Redemption checks the authenticated user, expiry, lobby phase, capacity and single-use state in the same transaction, creates a membership, invalidates prior lobby readiness and prevents duplicate redemption. Host revocation deletes an unredeemed invite by its original token. The host can neither act for another manager nor force the date barrier. Foreign-world reads/claims return the same unavailable response as a missing world. Successful invitation tokens are shown once, never returned in ordinary world views; the host must share them privately. World creation and account management remain separate trusted operations.

The adapter's `store.transact(worldId, callback)` contract requires a consistent locked record and atomic commit of the entire next state. A real DB implementation must lock the world row, compare revisions, update snapshot + membership mirror + invite hash use + action receipts + fixture settlement unique keys in one transaction, and roll back all of them on error. Use the existing `hardwood_private` schema's world/membership/receipt/settlement tables, not browser REST writes; no key or whole-world row belongs in client code. The test store uses serialized in-memory reads and commits, so it proves adapter behavior, not persistence, process durability, database privilege isolation or production concurrency. The separate loopback HTTP prototype remains synthetic and local-only.

Run `node --test test/shared-league-auth-adapter.test.mjs`. The fake Auth verifier and fake transactional store exercise anonymous/unverified/spoofed/foreign-world rejection, expiry and revocation, one-time invite redemption, simultaneous club claims, non-host denial, duplicate final-ready settlement and reconnect to the same world. No real Supabase requests or accounts are used. Before enabling private beta, implement the Postgres transaction adapter and audit its role grants and RLS, verified real Auth sessions/revocation, fixed origin/TLS and rate limits, invite UX, world creation, account deletion, cleanup, actual two-device tests, and production capacity/backup/restore. No paid infrastructure is authorized by these tests.

### PostgreSQL transaction adapter candidate (disposable WASM SQL validation only)

`server/sharedLeaguePostgresStore.mjs` implements the Request adapter's store contract with an injected node-postgres-compatible Pool. It opens one dedicated connection, starts a transaction, locks the target world via `SELECT ... FOR UPDATE`, checks the snapshot revision/identity/phase/engine and validates its membership, receipt and settlement mirrors. It then executes only fixed parameterized statements: insert/update club claims, issue or redeem/delete eligible invite hashes, append immutable action receipts and fixture settlements, and update the world snapshot with an exact-revision compare-and-set. The full settled fixture and its tactics are retained in the private settlement JSON for audit; public clients still get only the authorized result projection. A response is returned only after commit. Any failure rolls back the entire transaction, including receipts and fixtures. The connection is discarded if rollback itself fails. A caller must refresh/retry with the same action ID after ambiguous network failures.

`db/hardwood/shared-league-server-role.sql` is an **unapplied** least-privilege role/policy proposal. It creates a dedicated NOLOGIN, NOBYPASSRLS role with operation-specific private table grants. It gives no browser role privileges, no world creation/deletion, no membership removals, no receipt/settlement rewrites, and only permits deletion of unredeemed invites. The operator must separately provision a server-only LOGIN with this role after review. The existing account foundation schema and live Supabase project were not modified.

`node --test test/shared-league-postgres-store.test.mjs` uses a strict query-client fake to exercise the same authenticated invite/claim/day-ready flow and simulated world locks, parameter lists, exact revision, duplicate ready requests and mirrored writes. It injects a failure after receipt and fixture writes but before final world update; the snapshot, receipt and fixture rows must all roll back, then a retry commits once. It also rejects a callback attempting to rewrite settled results. This environment has no native PostgreSQL server/client or pg driver. The optional PGlite (PostgreSQL WASM) test below validates SQL syntax, schema execution, role grants/RLS and rollback in one disposable engine, but production driver serialization, network commit ambiguity, true multi-process contention, performance and database crash recovery remain **not verified**. Run on an isolated native PostgreSQL/Supabase test database with synthetic identities, a real pg pool, concurrency and failure injection before considering deployment. Full snapshot/result mirroring currently prioritizes integrity over scale and must be profiled before any larger league release.

Optional SQL verification: install the official `@electric-sql/pglite@0.6.4` package into a separate temporary prefix (never this project), then run `HC_TEST_PGLITE_MODULE=/absolute/temp/prefix/node_modules/@electric-sql/pglite/dist/index.js node --test test/shared-league-pglite.test.mjs`. It creates a disposable in-memory PostgreSQL WASM instance, stub auth schema and two synthetic UUIDs, applies the actual existing account foundation and unapplied server-role migration, verifies anon/authenticated reads and writes fail, verifies the server role cannot delete worlds or rewrite receipts/results, then executes the real store SQL using that role. Injected failure at final snapshot update rolls back all receipts/fixtures; retry settles once (revision 11, six fixtures, seven receipts in the tested world); reconnect and duplicate replay agree. This was verified locally in PGlite, not against live Supabase or a native PostgreSQL server. It is skipped in ordinary project tests unless explicitly enabled.

### Private manager contact candidate (server-only)

After a shared league starts and each club is assigned, the existing authenticated command
adapter accepts `send-message` with a claimed recipient club, a fictional in-game phone/email
channel and up to 500 characters of plain text. Sender club is derived from the verified session.
The same strict revision and action-ID receipt rules apply. Only sender and recipient see the
message history in their world projection; a host receives no special read access. Managers can
block/unblock a specific peer; blocking prevents future contact in both directions while leaving
existing history unchanged, and others cannot see the recipient's block list. Messages neither
execute a trade nor change tactics, readiness, the calendar or any settled game.

The message history and contact preferences are optional fields in the existing private snapshot;
older shared worlds load with an empty contact history. The transaction store keeps prior
messages immutable and uses the same row lock, revision and receipt commit, so a failed write
rolls back both message and receipt. The store rejects changes to the started world's club ownership; future manager replacement
must migrate contact history to account-bound authorization instead of exposing it to a new manager.
Social commands use the common revision, so a concurrent ready command may need to refresh,
and they share the current prototype's bounded 1,024-action receipt ledger.
The prototype limits messages to eight per sender per
shared date and 256 per world; these are development bounds, not a final abuse-control design.
No schema/role migration, listener, production account, public flag or new service is needed for
these local tests. There is no player-facing messaging UI or real email/SMS integration.

The expanded `test/shared-league-postgres-store.test.mjs` uses three independently authenticated
synthetic managers plus an outsider: it checks private visibility including host exclusion,
spoof/reject paths, duplicate requests, stale revisions, blocked contact, message limit, rollback
and reload, and the daily ready barrier remaining independent. It validates the existing
parameterized transaction contract with a mock pool, not a live database. Before beta, repeat on
isolated native PostgreSQL, add report/moderation controls, per-account real-time rate
limits, retention/export/deletion policy, secure plain-text rendering, actual sign-in/transport
and two-device UI tests. Trade offers remain a separate explicit consent workflow.

### Recoverable invitation acceptance candidate (server-only)

The private authenticated adapter now returns an additional non-secret `inviteId` with issuance.
If the host loses the response containing the one-time secret, `GET /worlds/:id/invites`
returns the lobby revision and pending/expired/redeemed metadata only. The identifier is a
domain-separated hash of the stored redemption hash, not a redeemable token; neither raw token,
redemption hash nor redeemed account identity is returned in this list. The host can revoke an
unredeemed invitation by its management ID (or the original secret for older clients), then
issue a new secret. Only the authenticated lobby host has list or revoke permission; no new
database column or access grant is needed. Pending invitations still expire and are single-use.
Redemption after a successful transaction is retryable by the same verified member, including
after expiry or season start, returning that member's existing world view without creating a
duplicate membership or changing revision. Other accounts still receive the same unavailable
response whether an invitation is absent, expired, revoked or used. Repeated acceptance is
recovery of an existing membership, not extension of a token's authority.

The adapter and PostgreSQL-store contract tests cover lost issuance response recovery,
host-only metadata, missing/foreign membership, stale revocation, failed redemption rollback,
simultaneous identical redemption, other-account rejection, and after-start/restart retries.
They use synthetic identities and a private in-memory/transactional mock store; no live token,
Supabase database, real email delivery, public invite page or account UI is configured. A native
database concurrency test and production invitation UX remain necessary before beta.
