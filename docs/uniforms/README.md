# Hardwood Dynasty uniform production

The starting career directory contains **290 playable professional clubs in 17 competitions**, representing **29 recorded club countries or home nations**. Each club has one home, one away and one third uniform, for **870 jersey-and-shorts sets**. Each set has a front, back and separate thumbnail of each view. All **3,480 transparent WebP files** are present and validated.

[Team-by-team inventory](inventory.csv) · [Asset manifest](../../public/assets/kits/manifest.json) · [Competition contact sheets](contact-sheets/) · [In-game front and back examples](studio-review.webp)

## Source audit, 11 December 2026

The census uses the teams offered by the career competition directory in `src/data/competitions.ts`, keyed by permanent team ID. The country column comes from each club's nation field. England, Scotland and Wales are recorded individually. Colleges, academies, draft pools and hypothetical user-created clubs are outside this professional-club count.

| Source inspected | Finding |
| --- | --- |
| `origin/main` at `c489eea` | Domestic team file with 12 British professional clubs. The full international career directory is on development branches. |
| `origin/world-league-expansion` at `62941d5` | International competition data, including 12 national league additions. Across the working game's international branches there are 278 professional clubs beyond the original British 12. |
| `origin/gm-release-candidate` at `3411474` | Its every-club release audit independently lists 290. The playable club lists match the world-identity branch. |
| `origin/design/world-identities` at `304aa10` | Integration base. Includes the expanded club catalogue, club art, solo careers, portrait bank and arena progression. |
| `origin/design/bristol-breakwater-uniform-pilot` at `e59247e` | Separate Bristol home/away tailoring and approved kit typography. Reused the side panels, hem sash, curved surname and licensed Serati/Fulbo fonts. |
| Local checkouts and available source/art packages | No additional playable club IDs found. The local uniform screenshot and repository player-and-kit illustration are references. No separate approved photographic Orlando or Sheffield garment masters were located. |

Before production, all 290 clubs had game-drawn SVG previews and an editable strip model. None had a complete set of individual production WebP assets. The original British home pattern identities, club colours, crest sources and stock wordmarks are retained. Sheffield keeps its twin rails. Orlando uses its blue, navy and ice palette with a rising diagonal home design. Explicit legacy strip patterns take precedence over new defaults.

## Production inventory

Each count under Home, Away or Third includes a matching pair of shorts. Open a league code to inspect its contact sheet.

| League | Club countries and home nations | Home | Away | Third |
| --- | --- | ---: | ---: | ---: |
| [BSBL](contact-sheets/BSBL.webp) · British Super Basketball League | England 10, Scotland 1, Wales 1 | 12 | 12 | 12 |
| [NABL](contact-sheets/NABL.webp) · North American Basketball League | United States 29, Canada 1 | 30 | 30 | 30 |
| [IBL](contact-sheets/IBL.webp) · Iberian Basketball League | Spain 17, Andorra 1 | 18 | 18 | 18 |
| [IB2](contact-sheets/IB2.webp) · Iberian Basketball League · Division 2 | Spain 18 | 18 | 18 | 18 |
| [ECL](contact-sheets/ECL.webp) · European Continental League | France 2, Germany 2, Greece 2, Italy 2, Türkiye 2, Belgium 1, Croatia 1, Czechia 1, Latvia 1, Lithuania 1, Monaco 1, Portugal 1, Romania 1, Serbia 1, Slovenia 1 | 20 | 20 | 20 |
| [FPL](contact-sheets/FPL.webp) · French Premier League | France 15, Monaco 1 | 16 | 16 | 16 |
| [GBL](contact-sheets/GBL.webp) · German Basketball League | Germany 18 | 18 | 18 | 18 |
| [IPL](contact-sheets/IPL.webp) · Italian Premier League | Italy 16 | 16 | 16 | 16 |
| [TSL](contact-sheets/TSL.webp) · Türkiye Super League | Türkiye 16 | 16 | 16 | 16 |
| [LPL](contact-sheets/LPL.webp) · Lithuanian Premier League | Lithuania 10 | 10 | 10 | 10 |
| [HBL](contact-sheets/HBL.webp) · Hellenic Basketball League | Greece 14 | 14 | 14 | 14 |
| [BPL](contact-sheets/BPL.webp) · Brazilian Premier League | Brazil 18 | 18 | 18 | 18 |
| [APL](contact-sheets/APL.webp) · Argentine Premier League | Argentina 18 | 18 | 18 | 18 |
| [OPS](contact-sheets/OPS.webp) · Oceania Premier Series | Australia 9, New Zealand 1 | 10 | 10 | 10 |
| [KPL](contact-sheets/KPL.webp) · Korean Premier League | South Korea 10 | 10 | 10 | 10 |
| [CPL](contact-sheets/CPL.webp) · Chinese Premier League | China 20 | 20 | 20 | 20 |
| [JPL](contact-sheets/JPL.webp) · Japan Premier League | Japan 26 | 26 | 26 | 26 |
| **Total** | **290 unique IDs** | **290** | **290** | **290** |

