# Hoop Dynasty Manager Match Engine

## Core Philosophy

The match engine should be built around a hidden win probability system rather than simple flat bonuses.

The player should feel that every choice matters, but no choice should guarantee victory. There should never be one obvious best tactic. Every tactic should have strengths, weaknesses, player-fit requirements, and counters.

## Core Rule

No team should ever have a 0% or 100% chance to win.

Recommended early clamp:

- Minimum win chance: 5%
- Maximum win chance: 95%

This keeps underdogs alive and prevents strong teams from becoming automatic wins.

---

# Match Flow

The match engine should eventually follow this structure:

1. Calculate base team strength.
2. Compare both teams to create an initial hidden win probability.
3. Apply modular modifiers.
4. Clamp final win probability.
5. Roll/simulate the winner using the hidden probability.
6. Generate a believable scoreline based on style and pace.
7. Generate player box score stats based on role, archetype, usage and performance.
8. Show the player descriptive feedback, not exact hidden percentages.

---

# Hidden Win Probability

## Base Strength

Base strength should come from the roster.

Early inputs:

- Player overall
- Player role
- Player form
- Player morale
- Team reputation
- Bench depth

Future inputs:

- Full attribute ratings
- Coach quality
- Injuries
- Fatigue
- Chemistry
- Home/away travel
- Recent schedule congestion

## Probability Modifiers

Each system should add or subtract small probability modifiers.

Examples:

- Home court advantage: +2% to +5%
- Strong morale: +1% to +4%
- Poor form: -1% to -5%
- Better bench depth: +1% to +3%
- Tactical advantage: +2% to +8%
- Bad tactical matchup: -2% to -8%
- Fatigue: -1% to -8%
- Key injury: -3% to -15%

These values are not final balance numbers. They are starting ranges.

---

# Player-Facing Feedback

The exact win probability should usually remain hidden.

Instead of showing:

> Win chance: 63%

Show descriptive hints such as:

- Even matchup
- Slight advantage
- Strong advantage
- Risky tactical fit
- Bad matchup
- High upset chance
- Favourable game plan
- Opponent counters our style well

This keeps the game immersive and avoids turning every match into a maths puzzle.

---

# Tactical Balance Principles

Every tactic must have:

- Strengths
- Weaknesses
- Good player fits
- Bad player fits
- Counters
- Situational value

No tactic should be strictly better than the others.

---

# Pace

## Slow

Strengths:

- More control
- Lower variance
- Helps veteran teams
- Helps defensive teams
- Protects weaker benches

Weaknesses:

- Fewer scoring chances
- Harder to come back from behind
- Can struggle against elite shooters
- Can waste athleticism

Good fits:

- Veteran Leader
- Floor General
- Rim Protector
- Playmaking Big

Bad fits:

- Raw Prospect
- Slasher-heavy teams with poor shooting
- Teams needing tempo

Counters:

- Press defence
- Three-point heavy offence
- Fast pace with athletic guards

## Balanced

Strengths:

- Safe default
- Lower tactical risk
- Works with mixed rosters

Weaknesses:

- No strong edge
- Can be out-specialised by focused teams

Good fits:

- Two-Way Wing
- Floor General
- Balanced rosters

Counters:

- Strongly specialised teams if they have good player fit

## Fast

Strengths:

- More possessions
- Better comeback potential
- Rewards athleticism
- Creates higher scoring games

Weaknesses:

- More variance
- More fatigue later
- More turnovers later
- Can expose weak defence

Good fits:

- Slasher
- Floor General
- Two-Way Wing
- Raw Prospect with athleticism later

Bad fits:

- Veteran-heavy teams
- Slow bigs
- Poor ball handlers
- Short benches

Counters:

- Slow pace
- Strong rebounding
- Good transition defence

---

# Offensive Focus

## Inside

Strengths:

- Efficient scoring
- More stable than three-point-heavy offence
- Rewards strong bigs and finishers
- Better rebounding profile

Weaknesses:

- Can be clogged by zone defence
- Needs strong bigs
- Can struggle without spacing

Good fits:

- Rim Protector
- Glass Cleaner
- Playmaking Big
- Slasher

Counters:

- Zone
- Rim protection
- Fast pace that punishes slower bigs

## Balanced

Strengths:

- Low risk
- Flexible
- Works with mixed rosters

Weaknesses:

- Does not strongly exploit opponent weaknesses

Good fits:

- Two-Way Wing
- Floor General
- Versatile rosters

Counters:

