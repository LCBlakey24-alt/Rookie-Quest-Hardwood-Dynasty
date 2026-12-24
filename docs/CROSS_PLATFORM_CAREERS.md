# Rookie Quest profile and cross-platform career saves

Requested by Lewis 24 December: start a Hardwood Champions career on mobile or laptop and continue the same career on another device, eventually Steam/console. This is cross-progression for a single-player career, not online multiplayer. The separate [online shared leagues roadmap](ONLINE_SHARED_LEAGUES.md) uses the same eventual identity but server-authoritative world state.

## Current baseline

Named careers use revisioned local checkpoints and previous-checkpoint recovery. Browser storage belongs to the device/browser profile and site origin. Desktop uses a career file. Export Save and Load/Import Save provide a manual transfer path. No cloud synchronization or account system is currently promised.

## First milestone: account and private career library

- Optional shared Rookie Quest identity, with verified sign-in and recovery, account deletion and sign-out; keep local/offline guest careers supported. Design provider-neutral identity so a web/phone login can later link platform IDs without asking players for console passwords.
- Each career has a stable unique ID, named slot, game identifier, schema version, checksum, created/updated timestamps, revision number and owning authenticated account ID. Server-side authorization must derive owner from the authenticated session, not a client-supplied ID.
- Versioned private save blobs with server metadata, size ceilings, retained previous revisions, migration and validation before loading; preserve existing local/export format and recovery. Never overwrite an existing career on first sign-in without showing what is being uploaded.
- Sync at committed checkpoints (career day, decisions, completed simulation minute or match; do not expose partially revealed play). Use conditional revision writes, idempotent retry keys, and offline pending queue. A stale revision must not silently replace a newer one. Offer choose latest, keep local as new copy, or review both versions. Show last sync, device name, status and failures.
- Cross-device handoff: pause/commit on A, reopen exact validated revision on B; confirm local changes before syncing if offline, show recoverable checkpoints. Can continue on local device when network unavailable and reconnect safely.
- Security: isolated account access, HTTPS, encryption at rest, rate limiting, validated uploads with limits, private tokens, no credentials in save files, abuse/expiry handling, data export and deletion. No public sharing by default. UK/EU privacy notice must describe actual data practices before shipping.

## Platform path

1. Browser laptop + Android/iOS web: one authentication identity, identical save schema; test guest import, sign-in, save on A, continue on B, offline sync, conflict/recovery, sign-out and deletion.
2. Windows/Steam native: use the same game-level account and save API for cross-progression, while deciding how to coexist with platform cloud storage without dual writes/conflicts. Test actual Steam build, including offline mode.
3. Console: obtain platform developer approvals, approved login/account-link flow, compliance and cloud/handoff certification; do not assume console store accounts automatically grant cross-platform synchronization. Test real devices before advertising support.
4. If later expanded across Rookie Quest games, isolate save namespaces per title. One identity does not mean each game shares unrelated career data.

Do not begin paid infrastructure, platform submission or migration of user data until scope and costs are agreed. Prioritize current 3D reliability and match-first layout before starting account implementation.

## Sign-in methods (confirmed 24 December 19:34)

- Google Sign-In and Sign in with Apple using the providers' official OAuth/OpenID Connect or approved platform sign-in flow. Never request a Google or Apple password inside the game, or store those passwords. Use a vetted identity backend, HTTPS, PKCE/state/nonce where applicable, validated tokens and provider subject identifiers.
- Email account option (verified email with passwordless magic link or secure password flow). Display account nickname separately from sign-in email. Provide accessible sign-in, sign-out, account recovery and deletion. Player must explicitly authorize linking a second provider to an existing account; no automatic account linking just because two providers report the same email.
- Handle Apple private relay addresses, revoked consent, changed email, multiple devices, and existing guest careers. Platform-specific developer registration/configuration and privacy disclosures must be confirmed before enabling provider buttons; no fake/dummy sign-in controls in public releases.
- Implement separately after the local game is stable: secure backend, private career sync tests, provider configuration with owner authorization, then profile UI. Do not spend money or create a credential without clear approval.

## Console account linking and one Rookie Quest Games identity (confirmed 19:35)

Rookie Quest Games is the canonical game account, with explicitly linked Google, Apple, email, Xbox/Microsoft, PlayStation Network and Nintendo accounts when each relevant platform permits the integration. A player can use their Rookie Quest Games credentials on supported devices without having to create another separate career. Never request platform credentials directly. Use official SDKs/approved authentication flow and stable platform identifiers. Verify developer-program eligibility, account linking requirements, consent, age/privacy rules and certification for each platform before offering the corresponding sign-in method. Platform sign-in may be automatic within its approved native environment; a browser may not support the same flow. Provide secure linking codes/approved flow where required rather than code/password workarounds.

Cross-progression requires compatible save-schema versions and a common private account library; an Xbox/PS/Nintendo login alone does not synchronize saves to the other platform. Support disconnect/relink without destroying the player’s career, carefully reconcile duplicate accounts and platform restrictions, and never expose private saved careers to other household members who share a device. Console UI needs controller-first focus navigation, readable television safe-area layouts, compact match overlays, no reliance on mouse hover, and actual certification testing. Record console support as future/conditional until real builds and identity flows are approved and validated.

### Migration and storage guardrails

The current production URL hardwoodchampions.vercel.app and previous playtest hoop-dynasty-manager.vercel.app are separate browser origins even when they serve the same deployment. Browser save storage does not migrate automatically. Keep Export Save usable from the original host, do not retire or redirect it without a migration route, and never instruct users to clear site data as a graphics troubleshooting step without first exporting a valued career. Pick one canonical origin for private Google/email first-sync tests. Existing 25-season soak measured approximately 1.03–1.20 MB per career; remeasure current replay-heavy and in-progress-match data before choosing bounded private blob uploads or a request-body architecture. Steam platform cloud storage is not the cross-platform web save backend. Apple web sign-in requires a correctly enabled primary Apple app and associated service configuration; confirm membership and cost before implementation.
