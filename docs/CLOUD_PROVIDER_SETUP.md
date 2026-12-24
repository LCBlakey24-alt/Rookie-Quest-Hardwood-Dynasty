# Hardwood private account provider beta (not enabled)

This candidate adds web-browser SDK flows only. The existing account beta and separate provider flags remain false/unset in public builds. There are no new credentials, users, emails, backend setting changes or native callbacks.

Configuration prerequisites (do not enable until authorised):
1. Confirm dedicated Hardwood Supabase project and ownership/privacy policies; never use a service role or secret in VITE variables. Keep existing three cloud beta settings. Site URL should be the exact verified HTTPS Hardwood root origin, with the corresponding root plus /?account=signin and /?account=recovery explicitly allowlisted. Don't use broad production wildcard URLs. The client uses the current origin and a fixed root, never a user-supplied next URL. Existing PKCE client auto-detects returned authorization code; no implicit ID-token URL building. The pinned SDK's optional experimental flow-id redirect augmentation remains disabled.
2. Configure custom SMTP or approved Send Email hook first. Supabase's default mail sender only allows organisation-team addresses and currently limits to two messages per hour; upgrading alone does not change this. Custom SMTP and Send Email hook are available on the Free Plan, subject to provider limits. Use a verified sender/domain and SPF/DKIM/DMARC, sensible auth rate limits, and test confirmation/recovery expiry, same-browser PKCE and spam handling. Keep confirmation enabled. Only after real private test set VITE_HARDWOOD_CLOUD_RECOVERY=true in the authorised beta build.
3. For Google, create a Web application OAuth client in Google Auth Platform after authorising account creation. Set exact web origin; use the dedicated Supabase project's documented /auth/v1/callback as Google's authorized redirect URI. Configure consent branding, privacy policy/terms, audience/test users and only needed scopes; keep client secret in Supabase provider configuration, NEVER frontend or shared files. Enable provider only after approval and test, then set VITE_HARDWOOD_CLOUD_GOOGLE=true. Google button is absent unless both cloud beta and Google flag are enabled. Do not assume provisioned credentials or public consent approval.
4. Browser password recovery goes back to this exact game's root, auto-opens Load Game, and requires the real SDK PASSWORD_RECOVERY event for a verified account. A typed URL without that event cannot show or submit new password form. The user must open the email in the original browser with PKCE verifier; otherwise request a new link. Recovery does not automatically upload/restore or clear local careers. Successful password update ends the local auth session and requires sign-in again. No manual tokens handling. Google redirect similarly returns to Load Game; SDK exchanges code instead of trusting query parameters.
5. Before general release verify real consent, password reset/expired and reused links, different users preserving isolated checkpoint access/database RLS, deletion/export support, account privacy/rate limits, per-device offline saves, recovery revocation strategy and account-linking conflict cases. Session tokens in browser are not a multiplayer permissions or server authority substitute.
6. Native desktop/Apple/console providers remain separate future work. Apple's web/native configuration and platform-specific terms need review; console identities must be integrated only with approved platform SDKs and verified server identity/ownership. No fake OAuth buttons, no forced sign-in for offline play.

Official docs (checked 24 December 2026):
- https://supabase.com/changelog.md
- https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/sessions/pkce-flow

The browser test uses the pinned real SDK against intercepted mock HTTP endpoints only. It is not proof of email delivery or Google credentials.
