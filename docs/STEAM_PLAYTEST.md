# Hardwood Champions: from browser playtest to Steam

## Browser pilot

Invite a small group to a named build that loads without a hosting account. Keep this separate from the paid release. Start with the existing GM loop: pick a fictional club, set a lineup, play or simulate a game, review the result, save, quit and reopen. Ask what blocked them and what made them want to play another game. Record build reference, steps, expected and actual result; do not require a tester's name, contact details, a full save or a screenshot. Restrict the store CTA to a verified anonymous build, and only show a public submission destination once the studio has chosen and checked one. Browser saves belong to that site address and are not Steam Cloud saves. Check that exports can be imported in the new build before promising portability. Retain a private preview for riskier updates.

## First Windows candidate

Current state: the Electron desktop shell, file saves, display mode and the controller prompt bar are implemented and checked on Linux. On every pull request CI also builds the Windows folder on a GitHub-hosted Windows Server machine, runs the desktop end-to-end and packaged smoke tests against `Hardwood Champions.exe`, and keeps it as an unsigned download. Nobody has yet played it on a home Windows PC. See [DESKTOP_BUILD.md](DESKTOP_BUILD.md) for what is verified and what is not.

- Select and pin a desktop wrapper and produce an installable Windows x64 build from the exact tested revision. Run without Internet access, with the game and assets bundled locally. No remote dependency for starting, loading, or simulation. Validate on a clean Windows user account.
- Test keyboard/mouse, display resolution/fullscreen, paths with non-ASCII characters, no-write/disk-full, exit during save, upgrade, rollback, and import/export. Use a durable app save location, not the tester's disposable browser profile. Test controller navigation in desktop and TV layouts as a primary route through the GM career. Record physical gamepad, Steam Input and Steam Deck results separately from emulated browser checks.
- Clear shipped names, logos, kits, fonts, third-party art, player likenesses and datasets for the intended markets. Keep identity and rules separate; record asset origins/licences. Confirm rights before any store artwork or promotion.
- Prepare honest store copy, screenshots of the actual build, system requirements, capsule art and dates only after a release candidate, no unsupported platform features. Review save compatibility on an installed build, then test the actual Steam depot and clean install.

## Steamworks

Use Valve's [onboarding](https://partner.steamgames.com/doc/gettingstarted/onboarding) and [Steam Direct fee](https://partner.steamgames.com/doc/gettingstarted/appfee) instructions; account agreements, tax/bank identity and fees are owner steps. Confirm current timing with the account's actual release checklist. [Steam Playtest](https://partner.steamgames.com/doc/features/playtest) can be a separate free app on the paid game's store page and is not the paid release. Publish a Coming Soon page and collect wishlists only after checking the store assets. No store listing, fee, price, date, or publishing commitment has been made.
