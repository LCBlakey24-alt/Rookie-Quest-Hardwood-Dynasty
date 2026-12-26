# Online multiplayer: connected careers and leagues

Lewis's 24 December request: multiple managers should link their games and leagues, playing in the same basketball world. This is additional to [private cross-device career sync](CROSS_PLATFORM_CAREERS.md). No multiplayer network service or public matchmaking is currently enabled.

## Owner refinement — 26 December: host or join multiplayer
The latest owner requirement supersedes the earlier unrestricted different-leagues proposal **for newly player-hosted worlds**. The host selects one country/competition system, common CPU difficulty, seat limit and (where supported) timed-days rule. Players may choose clubs only within that same competition system. A connected promotion/relegation pyramid may contain the divisions that genuinely interact (the Iberian top division and Division 2 are one system); two unrelated leagues, even in the same country, may not share a player-hosted career. Cross-border competitions such as US/Canada or Australia/New Zealand remain one league system; the Continental League remains separate. Existing legacy test worlds are unchanged and remain readable. The shared first-season engine does not yet carry promotion/relegation into its next season; use the already researched single-player pyramid as the reference and implement shared season rollover before advertising the full career.

- **Host a multiplayer league:** private by default; select competition system, common difficulty, available managers (2–16, bounded by clubs), and untimed all-ready by default; timed days only where that service supports the real scheduler. Create an independent server-owned world and host membership in one atomic, idempotent transaction. No posted host ID, seed, roster or rules. Use a separate restricted creation role and capped active/daily worlds to prevent storage abuse. The host has no power to impersonate members or force their Ready.
- **Private league:** host can create a single shareable invitation code containing the world ID and a 256-bit one-time server secret. Friends paste the code without entering a second ID. Existing separate-ID invitations still work. Each invitation is one-use, expiry/revocation protected and shown only once; the host can make a code for each friend. A reusable limited-use code can follow only with explicit per-account redemption receipts, revocation and admission controls; never expose a private world in public search.
- **Community leagues:** public visibility is an independently gated choice. The board displays only open, non-full public lobbies, their connected system, difficulty and seat counts; no player identities, emails, private codes, internal data, chat or saves. Authenticated, independently admitted users may join through an atomic locked transaction; private/old/started/full leagues are never listed or joinable via this endpoint. Public discovery and admission are **not activated** just because this code exists.
- **Acceptance:** credit the first testers' all-Ready suggestion. On the exact hosted build, in a fresh untimed league with approved separate accounts, A clicks Ready while B is absent and the date must stay put; B reconnects, sees A waiting, then clicks Ready; both see exactly one new date and matching results after reload. Repeat with three approved seats only if Lewis also takes a club. Do not invite a child or assume participant ages; appropriate family admission/safeguarding and the public community privacy/moderation review are separate gates.

**Staged implementation:** `src/game/sharedLeagueInvite.mjs` handles the single-code envelope; `hostedLeaguePolicy.mjs` declares the exact systems; `server/playerHostedLeagueService.mjs` adds verified title-authorized creation/listing and a concrete isolated public-beta PostgreSQL store behind an explicit, currently unmounted mode. `db/hardwood/hosted-league-creation-candidate.sql` is unapplied and requires disposable native role/RLS/transaction checks. Existing hosted config does not supply the new creation pool/capabilities. The public join endpoint is independently default-off. A host setup/community UI is rendered only with explicit capabilities; the normal trial remains read-only or invite-only as previously configured. No public signup, shared-account gate, service, price, migration or existing save is changed. The focused tests plus native and browser workflows verify before any rollout.

## First playable release

- A manager signs in with their Rookie Quest account (guest career remains separate), creates a **private shared world** and selects leagues/rules, starting season, fictional roster balance version, game speed, advance deadline and maximum managers. Invite friends via revocable, expiring links; invited users select distinct unclaimed clubs, either in the same league or different leagues within one world.
- All human and CPU teams share one global player registry, one calendar, one seed, fixtures, injuries, tables, market, budgets and player/staff movement. A player cannot exist at two clubs or receive two conflicting contracts; transfers, trades and loans involving two human managers need consent from both and league eligibility checks. AI fills vacant teams.
- Each manager sees their club office and private scouting evidence, messages, finances and tactical decisions. Public league tables, fixtures, completed results and allowed news are common. A manager cannot read another's private scouting or edit their roster.
- Asynchronous first: each manager makes decisions on their own device and explicitly selects Ready for that shared calendar date. The default private league advances only after every active human manager is ready for the same revision; an absent manager blocks advancement, and no host can silently force or skip a date. The host may pause and send optional reminders. The optional Timed Days candidate below is a separately agreed lobby rule; idle-manager replacement remains future work, never the default. Support reconnect, host transfer, leave/rejoin and replacement manager without losing world history.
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

