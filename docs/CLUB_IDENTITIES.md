# Club identities

![The twelve BSBL clubs with their crests, home colors and display fonts](images/club-identities.webp)

Every stock BSBL club has an original crest, a unique local display font and its own palette. The selected club's saved colors drive the GM workspace, sidebar, surfaces, action buttons and selected states. Titles, navigation, buttons and section labels use its display font; reports and statistical data retain the readable body font. The publisher's Hardwood Dynasty lockup remains its own brand.

| Club | Primary / secondary | Display font | Direction |
| --- | --- | --- | --- |
| Bristol Breakers | Orange / midnight | Barlow Condensed | Dockside speed |
| London Lionsgate | Gold / purple | Cinzel | Royal heritage |
| Manchester Titans | Ice blue / slate | Russo One | Industrial power |
| Birmingham Blaze | Red / orange | Teko | Full-throttle fire |
| Sheffield Steel | Silver / charcoal | Oswald | Forged in steel |
| Newcastle Knights | Navy / silver | Roboto Slab | Northern tradition |
| Leeds Lightning | Electric blue / midnight | Rajdhani | Electric pace |
| Nottingham Outlaws | Forest / gold | Bitter | Forest rebellion |
| Leicester Foxes | Royal blue / amber | Chakra Petch | Precision and craft |
| Brighton Waves | Teal / coral | Sora | Coastal modernism |
| Cardiff Dragons | Crimson / charcoal | Bebas Neue | Welsh fire |
| Glasgow Giants | Emerald / midnight | Black Ops One | Monumental strength |

`src/data/clubBrands.ts` centralizes typography and derives darker UI surfaces from the actual saved palette. Custom clubs keep their chosen colors and uploaded crest, with the base club's typography. Unknown IDs receive a safe font fallback. No save migration is needed: identity resolves from the saved team ID and palette.

Fonts ship in `public/fonts/clubs`, with each upstream license, and require no third-party font service at runtime. Original crest assets remain in `public/team-crests`. CSS custom properties are scoped to club surfaces so browsing an offer does not change the active career, and returning to the main menu restores the game branding automatically.

Action text chooses black or white based on contrast. Accent text is lightened until it meets 4.5:1 against derived panel, raised and selected surfaces. Injury/warning and positive-status colors retain semantic meanings.

Validation includes 102 unit/game tests, all 12 shipped fonts/crests and palette uniqueness, dark/light custom colors, browser checks of every stock club's selection card, accepted job, font load, actual match button color, saved identity after reload, and main-menu theme isolation. The existing 45 management-screen viewport checks and match/profile/save flows remain in place.
