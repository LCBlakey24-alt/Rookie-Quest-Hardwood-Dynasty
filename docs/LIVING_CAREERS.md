# Player careers, club histories and court cameras

Review branch `feature/living-careers-broadcast`, based on `0a8054d` of the portrait and career continuity branch. This is a development build. The public playtest is separate.

## Try the changes

1. Start a GM career, simulate a match and open **Results → Press conference**. Pick one of three responses. The public answer goes to Club TV. A featured player still at the club can send a private reaction in **Phone → Texts**. Check the media preference and trust in **Roster → player → Overview**. Public backing can alienate a private player. A choice can move trust by up to two points within the existing −30 to +30 range. It cannot change the score or the player's ratings.
2. Check **Summary → Club record book** for rivalries, the history of each meeting, winning streaks, milestones and the last 24 interviews in this job. Club records cover games under this manager, including playoffs. The dashboard and schedule show the prior series when previewing your own next opponent. Traditional rivalries require the original clubs. Any pairing can develop a rivalry through its results.
3. Finish a season, then check the rival offseason figures in **League**. Clubs with at least five games use 40% or fewer wins to favour youth and 60% or more to favour immediate production. Others take a balanced approach. Clubs check positional cover, affordability and player interest, compete for free agents and reserve room for eligible draft picks. Squad cover fills gaps left after bidding. The development count measures players who gained overall rating from recorded minutes before annual ageing. A score-only companion league can inform recruiting strategy without supplying fictional minutes.
4. Open a live court or recorded game. Switch between **Sideline**, **Corner** and **Overhead**, then try **Follow ball**. Camera preference is local to this device. A scorer can celebrate a highlighted field goal after it resolves. Bench figures illustrate the team's response. Recordings identify the five on court and do not provide a complete historical bench. The flat court remains a stylised tactical view; the 3D court and its two extra cameras are described in [Coach Live](LIVE_COACHING.md#choose-a-court-and-a-camera). Reduced motion and the underlying play order are preserved.
5. In **Solo Career → Career journal**, read the latest story and the profile based on recent performances and choices. Inspect an opponent in **Rivals**. Track points, assists, rebounds or games under **Milestones**. Finish a game and reload to check progress. A positional comparison uses the opposing player at the same position with the most minutes and does not imply a defensive assignment.

## Save behaviour

- Existing portraits keep their source and stable identity. Hair, facial hair and facial detail change with age. The art uses the installed portrait library. New managed game recordings store match-day ages. Older matches without an age keep an undated portrait.
- GM records are derived from current scores, archived managed seasons and available box scores. Missing player totals are never inferred from a top-performers list. Club changes use the existing office reset for private communications and trust. The record book separates results by club.
- Old interviews keep their original answers. New interviews store the exact quote on the result and a bounded, versioned record alongside private messages. No interview is required to advance.
- Older solo saves can reconstruct opponent records and milestones. Only new games with both appearances confirmed can contribute an individual comparison. Tracking is optional and uses normal save conflict handling.
- The postseason limit now allows a final champion check after two play-in batches and four full seven-game rounds. The longest bracket regression plays all 111 games without repeating a fixture.

## Review checks

Run from the project root with disposable careers. The full test command includes lint, Node tests, TypeScript and the production build.

```sh
npm ci
npm test
npm run kits:check
GM_SEED=4427 node test/soak/gm-careers.mjs 2 OPS BSBL NABL
GM_SEED=7229 node test/soak/gm-careers.mjs 2 OPS BSBL NABL
```

The British 40-season test covers 5,560 league and playoff games. In the two-season runs the second NABL season on seed 7229 exercised the final champion check. These are reproducible scenarios, not a balance assessment of every competition.

Serve the build on a loopback port. With Playwright installed and Chromium available, run the relevant scenarios.

```sh
export GAME_URL=http://127.0.0.1:4173 CHROMIUM_PATH=/usr/bin/chromium
for scenario in club_story fixture_briefing bristol_career_slice historical_portraits office_broadcast tactical_court solo_journal solo_player_career solo_form
do
  python test/browser/"$scenario".py || exit 1
done
```

Check the current revision's build workflow for desktop packaging and test results. Physical controller hardware, console certification, Steam integration and signed installers remain outside these checks.