After start, each manager submits (or accepts the defaults for) five normal tactical choices, then independently sets Day Ready with the exact shared date. A ready manager must cancel readiness before editing tactics; stale dates and new action IDs for duplicate readiness are rejected. Final Ready simulates all scheduled games for that day once with the real basketball engine and deterministic server seed, advances by one calendar day, and resets everyone’s readiness. Only the final regular-season date closes the phase. In untimed mode, no timer or host override advances a date. With a revision mismatch, refresh the world and reuse the same action ID for an unsuccessful command; successful command replays return the current projection without rerolling; conflicting reuse rejects. All commands are serialized in a single process; each committed state, receipt ledger and result is written to a temporary file, synced, atomically renamed, and directory-synced. A directory lock prevents two instances from writing the same store. Reconnection/restart returns the persisted result and idempotency receipt. A failed/crashed writer needs explicit operator lock recovery, and production requires a transactional database, durability/backup tests and concurrency/load validation.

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
One authoritative date per world. Broadcast each manager’s displayed ready status with the server revision; do not reveal their private tactical or recruitment plans. A valid Ready is idempotent for that exact date, manager and revision. A changed decision clears the relevant readiness. In the untimed default, only the final human Ready triggers one server transaction to settle date-specific fixtures and other scheduled events, update standings and market once, advance the date, reset readiness, and publish the same snapshot to all members. Reconnect returns the current world date and readiness; stale commands are rejected. Single-player fast-forward remains separate. Invite users into one jointly selected new world/career, never merge two divergent careers implicitly. Test disconnected wait, two simultaneous last-ready actions, duplicate/replayed commands, same results, private scouting, transfer consent, calendar rollovers and permission isolation before private release.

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

### Optional Timed Days candidate (server-only and local durable timer)

Untimed shared leagues keep the strict all-manager barrier by default. In a calendar
lobby, the authenticated host can choose Timed Days alongside the CPU difficulty:
`{kind:'timed-days',enabled:true}` defaults to ten real minutes per in-game day;
`minutes` optionally specifies a whole number from 5 to 60 (including the proposed
5/10/15/20 presets), and `enabled:false` returns to untimed mode. Changing it clears
lobby readiness so everyone must agree to start. It cannot change once started and
legacy opener-only worlds cannot use it. No client time or client-supplied deadline
is accepted.

On start, the server stores an authoritative UTC millisecond deadline in the private
world snapshot and exposes it with the duration in the authorized view. Every
manager has the same decision window. A final Ready before expiry progresses early
through the existing settlement engine; at/after the deadline, new late actions
are rejected pending the server advance. The trusted deadline worker settles
exactly the current date once, using submitted/current tactics and prior settings
for missing decisions, then resets readiness and starts a fresh full-duration
decision window. The last advance stores its date, reason, old deadline and
server time. Old commands, stale scheduled jobs and duplicate actions cannot
settle the same date again. A restarted worker processes one overdue date then
grants the next full window, rather than burning an entire offline season.

`createSharedLeagueDeadlineProcessor` is a server-only transaction operation;
it locks the same world, checks day/revision/deadline, preserves private state
and commits results and timer together. It accepts an optional expected job
identity from a trusted scheduler; a stale job is rejected, so a real scheduler
must refresh/retry the current due world (polling can omit the old identity
and recheck current state under lock). No new browser command can force a tick.
No database schema, role, hosted service, provider flags, or public API route
are changed.

The actual local-only loopback service also runs a process timer that discovers
persisted world files, independently of client requests, and uses its existing
exclusive directory lock and atomic fsync/rename. The test advances an injected
server clock (rather than waiting ten real minutes), observes the real timer
settle on disk without a client, closes/restarts the service after an overdue
deadline, and verifies a single advancement and fresh window. The transaction
contract test injects a failed final compare-and-set write, retries concurrently
and verifies one committed deadline plus fixture settlement, no duplicate fixture settlement
or extra date, and rejects altered deadlines. Test commands:
`node --test test/shared-league-http.test.mjs test/shared-league-postgres-store.test.mjs`.

This remains a local/server candidate for the frozen first-season calendar
simulation. Before beta, schedule durable due-world polling on the actual
backend with bounded retry/lag monitoring and a native PostgreSQL concurrency
test; provide a visible host consent/duration setting and countdown,
reconnect/stale-decision UX, and explicit offline-manager policy for every
future market and finance decision. No live scheduler, countdown screen, public
online league or production deployment is implied.

### Native PostgreSQL private test gate (unpublished)

The next step is deliberately smaller than launching an online account system. An opt-in
QA workflow builds the **compiled** world engine (no Vite development loader or public asset
copy), initializes an empty disposable native PostgreSQL database and the proposed role,
and uses a separate restricted login to exercise the actual transaction adapter via two
independent HTTP clients on loopback. It races club claims, checks cross-league public results
and private tactics, verifies the untimed all-ready barrier, injects a final-write rollback,
retries concurrently, and reconnects after replacing the server and connection pool. A third
synthetic identity is denied. The test uses fixed local-only QA credentials and an in-memory
Auth stub, not real accounts or a live Supabase project. It refuses to run against an
existing auth/private schema. The CI service is disposable; no production migration is
applied. The optional test is at `test/private-beta/native-postgres.test.mjs`, in
`.github/workflows/private-multiplayer-native.yml`.

Next gates after the native test passes: isolated hosted private endpoint with genuinely
verified disposable identities, restricted database role, rate limits and explicit beta
world scope; test two separate phone/laptop browser sessions before enabling any real
manager invitation. Keep all unfinished modes locked in the public game. No signup,
cloud career backup, public matchmaking or trade feature is implied by this test.
