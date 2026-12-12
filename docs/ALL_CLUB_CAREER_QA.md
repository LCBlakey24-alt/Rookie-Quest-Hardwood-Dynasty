# Every-club GM career release check

Baseline: GM candidate `d7b0c96eeeade4be9fb515a5d464c4a84a59bf92`, seed `120611`, local verification on 11 December 2026. This is candidate evidence, not a public deployment or certification of every feature.

## Required for release

- Derive the roster of test cases from the actual career competition directory. If a club is pickable, it needs a result. Do not replace this check with a Bristol/Orlando-only smoke test or silently skip failed clubs.
- For each club: valid roster and budget, scheduled opener, correct team/league/score after a real save round trip, completed calendar and postseason, offseason roster and league membership, archived champion/results, and valid Season 2 opener that persists. Include promotion/relegation and the pro draft where applicable. Test the pre-opener and post-opener saves separately.
- For the user interface: open each actual club offer and check its title, budget and acceptance. Start a named career, play the opener, return through Continue after a hard reload, and compare results. Run separately against the reconciled release build before promotion. Run separate scenarios for custom clubs, live coaching, dismissal and job moves, recovery of old saves (including rollback), physical/controller use, and platform-specific releases.

## Automated simulation

Every senior regular-season and playoff fixture was played by the real match simulator once per league, using deterministic randomness, with scores and box-score ownership checked. The resulting season is shared across the independent managed-club cases for that league. Each managed club gets its own opening match, packed save and reload, offseason rollover, Season 2 match using the resulting roster/membership and a second score recheck. The NABL exercise uses one completed college fixture set and an automatically picked 60-selection draft; it does not replay college games or manual picks individually for every club.

| League | Careers passed | Regular games | Postseason games | Managed clubs switching division |
| --- | ---: | ---: | ---: | ---: |
| BSBL | 12/12 | 132 | 7 | 0 |
| NABL | 30/30 | 1230 | 89 | 0 |
| IBL | 18/18 | 306 | 20 | 2 |
| IB2 | 18/18 | 306 | 22 | 2 |
| ECL | 20/20 | 380 | 23 | 0 |
| FPL | 16/16 | 240 | 26 | 0 |
| GBL | 18/18 | 306 | 32 | 0 |
| IPL | 16/16 | 240 | 28 | 0 |
| TSL | 16/16 | 240 | 21 | 0 |
| LPL | 10/10 | 180 | 21 | 0 |
| HBL | 14/14 | 182 | 22 | 0 |
| BPL | 18/18 | 306 | 58 | 0 |
| APL | 18/18 | 306 | 48 | 0 |
| OPS | 10/10 | 165 | 11 | 0 |
| KPL | 10/10 | 270 | 21 | 0 |
| CPL | 20/20 | 460 | 36 | 0 |
| JPL | 26/26 | 780 | 18 | 0 |

[Club-by-club results](ALL_CLUB_CAREER_QA_2026-12-11.csv).

**290/290** stock clubs, **17/17** competitions, **6,532** league fixtures plus **580** managed opener checks. All 18 season regression cases passed. The separate 18-case live-opener matrix passed for all 290 clubs: eligible lineups, paused state restored from serialization, and identical box scores and results in Quick Sim and live coaching when no decisions changed. The full `npm test` command passed lint, **404 tests**, and the production build. Four managed Iberian clubs changed division and found their new schedule. The test does not simulate a separate alternate league history for every club or test each possible GM decision.

## Browser runs

- `all_club_offers.py`: 290/290 on desktop Chromium, exact candidate. All showed an opening budget and an enabled Accept job button.
- `all_club_openers.py`: **290/290** on desktop Chromium. Opened a fresh career for each club, accepted the job, played the opener, reloaded the page and used Continue, then verified the same club and score. This does not verify Season 2 in the browser. Bristol and Orlando have separate, earlier end-to-end browser season tests.

## Run locally

```sh
npm install
node --test test/all-club-careers.test.mjs test/all-club-live-openers.test.mjs
npm run dev -- --host 127.0.0.1
# From another terminal, with Python Playwright and Chromium installed:
GAME_URL=http://127.0.0.1:5173 python test/browser/all_club_offers.py
GAME_URL=http://127.0.0.1:5173 python test/browser/all_club_openers.py
```

Use `CHROMIUM_PATH` if overriding the browser binary. Browser scripts use disposable isolated profiles, never an existing user's save. For catalogue changes, check the expected count against the source before changing the test.
