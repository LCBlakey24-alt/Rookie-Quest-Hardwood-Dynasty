# Club headline fonts

The Latin WOFF2 faces are self-hosted and used only for display headings. Body text, controls and statistics use the locally packaged Inter variable face. Both Latin subsets and the SIL Open Font Licence from `@fontsource-variable/inter@5.3.1` are in `public/interface-fonts/`. Each packaged font retains its supplied licence in `public/club-fonts/`.

| Font | Weight | Package | Licence |
| --- | ---: | --- | --- |
| Barlow Condensed | 800 | `@fontsource/barlow-condensed@5.3.1` | OFL-1.1 |
| Cinzel | 700 | `@fontsource/cinzel@5.3.1` | OFL-1.1 |
| Teko | 600 | `@fontsource/teko@5.3.1` | OFL-1.1 |
| Oswald | 700 | `@fontsource/oswald@5.3.1` | OFL-1.1 |
| Roboto Slab | 800 | `@fontsource/roboto-slab@5.3.1` | Apache-2.0 |
| Rajdhani | 700 | `@fontsource/rajdhani@5.3.1` | OFL-1.1 |
| Chakra Petch | 700 | `@fontsource/chakra-petch@5.3.1` | OFL-1.1 |
| Black Ops One | 400 | `@fontsource/black-ops-one@5.3.1` | OFL-1.1 |
| Saira Condensed | 700 | `@fontsource/saira-condensed@5.3.1` | OFL-1.1 |
| Righteous | 400 | `@fontsource/righteous@5.3.1` | OFL-1.1 |
| Anton | 400 | `@fontsource/anton@5.3.1` | OFL-1.1 |
| Archivo Black | 400 | `@fontsource/archivo-black@5.3.1` | OFL-1.1 |

## Application

Each original BSBL club has an assigned display face. North American professional teams also have assigned faces. Other playable league slots select a packaged face from their persistent club ID, so changes to the club name, season and roster preserve its typography. A custom club can override its slot’s face and each kit can override the club wordmark font.

The club offer, dashboard, kit previews and current-career menu all use the same identity. An unconfigured dashboard gets a dark tint from the club colours. Explicit base choices are retained in the save. The interface adjusts bright backgrounds and low-contrast accents while keeping roster, scouting and financial panels neutral.

Sources: [Fontsource repository](https://github.com/fontsource/fontsource) and [Google Fonts self-hosting guidance](https://github.com/google/fonts#self-hosting). Check each included licence individually.
