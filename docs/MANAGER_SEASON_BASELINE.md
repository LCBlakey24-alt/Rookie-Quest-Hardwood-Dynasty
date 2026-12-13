# Manager Mode: playable season baseline

The aim is to prove the club-management loop before graphics or animation work. Play the 12-club British Super Basketball League: 22 weekly rounds, 132 league games in total, then an eight-team single-elimination playoff (seven games). Existing real-time animation and new Player Career work are not part of this pass.

## Two ways to run a club
- **Hands-on:** choose a club, set weekly focus in Training, set starting five and minutes in Tactics, and advance the preparation days on the Dashboard. The week has practice and recovery days; advance to match day or go straight to the fixture.
- **Quick:** delegate training to the training coach and lineups to the assistant coach, independently or together. The coach can switch to Conditioning for injuries or accumulated fatigue; the assistant picks from the available roster and protects a seriously injured player when it has enough fit players. Delegation does not overwrite the manager’s manual plan.
- **Same season rules:** skipping to the match applies remaining preparation exactly once. Play the next club game in fixture order, finish the round, finish the regular season or run through the final. Playoffs use the same managed-team training, lineup and condition updates as league play.
- **Club identity:** use one of the fictional stock clubs or generate a replacement for a league slot in Custom Club Setup. A generated name, colours and code produce a placeholder initials crest. This is not league expansion or final artwork.
- **Save:** existing saves default to manager-led preparation. The current day, both responsibilities, results, managed squad and simulation state persist. A completed season remains available in the summary after reload.

## Next depth to add, after this plays reliably
1. Extend the offseason with player ageing, retirements, rookie intake and turnover across rival rosters.
2. Turn staff roles into actual hires with quality, pay and named responsibilities, starting with training and lineups; add scouting and squad administration once those work.
3. Expand text match decisions only after the existing loop plays reliably. Graphics and animations still come later.

## Coaching week follow-up

- In the dashboard’s Today card, choose Tuesday and Thursday practice independently. An unassigned manager slot uses the Training screen's weekly default. The two choices repeat next week unless changed.
- Attack and Defence each trade some extra fatigue for a focused match advantage; Balanced trades less fatigue for a small form and morale boost; Recovery lowers fatigue. Injured players skip active drills. Once a session runs, its actual outcome stays in the match report even if the remaining plan changes.
- When Training is delegated, the coach chooses each session based on the current squad. A delegated assistant rests injured players when at least five healthy players can cover regulation minutes. With fewer than five fit players, the emergency lineup can still use injured players. Neither job rewrites the manually saved plan.
- Match shortcuts use the same saved calendar as day-by-day play. No second practice is applied at tip-off. Older saves keep their current day and run only the still-pending sessions.

## Half-time decisions

- Choose **Sim to Half-Time** on the Dashboard or **Play My Playoff Game** in Playoffs. The match stops after a simulated first half, with the actual score and each club’s scoring leader.
- **Keep Plan** or switch your pace for the remainder of this game. Faster pace tends to increase both teams’ scoring; slower pace reduces it. It does not guarantee a win, change the first half, or rewrite your permanent tactics.
- The half-time save can be resumed after reload or exported. The fixture only changes standings, condition and development when it ends. Earlier fixtures on the schedule can already be complete.
- **Quick Sim My Next Game**, round and season shortcuts use the same engine and keep your plan. Results show half-time and second-half scoring, plus a simplified decisive overtime if regulation is tied. Older results remain readable as prior-version recaps.

## Basic offseason and next season

After a champion has been crowned, open **Summary → Offseason → Start Season 2** (or the next season number). The same club, player development, surviving rotation, tactics and training responsibilities carry over. Squad changes follow the offseason contract decisions below. Offseason rest clears accumulated fatigue. Outstanding injuries and player ages stay unchanged. Retirements and rival roster turnover are separate future work.