- Teams with a clear tactical edge and strong player fit

## Three-Point Heavy

Strengths:

- High scoring ceiling
- Great comeback potential
- Stretches defences
- Punishes zone

Weaknesses:

- Streaky
- Bad shooting nights can be brutal
- Long rebounds can create transition chances

Good fits:

- Sharpshooter
- Stretch Big
- Floor General
- Playmaking Big

Bad fits:

- Poor shooting rosters
- Low passing/IQ rosters later

Counters:

- Perimeter defence
- Strong rebounding
- Press if opponent lacks ball handling

## Transition

Strengths:

- Rewards athletic teams
- Creates easy points
- Can punish slow teams

Weaknesses:

- Can become chaotic
- Needs guards who can handle pressure
- Can be slowed by disciplined teams

Good fits:

- Slasher
- Floor General
- Two-Way Wing
- Athletic prospects later

Counters:

- Get Back rebounding focus
- Slow pace
- Veteran defensive teams

---

# Defensive Style

## Man-to-Man

Strengths:

- Balanced defensive default
- Works with most rosters
- Less risky than press

Weaknesses:

- Can be beaten by elite individual scorers
- No special counter advantage

Good fits:

- Two-Way Wing
- Lockdown Defender
- Balanced rosters

Counters:

- Star Player usage if the star has a mismatch

## Zone

Strengths:

- Protects the paint
- Helps weaker individual defenders
- Slows inside-heavy teams

Weaknesses:

- Vulnerable to shooting
- Vulnerable to strong passing
- Can allow offensive rebounds

Good fits:

- Rim Protector
- Glass Cleaner
- Veteran Leader

Counters:

- Three-point heavy offence
- Passing and spacing
- Stretch Bigs

## Press

Strengths:

- Creates chaos
- Can force turnovers later
- Great for comebacks
- Punishes poor ball handlers

Weaknesses:

- High fatigue cost later
- Foul risk later
- Can give up easy baskets if beaten
- High variance

Good fits:

- Lockdown Defender
- Two-Way Wing
- Athletic guards later
- Deep benches

Counters:

- Floor General
- Veteran teams
- Slow pace
- Strong passing teams

---

# Rebounding Focus

## Get Back

Strengths:

- Reduces transition points conceded
- Good against fast teams
- Helps slow/controlled teams

Weaknesses:

- Fewer offensive rebounds
- Fewer second-chance points

Good fits:

- Veteran Leader
- Floor General
- Defensive teams

Counters:

- Crash Boards if the opponent dominates the glass

## Balanced

Strengths:

- Safe default
- No major risk

Weaknesses:

- No major edge

## Crash Boards

Strengths:

- More offensive rebounds
- More second-chance points
- Helps inside-focused teams

Weaknesses:

- Vulnerable to fast breaks
- Risky against transition teams

Good fits:

- Glass Cleaner
- Rim Protector
- Physical lineups

Counters:

- Fast pace
- Transition offence
- Get Back focus

---

# Usage Focus

## Balanced

Strengths:

- Shares scoring load
- Low risk
- Good for deep squads

Weaknesses:

- May underuse a superstar

## Star Player

Strengths:

- Maximises elite player impact
- Useful in close games
- Good against weak individual matchups

Weaknesses:

- Predictable
- Bad if star is off-form
- Can lower team involvement

Good fits:

- High overall player
- Veteran Leader
- Sharpshooter
- Floor General

Counters:

- Lockdown Defender
- Zone/help defence later
- Fatigue/injury pressure later

## Guards

Strengths:

- Good for pace and shooting
- Rewards strong backcourts
- Helps transition and three-heavy styles

Weaknesses:

- Can ignore strong bigs
- Can struggle against elite perimeter defence

Good fits:

- Floor General
- Sharpshooter
- Slasher

Counters:

- Lockdown Defender
- Press if guards lack ball handling
- Strong rim protection if guards are slashers

## Bigs

Strengths:

- Rewards strong frontcourts
- Good for inside offence
- Helps rebounding profile

Weaknesses:

- Can be slow
- Can struggle against spacing and shooting
- Can be countered by zone/rim protection

Good fits:

- Rim Protector
- Glass Cleaner
- Playmaking Big
- Stretch Big

Counters:

- Zone
- Fast pace
- Three-point heavy lineups

---

# Future Attribute Fit

Current player data uses simple fields:

- Overall
- Potential
- Morale
- Form
- Role
- Archetype

Future match engine depth should add:

- Shooting
- Finishing
- Passing
- Ball handling
- Rebounding
- Interior defence
- Perimeter defence
- Athleticism
- Stamina
- Basketball IQ
- Discipline
- Clutch

These attributes should feed into tactical fit.

Examples:

- Fast pace needs athleticism, stamina, ball handling.
- Three-point heavy needs shooting, passing, IQ.
- Press needs athleticism, stamina, perimeter defence, discipline.
- Slow pace needs IQ, passing, half-court scoring.
- Inside focus needs finishing, rebounding, interior presence.

---

# Implementation Direction

Short term:

- Keep the current simulator readable.
- Start moving flat tactical score bonuses into probability-style modifiers.
- Add a function that calculates hidden win probability.
- Use that probability to influence the result.
- Keep score generation separate from win probability.

Long term:

- Make each future system provide a small modifier.
- Avoid magic giant bonuses.
- Keep probabilities clamped.
- Show hints, not exact hidden numbers.

---

# Design Rule

If a tactic has no downside, it is not finished.

If a tactic has no counter, it is not finished.

If a tactic works with every roster, it is too generic.

---

# Possession engine 7: real actions and basketball IQ

*Status: implemented locally and tested on this branch. Not yet verified in a release candidate or live.*

New matches use possession engine 7. It adds the actions and reads described in [the playbook](PLAYBOOK.md#what-the-players-actually-run). Engines 3 to 6 are unchanged, and a match that was already under way finishes on the engine it started with. The reads are extra draws inside the match, and only engine 7 makes them, so a match on an older engine still comes out exactly as it would have.

League averages are meant to stay where they were. Six hundred games a league on the same seeds and tactics, engine 6 then engine 7, per team and game:

| | BSBL | NABL | ECL |
| --- | --- | --- | --- |
| Points | 86.3 / 86.9 | 106.6 / 107.3 | 89.1 / 89.1 |
| Field goal attempts | 72.6 / 73.0 | 86.3 / 86.5 | 71.8 / 72.7 |
| Field goal % | 46.2 / 46.2 | 47.4 / 47.5 | 47.7 / 47.1 |
| Three-point attempts | 30.0 / 30.2 | 37.3 / 37.7 | 31.0 / 31.3 |
| Three-point % | 35.8 / 36.2 | 37.5 / 38.7 | 37.7 / 38.2 |
| Turnovers | 11.5 / 11.2 | 14.4 / 14.0 | 11.9 / 11.4 |
| Offensive rebounds | 8.9 / 9.0 | 10.5 / 10.4 | 8.6 / 8.8 |
| Assists | 18.8 / 18.3 | 23.7 / 23.6 | 19.9 / 19.6 |
| Most assists by one player | 7.7 / 6.0 | 8.1 / 6.6 | 7.0 / 5.8 |

Assists are shared more widely than before, because the pass that makes the shot now comes from whoever the action says.

Basketball IQ is worth a modest edge. The same 500 BSBL games were played three times with only one side's IQ moved. Unchanged, that side won 49% of them. With 12 points less it won 41%, by a margin about 3 points a game worse, and turned the ball over 14.1 times instead of 13.3. With 12 more it won 54%, about 2 points a game better, with 12.4 turnovers. One win rate from 500 games can be out by about 4 points either way, so read these as a direction and a rough size.

---

# Possession engine 8: players stay on for a stint

*December 2026*

The automatic rotation used to put on whichever five were furthest behind their planned minutes, every minute. The totals came out right, but about three players a side changed each minute, and a starter's usual spell on the floor was a minute and a half.

From engine 8 a coach looks at the bench at the start of a period, every second minute after it and at a timeout. Somebody comes off only when a teammate on the bench is at least two minutes further behind their share. Foul-outs, workload caps and the manager's own changes still take effect at once. Engines 3 to 7 are unchanged, and a match that was already under way finishes on the engine it started with. `src/game/liveCoaching.ts` keeps who is on the floor in `onCourt`, which is saved with a match in progress and checked when it loads.

Five hundred matches on the same seeds, half under BSBL rules and half under NABL rules:

| | Engine 7 | Engine 8 |
| --- | --- | --- |
| Average stint | 1.5 minutes | 6.0 minutes |
| Average distance from planned minutes | 0.9 | 1.3 |
| Most minutes in a team | 31.1 | 30.3 |
| Points per team | 119.8 | 119.5 |
| Home wins | 299 | 281 |
| Average strain of the players on court | 3.0 | 5.0 |

Longer stints mean players on the floor are a little more tired, so resting somebody is now a real choice.

### Timeouts and momentum

Engine 8 also has timeouts. `src/game/timeouts.ts` holds the allowances, what a talk is worth and when a rival coach stops the game. None of it draws a random number, so Quick Sim and Coach Live still play identical matches when the staff make the calls.

- **Momentum** is the recent margin, the last minute weighing most. It moves a side's shooting by three percentage points at the very most, and a timeout or a break sets it back to zero.
- **A talk** adds up to four points of weekly-preparation strength for two minutes.
- **Rest:** everybody loses two points of strain.

Fifteen hundred seeded matches in each set-up, half under BSBL rules and half under NABL rules:

| | Nobody calls any | Both staffs | Only the home side | Only the visitors |
| --- | --- | --- | --- | --- |
| Home wins | 56.5% | 58.6% | 60.0% | 55.1% |
| Average home margin | +2.0 | +2.6 | +3.0 | +1.3 |
| Total points | 119.3 | 119.5 | not kept | not kept |
| Timeouts per match | 0 | 2.3 home, 2.6 away | 2.1 | 2.4 |

So a side that uses its timeouts gains about a point a match over one that never does. Scoring and the spread of results did not change. A win rate from this many matches can be out by about two and a half points.

---

# Possession engine 9: more of the rule book

*December 2026. Implemented and tested on this branch. Not yet verified in a release candidate or live.*

A review of the match against the rule books found things that engine 8 and earlier left out. New matches use engine 9. Engines 3 to 8 give exactly the results they gave before, and a match that was already under way finishes on the engine it started with.

- **Who has the ball.** The home side used to start every period and every minute. Now there is a jump ball, which the taller and springier side is more likely to win. Under international rules and in college the sides then take turns to start each period. In the NABL the side that lost the tip starts the second and third quarters and the winner the fourth. The NABL and college jump again for each overtime. The ball also stays with the right side from one minute to the next.
- **Pace.** A minute holds four trips up the floor, both sides together. Two slow sides play three and two fast ones five. Earlier engines counted each side's trips apart, so a slow minute could only be two.
- **Missed free throws.** When the last throw misses, the ball is live and somebody gets the rebound. The shooters get about one in nine back.
- **A basket and a foul.** A shot can go in although the shooter was fouled. The basket counts and there is one free throw. It happens a little under twice a side in a match.
- **Offensive fouls.** An attacker with the ball can run into a defender. The ball goes over, nobody shoots, and it is a personal foul. It counts as a team foul under international rules and in college, but not in the NABL. It happens a little over twice a side in a match.
- **A throw-in after a foul** starts a new play instead of carrying on with the old one.
- **Fouling out.** When the bench is empty, a player who was being rested or has reached their minutes limit comes on, so nobody plays with four while somebody could still play.
- **Second overtimes.** The coach looks at the bench again before each overtime.

Points and home wins are meant to stay where they were. Two fixed values hold them there: `CONTACT_SETTLE` takes back what the extra free throws and rebounds would add, and `HOME_EDGE` replaces the advantage the home side had from always starting. Per team and match, on the default tactics, engine 8 then engine 9:

| | BSBL | NABL | College | FPL |
| --- | --- | --- | --- | --- |
| Matches | 700 / 1,100 | 500 / 800 | 500 / 900 | 700 / 1,100 |
| Points | 108.4 / 109.3 | 135.1 / 135.0 | 108.5 / 108.5 | 110.5 / 110.8 |
| Home wins | 57.7% / 55.3% | 54.6% / 51.0% | 55.2% / 57.6% | 54.1% / 58.6% |
| Personal fouls | 11.0 / 13.8 | 12.9 / 16.2 | 11.0 / 13.4 | 10.8 / 13.4 |
| Free throws taken | 14.0 / 13.7 | 17.0 / 16.1 | 14.5 / 13.8 | 13.8 / 13.2 |
| Turnovers | 13.2 / 14.0 | 15.7 / 16.7 | 13.3 / 13.8 | 13.3 / 14.0 |
| Rebounds | 48.9 / 50.9 | 57.5 / 59.4 | 49.5 / 52.2 | 48.1 / 50.4 |

A home-win rate from this many matches can be out by three or four points either way, and the pairings differ between the two columns. Over all four leagues together it is 55.5% and 55.9%.

The rules are in `src/game/possessionEngine.ts` and `src/game/liveCoaching.ts`, with tests in `test/match-rules-nine.test.mjs`.