## Rendering and customisation

Two local 280 × 640 material maps encode studio lighting, mesh, folds, the shell, rib binding and facing from an original AI-generated blank garment reference. These front and back maps are the production masters. The renderer prints 16 design families, including woven diamonds, tide lines, stepped hems, tailored solids and dip-dye gradients. A stable club seed controls panel width, spacing, orientation and binding positions. The shorts use the same inks and panel measurements as the jersey, adjusted to the leg shape.

The build writes `public/assets/kits/{permanent-id}/{home,away,third}.webp` with `-back`, `-thumb` and `-back-thumb` variants. Full previews are 280 × 640. Thumbnails are 70 × 160. The manifest records the owning club, colour recipe, family, seed, file path and SHA-256 digest for each view. The 3,480 WebPs occupy 63.8 MB in total. The game loads each required view individually.

Stock clubs use the exported WebPs. New club IDs and GM changes use the same TypeScript renderer with the local material maps in Canvas. Colour, trim and patterns affect the cloth. Crest, manufacturer, commercial partner, wordmark, surname and numbers are independent game layers. A GM can change the partner, hide the marks, assign a player number and restore the stock uniform. Solo career players retain their chosen number. Stock designs remain available independently of the career save.

Regional placements are game rules in `src/game/kitPlacement.ts`. The North American and Oceania competitions use a badge, several competitions use a shorts panel, and the remainder use a front panel. College shirts carry none. The structured table can be revised by competition. Sponsor artwork is drawn at display time, in the kit studio and on the players in the 3D match, by the rules of the competition being played.

The same file says where a partner may go on the court. The North American league and college basketball keep partners on the apron. Every other competition also allows them on the wood. `partnersAt` in `src/data/sponsors.ts` picks four for a ground: the club's official partner, its kit partner, its league's partner, then others. In the 3D match they are also on the courtside boards, the scorer's table, the padding under the baskets, the walls of small halls and the hanging scoreboard of big ones. The arena's own name is painted on the floor. A neutral court shows the competition's partners and no arena name. All of them are fictional. These local partners pay nothing. A company that signs a [sponsor deal](../COMMERCIAL_OPERATIONS.md#playable-sponsor-deals) takes the place it asked for instead.

Club selection, job offers, the GM editor, club profiles, roster and media portraits, the solo locker and match reports use the club ID and selected strip. Match preparation suggests a contrasting combination. An explicit GM choice follows that fixture through coaching and into its result. Earlier saves continue to load with their previous strip fields.

## Reproduce and verify

Run from the repository root with the project Node dependencies installed, Python 3 and Pillow with WebP support. The reference output used Node 24.22.3, Pillow 13.0.0 and libwebp 1.6.0. The shipped fonts typeset the contact sheets.

```sh
npm run kits:generate
npm run kits:check
npm run test
```

To reproduce in a separate directory, run `npm run kits:generate -- /path/to/output`. Generation stages the collection, validates it, then publishes the finished assets and indices. The encoder and the game run without an image service. A second export ran with IPv4 and IPv6 sockets denied to the generator and its child processes. All WebPs, sheets, indices, the inventory and manifest matched byte-for-byte.

The validator checks each file's ownership, digest, dimensions, transparency, garment silhouette and clear margins against the material master. It rejects missing or surplus assets, reused file contents, an incorrect club palette, missing slots or insufficient contrast. Regression tests change the branding independently of the fabric and exercise saved edits and fixture selection. Both the contact sheets and enlarged in-game Bristol, Sheffield and Orlando fronts and backs were inspected.

## Results and art sign-off

- All 290 clubs pass. The minimum flat home–away colour ratio is 3.45:1. Measurements on the finished thumbnail torso give a minimum of **3.338:1 on the front** and **3.365:1 on the back**. Fifty road palettes were adjusted using measurements from the rendered cloth.
- The TypeScript and Vite production build, lint and 402 Node tests passed. Chromium checks cover kit editing and save/reload, regional club offers, controller focus and narrow layout, fixture preparation, a solo season and a played match retaining its kit selection. Vite reports a bundle-size advisory for the main application chunk.
- No club has missing artwork. Trier Brückenbauer, Olavarría Canteranos and Belo Horizonte Foguetes have the lowest measured pairs and warrant a final distant-view art check on a television. The contact sheets show the full collection for art-direction approval.
- The visuals are rendered from shared photographic-style fabric masters. Orlando and Sheffield need visual-reference sign-off if separate approved artwork becomes available. The sponsorship placements are fictional competition defaults and need commercial approval if real licensing rules are introduced. Native console and Steam certification are outside this browser and asset verification.