The next season starts with fresh standings and the same league format. **Summary → Past seasons** keeps the final table, champion and runner-up, all fixture scores and the manager’s cumulative record. The archive keeps scorelines and compact season totals for the managed club's players rather than individual game reports. Version 10 files include the year and history. Season 1 and in-progress match saves from earlier builds remain readable.

## Contract decisions and season evidence

**Summary → Offseason → Review Contracts** opens the existing wage, release and renewal decisions. Expand a player's **season performance** beside their contract to see league and playoff totals separately, including corner threes and turnovers per recorded ball-handling chance. In the next season the cards can show the previous season as well. **Summary → Past seasons → Squad performance** looks back at that season even if a player has since left.

Stats are aggregated from finished box scores. Percentages use summed makes and attempts, not the average of game percentages. Old results without detailed shooting contribute only their recorded basic counting stats; the coverage label tells you how many games had detail. Previously archived score-only seasons cannot be backfilled.

## Contract clock and opening-day squad

Deals in force lose one year only when the managed club starts its next season. Players with no term left leave the club and still have their historical stats. A renewal is available in the last year and commits a new deal that starts in the following season at its full term. Existing one-year offers to veterans therefore protect the entire following season. Agreeing a renewal twice does not improve morale or change the term.

**Summary → Offseason** shows projected squad, wages and named departures. Starting the next season is blocked below eight contracted players. **Review Contracts** or **Find Free Agents** lets the manager cover gaps first. Offseason free-agent offers use the projected squad and payroll and begin with their full term on opening day. The board can exceed its regular wage budget only for a willing, low-cost player (at most £75k annual wage) while the projected offseason squad is below eight. 

## Free-agent market

**Free Agents** keeps a career's market, seeded with unsigned players. Release a player in **Contracts** and they appear in that market immediately. A player whose contract runs out joins the pool only when the manager confirms the season rollover. They keep their identity, position, ratings and development. Expand **past performance** on the market row to see recorded seasons for your club. A successful signing removes the entry and keeps the same player ID; a blocked offer changes neither record. Signings and releases wait until a match is finished.

Departing players ask for their previous annual wage for this first pass. Existing wages are fixed for the signed term rather than recalculated when a player develops. The board can accept replacement wages up to its fixed allowance without deliberately increasing it as new deals are signed; a club with a lower payroll at rollover can have its replacement allowance reduced. The normal board approval and low-cost emergency rule still apply. The market, allowance and completed stats persist through browser saves and file imports. Older saves start from the seed pool minus players already signed; departed players from before this feature cannot be reconstructed. Player ageing is not part of this pass.

## Rival free-agent offers

Some players who leave a club attract a rival bid. The rival assesses its depth at the player’s position and has a limited recruiting allowance and one active signing slot. Seed free agents without a departure record are still available for a direct signing. The two offers from your club use the same annual wage: planned bench minutes (8) or a rotation role (18). The player weighs playing time, pay and a small club-reputation pull. The outcome is immediate. Passing or starting the next fixture without answering can let a rival sign the player. The Dashboard links to outstanding bids and the market records who signed.

The signed player is added to the rival’s official rotation and appears in league and playoff simulations. Rollover returns a rival recruit whose deal expired to the market; rival clubs' original lineup and contracts do not otherwise turn over yet. An agreed playing-time offer sets the rotation plan, not a guaranteed match total: minutes can change with the line-up, injuries and regulation balancing. Both rival signings and decisions persist in local saves and file imports.

## Desktop-first display direction

The Dashboard starts with Match day: next opponent, home or away, Sim to Half-Time and Quick Sim. Round and full-season shortcuts remain in the “Simulation shortcuts” expander. Existing rival-offer warnings now sit before the action that could close those offers. The game and its launcher consistently use Hardwood Dynasty.

Choose **Display → TV** for larger text and visible keyboard focus on wide screens. Tab and Enter work in the browser, with a first-tab shortcut to Match day and focus on Keep Plan at half-time in TV mode. This is a desktop browser display mode, not a Steam release, console version or controller implementation. Mobile-specific navigation and rotation work stays deferred.
