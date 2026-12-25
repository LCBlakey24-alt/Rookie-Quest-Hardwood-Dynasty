# One Hardwood Dynasty game, three release tracks

**Windows / Steam:** Main paid release. Keep the simulation shared. Package an offline Windows x64 build, then prove a clean install, actual Windows file dialogs, two independent saves, recovery after a full quit, upgrade survival and keyboard/mouse. Verify controller support separately. The Electron experiment is not certified or a Steam upload. [Valve onboarding](https://partner.steamgames.com/doc/gettingstarted/onboarding) and [Steam Playtest](https://partner.steamgames.com/doc/features/playtest).

**Mobile:** First make the existing public browser playtest work on touch without a download. Browser saves stay on that address and device. Test the actual Samsung/Android and iPhone/Safari paths (browser and embedded launch), vertical scroll, tap sizes, menus, lineups/tactics, live controls, and first game plus reopen. Native Android/iOS distribution is a later track, not a promise of availability or cloud save migration. Version the save format before attempting cross-platform transfers.

**Console:** Prove controller-only navigation on the TV layout first: club choice, D-pad focus, lineups, live pause/changes, confirm/cancel, save/reload, controller reconnect and suspend/resume. Assess Xbox Series X|S first, then PS5. A browser or Electron bundle is not a console build. Decide supported runtime/porting approach after platform onboarding and before investing in parallel UIs. Keep seeded game tests and data model portable. [ID@Xbox onboarding](https://learn.microsoft.com/en-us/gaming/game-publishing/onboarding/overview) · [PlayStation developer onboarding](https://sonyinteractive.com/en/news/blog/showing-your-game-to-playstation/).

No store pages, account applications, payments, product ratings or release dates are implied by this roadmap. Keep official branding rights and third-party asset notices separate from platform approval.

**Xbox preparation:** see [Xbox readiness gates, controller safety and cross-game reuse](XBOX_READINESS.md). This is web/desktop groundwork; native runtime and actual hardware validation remain separate.
