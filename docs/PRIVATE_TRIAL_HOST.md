# Invitation-only hosted Hardwood trial — code only, not deployed

This separate Node entry serves only a built private trial UI and one same-origin private API. It never imports or changes a public Hardwood route. It is disabled by default; no login, service, database, role, account, signup or email is created by this work. The trial is intentionally **untimed**. Free Render services can sleep (see https://render.com/docs/free), so the host refuses every timed-day action, refuses starting a timed-enabled lobby or viewing/mutating a running timed world, and never starts the durable scheduler. Users can advance when every manager is ready; no guarantee of unattended daily processing.

## Before asking anyone to test

- All stacked private drafts and their exact native/runtime/browser/full Build checks must pass review.
- Use Hardwood's separate Supabase project only, not a shared account system. Privately, after the user approves, confirm existing dedicated accounts are verified and only explicitly invited UUIDs are allowlisted. The UI uses Supabase signInWithPassword directly over TLS (https://supabase.com/docs/reference/javascript/auth-signinwithpassword); the password never travels to the Node host. No signup, magic link, password recovery, social OAuth or automated email in the trial. Browser session remains in memory, with no persistent token storage; the server independently calls getUser and checks allowlist before the campaign picker opens. Disable public account signup in the actual project only after explicit approval and verify that it is off; this change does not alter Auth settings.
- Existing private schema/role migrations require separate review and approval. Never give server rights to anon/authenticated/service_role, and never put a privileged key in frontend config. Provision a distinct restricted LOGIN role and operator-only campaign creation as separate approved actions. Node role verification fails closed if missing or elevated. Render outbound IPv6 is unsupported; use the dedicated project's exact dashboard **shared Session pooler** host on port 5432 and login format restricted_role.project_ref. See https://render.com/articles/how-to-connect-a-render-service-to-supabase-postgres and https://supabase.com/docs/guides/database/connecting-to-postgres. The host must be explicitly copied from the project dashboard, never guessed. The runtime rejects transaction mode/6543, wrong project suffix, privileged roles or arbitrary hosts, verifies TLS with the trusted CA, applies and verifies statement/lock/idle-transaction timeouts on every session-pooler lease (https://supabase.com/docs/guides/database/postgres/timeouts), and checks actual current_user equals the base restricted LOGIN. Any mismatch fails closed. Direct db.<projectRef>.supabase.co remains an explicit option only on a future IPv6-capable host. Never use paid IPv4 addon or downgrade TLS.

## Host setup — only once the owner explicitly approves

Create a separate private trial service; do not replace the live public game. Start with HC_PRIVATE_TRIAL_ENABLED unset or 0. This starts an inert health-only process, no Auth or database configuration is read, no compiled game or scheduler is opened, and every non-health path returns 404. It can be provisioned without credentials or testers. Exact build command from repository root:

    npm ci && npm install --prefix private-trial --ignore-scripts --no-audit --no-fund --package-lock=false && node private-trial/build.mjs

The isolated server package pins pg 8.16.3; before longer-lived deployment generate and review a separate lockfile for that package. Start command:

    node private-trial/start.mjs

Health probe path /healthz reports process liveness only. Enabled entry requires explicit reviewed configuration; disabled entry only binds the inert health listener (no public/private game assets or API). Build only creates private-trial/.build assets; no production game bundle or routes are modified. Render injects PORT, otherwise defaults to 10000.

Required server-only environment (values provisioned by operator, not copied into GitHub/public config):

- HC_PRIVATE_TRIAL_ENABLED=1 only at final approved trial start
- HC_PRIVATE_TRIAL_WRITE_MODE=readonly (default when absent). Keep this value until reviewed backup/restore and compatible rollback checks pass. Then explicitly choose safe (normal writes, existing started live campaigns only) or live (also allow new live head-to-head campaigns). See [private rollout and rollback](PRIVATE_TRIAL_ROLLOUT.md).
- HC_PRIVATE_TRIAL_ORIGIN = exact canonical https://<trial-host> origin, no trailing slash/path
- HC_PRIVATE_TRIAL_PROJECT_REF and HC_PRIVATE_TRIAL_PUBLISHABLE_KEY from dedicated Hardwood project (publishable key is intentionally the only project key exposed)
- HC_PRIVATE_TRIAL_ALLOWED_ACCOUNT_IDS = JSON array of 1–16 verified invited UUIDs, server only
- HC_PRIVATE_TRIAL_DB_TRANSPORT=session-pooler for Render; HC_PRIVATE_TRIAL_DB_POOLER_HOST = exact shared Session pooler hostname shown in the dedicated project's dashboard (no scheme, port or URL)
- HC_PRIVATE_TRIAL_DB_USER = reviewed restricted LOGIN name suffixed with .<project-ref> for session-pooler (not a privileged owner or group role); direct transport uses plain role name
- HC_PRIVATE_TRIAL_DB_PASSWORD and HC_PRIVATE_TRIAL_DB_CA = password and trusted Postgres CA certificate held in server secret store

Do not enter credentials into the browser except your own existing account login. Do not paste service keys into the repo, logs or frontend. The host checks exact hostname/origin, CSP restricts browser connections to the approved Auth project, mutation Origin must match, request bodies are bounded, and forwarded identity headers/cookies cannot grant access. The transport peer comes from the actual socket, never arbitrary forwarded IP headers; behind a proxy this is intentionally conservative and may share quota across testers. Multi-instance hosting requires a reviewed upstream shared limiter.

## Hosted verification and teardown

Have two invited testers sign in independently on phone/laptop, discover the same campaign, claim different clubs, set Ready, verify shared day/results, sign out and reopen by signing in again. Try one non-invited existing verified account, wrong-project/expired/revoked/anonymous token, forged identity headers, direct timed-enable request and stale revision. Check logs/metrics do not expose token, password, invite, account or private tactics. Browser tests in this branch use synthetic accounts and do not establish hosted identity verification; no trial is ready for real users until these steps pass.

To stop the trial, remove HC_PRIVATE_TRIAL_ENABLED or suspend the private service, clear the tester allowlist and revoke/rotate the restricted login secret after explicit operator approval. Disable public signup if not already disabled. Removing an invited tester from the allowlist revokes access without destroying their campaign history. Review session revocation and data retention first; do not automatically delete real accounts, historical memberships or saves. Delete only explicitly identified disposable test accounts/data with separate approval and after resolving the auth-user foreign-key restrictions. Keep public multiplayer locked until the remaining release gates are reviewed.

### Private GM rotation slice (separate candidate)

The Club → Edit rotation view is owner-only. It uses the existing match simulator's rotation input; the server requires a complete current club roster, exactly five positive-minute starters, unique bench ranks, correct 200/240 regulation team minutes, and the modeled competition's matchday ceiling. A manager must cancel Ready before another edit. Plans persist in the shared world; old snapshots without a rotation retain the prior default simulation. No roster moves, injuries/condition progression, line-change timeline, trades, free agency, full GM contracts or scouting yet. The general world engine remains separate from the hosted trial: raw manager messaging/blocking requests are rejected and previous manager-contact fields omitted in trial projections. The trial does not enable the general chat engine, public mode, or real accounts.
