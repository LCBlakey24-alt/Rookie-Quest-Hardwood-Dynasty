# Where the art and sound came from

Checked 23 December 2026 against the files, their embedded data, the commit history and this repository's documents.
"Shown" means there is evidence in the repository. "Unknown" means there is none: only the owner can say, and each
unknown needs an answer before the Steam content survey is submitted.

| What | Files | Origin | Evidence |
|---|---|---|---|
| Ten British club badges | `public/team-logos/` | **Shown: made with OpenAI's image model** | All 18 files carry a signed content credential naming `gpt-image` and "trained algorithmic media". The game has not shown them since 6 December, when vector crests replaced them, and the desktop program leaves them out. |
| British and North American arena pictures | `public/art/bsbl-arena.webp`, `nabl-arena.webp` | **Shown: made with an AI image generator** | [VISUAL_DESIGN_SYSTEM.md](VISUAL_DESIGN_SYSTEM.md) says so. The tool is not named. |
| Cloth texture behind every uniform | `public/assets/kit-materials/`, and the kits in `public/assets/kits/` that are printed on it | **Shown: based on an AI-generated blank garment** | [uniforms/README.md](uniforms/README.md) says so. The patterns, colours and lettering are drawn by `scripts/`. |
| Title arena, five arena grades, offices, locker rooms, training halls, facility pictures | `public/art/title-arena.webp`, `art/venues/`, `art/office/`, `art/arena-interior/` | Unknown | No note and no embedded data. |
| Player headshots: 22 named, 24 reserve, 6 rookie, 44 world | `public/art/portraits/` | Unknown | Documents call them "original photographic-style headshots" and "photographs". Faces for other players are blended from them by the game. |
| Staff headshots and outfits | `public/art/staff-portraits/`, `staff-outfits/` | Unknown | No note. |
| Painted crests for the other 374 clubs and colleges | `public/world-crests/` | Unknown | The commit message says "illustrate". No embedded data. |
| League, conference and sponsor marks, and the twelve British crests | `public/league-marks/`, `sponsors/`, `team-crests/`, `club-news/` | Unknown who or what drew them | Plain vector drawings (SVG) with no author noted. |
| Game logo and store library art | `public/branding/`, `packaging/brand/` | Unknown who drew it | Supplied by the owner; see [BRAND.md](BRAND.md). |
| Fonts | `public/club-fonts/`, `interface-fonts/`, `world-type/` | Shown: open licences | Licences ship beside the fonts and in **Settings → Open-source licences**. |
| Uniform drawings, courts, shot charts, generated crests | code in `src/` | Shown: drawn by this game's own code | No image files. |
| The players, referees, benches and crowd on the 3D court | `public/models/` | Shown: built by `scripts/build_athlete.py` from the MakeHuman project's bodies (the players use its muscled one, `male_muscle_13290`), faces, skins, eyes and shoe shapes | Released under CC0 1.0 (public domain), so it may be sold and needs no credit: [licence](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md), [project FAQ](https://static.makehumancommunity.org/makehuman/faq/are_makehuman_files_free.html). Read 23 December 2026. The credits page thanks the project anyway. The library's shoe photograph shows a real maker's badge, so it is not used: the trainer design, hair and beards are this game's own. So is the kit, which the same script cuts from flat panels and hangs on each body in a cloth simulation. The referees wear the shape of the library's `male_casualsuit04`, which its own file releases as CC0. Their three shirts are painted by the same script and copy no league's badge or maker. |
| Every sound and all music | `public/audio/` | Shown: computed by `scripts/make_audio.py` | No samples, recordings, voices or outside service. The script is written with AI help and makes the same sounds every time. |

## Questions for the owner

1. **Player and staff headshots: AI-made, or photographs of real people?** This matters most. If any face is a real
   person's, the game needs that person's written release before it is sold.
2. Which tool made the arena and office pictures and the painted crests, and did your plan at the time allow
   commercial use? Keep a copy of those terms.
3. Who drew the game logo, and do you own it outright?

## Draft answer for Steam's AI question

Steam asks this in the [content survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey) and prints the
answer on the store page. The draft assumes the answer to every unknown above is "AI-made". Correct it if that is wrong.

> **Pre-generated.** Arena and office pictures, player and staff portraits, club, league and sponsor badges, and the
> fabric texture on uniforms were made with AI image tools during development, then chosen, edited and assembled by the
> developer. AI tools also helped to write some of the in-game text and the code, including the code that produces the
> game's sound effects and music.
>
> **Live-generated.** None. The game does not use AI while you play, and it does not connect to any AI service. Names,
> faces, results and reports are put together by the game's own rules from material supplied with it.
