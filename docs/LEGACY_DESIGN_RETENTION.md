# Legacy design draft retention audit

Verified against main `e0f403f2311c810dd22661a4e379c4be3e68d259`, tree `6bd771cb4bc3e74d834af5708326e7f9c5e61c2f`. Source drafts: [#168](https://github.com/LCBlakey24-alt/Rookie-Quest-Hardwood-Dynasty/pull/168) at `700f709ca1e5fca3b6a9fc112050680289e4cc5e` (64 paths); [#173](https://github.com/LCBlakey24-alt/Rookie-Quest-Hardwood-Dynasty/pull/173) at `e59247e008706a2866bb0b511d251a05ea193d74` (8 paths).

This is a file/content audit and test restoration, not a new logo, kit redesign, legal clearance, or release. Current artwork remains authoritative; never merge the old branch's wholesale asset or App/CSS snapshots over modern main.

## #168: retained crest artwork; updated colors

All 12 old crest files are present in the same source path. Although blob hashes differ, exact byte comparisons establish the same byte count, every path geometry/transform, and all values except one path's fill per crest. Each file differs by only 2–6 characters, all within the fill value listed. Preserve current recolored SVGs.

| SVG | Legacy blob prefix | Main blob prefix | Only change |
|---|---|---|---|
| birmingham-blaze.svg | 564f8e957d | eb4cdaff75 | #F9F4E9 → #FFDA8A |
| bristol-breakers.svg | b7dd8a1a2b | 3cc47a0353 | #EFEFE1 → #FFE3B4 |
| leeds-lightning.svg | 48464a408e | 2db15e5580 | #1F3446 → #27669F |
| glasgow-giants.svg | c7496ba921 | fd73a079d2 | #E9EACE → #E3F8C7 |
| brighton-waves.svg | bef019d5fe | c7680ae86d | #0A3149 → #122C41 |
| cardiff-dragons.svg | fd8a651759 | 521cbb08bf | #E1D4B9 → #FFD7AA |
| leicester-foxes.svg | 5afbebb118 | 727781737f | #262B42 → #182B59 |
| newcastle-knights.svg | 8c14f39571 | 88e2831968 | #A0B1C1 → #89A5EA |
| manchester-titans.svg | 9eb70360e5 | 2ffd9101b1 | #EDEFEF → #E2F0FF |
| nottingham-outlaws.svg | 7eb8ab3c50 | 9a76c8767c | #162828 → #172C28 |
| london-lionsgate.svg | f3c809b983 | a1f1fa1742 | #FCFAE9 → #FFEDB4 |
| sheffield-steel.svg | 274a2acf50 | f2195150c1 | #79787B → #43556E |

## #168: current local typography, licenses and theme

The old `src/data/clubBrands.ts`, `src/styles/club-fonts.css` and `public/fonts/clubs/*` paths are gone; their responsibilities moved to `src/game/clubTheme.ts`, `src/data/worldIdentity.ts`, `src/styles/club-theme.css`, `src/styles/world-fonts.css` and locally bundled `public/club-fonts/*` / `public/world-type/*`. The 12 current BSBL clubs each have a distinct font family. The twelve current CSS-referenced WOFF2 files and corresponding `.LICENSE.txt` were verified as present, and every current font appears in `public/legal/open-source-licences.txt`, accessible via `GameSettingsControls.tsx`.

| Current face | Font blob prefix | License blob prefix | Notice |
|---|---|---|---|
| barlow-condensed | 33c8a26ee2 | d2f2fc5561 | yes |
| cinzel | a13fb080fe | 5649a819c6 | yes |
| teko | b5cf0ecb58 | e1594fff69 | yes |
| oswald | e1290c1e8c | 76a02175db | yes |
| roboto-slab | 2ca049a627 | 6589649013 | yes |
| rajdhani | 057c632a6a | 5ea4714c5e | yes |
| chakra-petch | de88f23d8b | 6b156fb0f3 | yes |
| black-ops-one | 3198fcf2a6 | 5373c20438 | yes |
| saira-condensed | 3b036b7098 | e47289e0b4 | yes |
| righteous | a92082f829 | de77114f2c | yes |
| anton | 69d48b9af8 | 9675f14ee0 | yes |
| archivo-black | a88b0b5352 | 18a6790c45 | yes |

Barlow Condensed, Cinzel, Teko, Oswald, Roboto Slab, Rajdhani, Chakra Petch and Black Ops One are shared **families** (old exact font weights/bytes not asserted; do not copy duplicates). Four legacy BSBL faces were deliberately superseded: current Saira Condensed, Righteous, Anton and Archivo Black replace the former set of Bebas Neue, Bitter, Russo One and Sora. Sora and Russo are still listed in the separately licensed world-font inventory. Bebas Neue/Bitter are absent from the current notice; do not add unused font binaries merely to merge the old branch.

Original OFL / any applicable licence text and copyright notices must accompany any future font redistribution. Current font notices are bundled; this is not a blanket legal opinion or a clearance check on every creative asset. No third-party real-team branding or unofficial source is added here.

## #168: source map of superseded UI and tests

| Old changed paths (logical groups) | Current source / verification |
|---|---|
| `src/App.tsx`, `src/main.tsx`, `src/styles/club-theme.css`, `src/styles/global.css`, `src/styles/broadcast.css`, `src/styles/match-day.css` | Same paths evolved; modern `clubThemeProperties`, `.club-branded`, actual palette isolation, selected save colors, semantic status colors, match controls and reduced-motion behavior. Old prototype-wide resets should not be reinstated. |
| `src/components/TeamSelectScreen.tsx`, `src/components/ClubOfferScreen.tsx` | Current league/club selection and manager-first offer with branded identity, full team details and page tabs. `test/browser/club_setup_navigation.py`, `career_navigation_followup.py`, `club_offer_single_screen.py`, `manager_first_career.py`. |
| `src/components/RosterScreen.tsx`, `src/components/PlayerProfileScreen.tsx`, `src/sidebarToggle.ts` | Real controller, grouped sidebar and paginated roster; `test/browser/roster_single_screen.py` validates every active player, profile return/focus, page fit and sidebar groups, rather than reviving old scroll-to-row implementation. |
| `src/components/LandingScreen.tsx`, `src/components/DynastyBrand.tsx`, `index.html`, `public/branding/hardwood-dynasty/crown-ball.svg` | Old crown-ball alternate and DynastyBrand absent, replaced by newer approved Hardwood/rookie publisher icon and title layout; current `index.html` references `hardwood-dynasty-icon.svg` and `rookie-quest-games-symbol.svg`. Do not restore the obsolete identity. Current startup/title practice, mode locks and accessibility browser checks. |
| `.github/workflows/build.yml`, `package.json`, `package-lock.json`, `test/club-brands.test.mjs`, `test/ui-smoke.mjs` | Old tests absent by name, superseded by real workflow, modern test suite and `test/club-visuals.test.mjs` (12 club patterns/contrast, extreme saved palettes, overseas font/theme, custom and alternate retained on reload). Modern coverage is broader. |
| `README.md`, `public/team-crests/README.md` | Current documentation identifies BSBL unique vector crests, shared crest resolver, overseas WebP assets and current font locations. |
| `docs/BROADCAST_DESIGN_REVIEW.md`, `docs/CLUB_IDENTITIES.md`, `docs/images/club-identities.webp` | Exact historic design review/contact sheet absent on main. Preserved by permanent source commit above only, not a missing runtime asset. The old contact sheet would misrepresent recolored crests/changed typography if served as current. |

Old #168 explicitly sought independently scrollable content because controls were inaccessible at the time. The newer requirements are bounded TV/console/landscape layouts with tabs/paging and accessible narrow/mobile fallback, so restoring that exact old scrolling CSS would regress current releases.

## #173: Bristol kit pilot

All five original files in `public/club-fonts/bristol-kit/` match the draft **byte for byte**: Fulbo-Argenta.otf, Fulbo-LICENSE.pdf, Serati-Italic.ttf, Serati-LICENSE.txt, README.txt. Both original kit faces are declared in current `src/styles/club-visuals.css` and referenced in in-game notices.

Old `ClubKits.tsx` SVG jersey/shorts, angled side/hem motif, matte cut, thinner piping and separate overlays are superseded by:
- `src/game/uniformFabric.ts` tailored side print, separate hem sash, piping and cloth material; `src/data/uniformStock.json` explicitly marks Bristol home/away tailored and third not tailored. Current `UniformImage.tsx`/`uniformArt.ts` use generated stock signature or custom fabric rendering; no old SVG is needed.
- `src/components/ClubKits.tsx` current three-panel preview selects a genuine player surname on back, uses arc path, Serati and Fulbo, provides woven leg patch, sponsor/crest overlays, inspect dialog, and actual editable squad numbers instead of hard-coded 24 where assigned. Current palette controls number/outline rather than overriding them to an old fixed cream. Custom colors and other clubs are preserved by the newer render path.
- `test/uniform-production.test.mjs` tests stock cloth independence from overlays and custom recoloring/save persistence. `test/browser/club_offer_single_screen.py` tests front/back navigation, page reachability and save/reload at 720p/1080p with actual pad.
- Old `test/browser/bristol_kit_preview.py` was missing by name; this draft restores its meaningful dedicated regression using the **current** actual manager-first club offer, local font loading/stock bitmaps, two tailored plus a third kit, actual roster surname selection, geometry and explicitly synthetic 20-character/00–99 samples (not real roster or save changes). Modern CI runs it at desktop/TV and true-touch landscape/portrait sizes.

Recommendation: once the restored coverage is tested and retained, archive/close the two old design drafts as superseded rather than merging their obsolete branch snapshots. Their original source commits remain historical evidence. No PR closure or main/deployment action is performed by this audit.
