# Online multiplayer: connected careers and leagues

Lewis's 24 December request: multiple managers should link their games and leagues, playing in the same basketball world. This is additional to [private cross-device career sync](CROSS_PLATFORM_CAREERS.md). No multiplayer network service or public matchmaking is currently enabled.

## First playable release

- A manager signs in with their Rookie Quest account (guest career remains separate), creates a **private shared world** and selects leagues/rules, starting season, fictional roster balance version, game speed, advance deadline and maximum managers. Invite friends via revocable, expiring links; invited users select distinct unclaimed clubs, either in the same league or different leagues within one world.
- All human and CPU teams share one global player registry, one calendar, one seed, fixtures, injuries, tables, market, budgets and player/staff movement. A player cannot exist at two clubs or receive two conflicting contracts; transfers, trades and loans involving two human managers need consent from both and league eligibility checks. AI fills vacant teams.
- Each manager sees their club office and private scouting evidence, messages, finances and tactical decisions. Public league tables, fixtures, completed results and allowed news are common. A manager cannot read another's private scouting or edit their roster.
- Asynchronous first: each manager makes decisions on their own device, selects Ready, and the world advances once everyone is ready or the agreed deadline arrives. Host can pause, not secretly alter match results, and can set agreed AI fallback for idle managers. Support reconnect, host transfer, leave/rejoin and replacement manager without losing world history.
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
