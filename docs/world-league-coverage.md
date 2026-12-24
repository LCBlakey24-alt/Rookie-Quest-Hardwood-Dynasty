# International league coverage

From **New GM Career**, pick a competition by region. Club brands, players and histories are fictional. Each playable compact ruleset defines its regular-season schedule, qualifying places and title bracket; sources and the reference season are in [nationalFormats.ts](../src/data/nationalFormats.ts).

## Playable in the draft

| Inspiration / market | Game league | Clubs | Regular-season games per club | Title path |
|---|---|---:|---:|---|
| Britain | BSBL | 12 | 22 | Top eight, single-game rounds (existing fictional rules) |
| NBA, United States & Canada | NABL | 30 | 82 | Two conferences, Play-In and best-of-seven playoffs |
| Spain & Andorra | IBL | 18 | 34 | Top eight; best of 3/5/5 |
| European top continental competition | ECL | 20 | 38 | Play-In, best-of-five quarterfinals, neutral Final Four |
| France's top division, with Monaco | FPL | 16 | 30 | 7–10 Play-In; best of 3/5/5 |
| Germany | GBL | 18 | 34 | 7–10 Play-In; best of 5/5/5 |
| Italy | IPL | 16 | 30 | Top eight; best of 5/5/5 |
| Türkiye | TSL | 16 | 30 | Top eight; best of 3/5/5 |
| Lithuania | LPL | 10 | 36 | Four round robins; best of 3/5/5 |
| Greece | HBL | 14 | 26 | Top eight; best of 3/3/5 (Greece ended its Play-In; careers under way keep it until their next season) |
| Brazil | BPL | 18 | 34 | Top sixteen; best-of-five series, hosted 1–2–2 |
| Argentina | APL | 18 | 34 | Top four bypass the first round; best of 5/5/5/7 |
| Australia & New Zealand | OPS | 10 | 33 | Top two bypass a 3–6 Play-In; best-of-three semis and best-of-five finals |
| South Korea | KPL | 10 | 54 | Top two bypass the first round; best of 5/5/7 |
| China | CPL | 20 | 46 | Four scheduling pools; top four bypass the first round; best of 3/5/5/7 |
| Japan | JPL | 26 | 60 | Top three per division plus two wildcards; best of 3/3/5 |

Schedules are generated, not copied calendar dates. Oceania's extra rivalry games are balanced procedurally; Rivals who meet four times host twice each. China's initial pools are fictional, then based on prior standings. Japan's season includes East/West divisions; the higher seed hosts every quarterfinal and semifinal game, with a 2–2–1 final. A season under way keeps the fixtures it began with; corrected schedules and formats start with the next one (`src/data/leagueEdition.ts`). Where some rivals meet more often than others, level clubs are compared per game. Early browsing tables can be provisional; results, including repeated meetings, retain competition-qualified IDs.

## Not yet implemented

- Independent Canadian league (CEBL): two conferences and a fourth-quarter target-score ending. Canada is already represented in the NABL, which does not substitute for the CEBL.
- Philippines (PBA): separate conference tournaments and asymmetric quarterfinals; Adriatic/Serbian system: group phases, placement matches and continental overlap.
- Other country priorities: Israel, Taiwan, Puerto Rico, Mexico, Poland, France/Germany/Spain lower divisions, and the domestic leagues behind the ECL clubs, including the Balkans. More regional competitions such as BCL Europe and BCL Americas belong in the connected career rather than being skins of the ECL.
- Across all leagues: promotion/relegation, placement/play-out games, cups, qualifying berths between leagues, league-specific contracts/caps/registration, foreign-player limits and travel calendars. Current finances, free agency and training are shared prototype systems. Women's leagues should be planned as distinct competition structures rather than assuming the men's formats.

References for subsequent systems: [CEBL rules and playoff FAQ](https://www.cebl.ca/faq), [Adriatic league competition system](https://www.aba-liga.com/competition-system/), [FIBA Champions League competition system](https://www.championsleague.basketball/en/competition-system).
