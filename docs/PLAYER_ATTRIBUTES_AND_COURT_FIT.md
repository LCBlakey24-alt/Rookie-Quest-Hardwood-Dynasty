# Hardwood Dynasty: player attributes, court fit and match statistics

Living design for Manager Mode. The first playable slice is described below; later catalogue items and detailed scouting remain proposals.

## The decision to design around

Two players with the same overall should not be interchangeable. Think of Football Manager’s separation of attributes, positional familiarity and roles, but split basketball roles between **what you ask the player to do on offence** and **who or what you ask them to defend**. Playing point guard is a position; running pick-and-roll is a job; shooting a corner three is a situation. A shooting guard can defend the opponent’s point guard while the team’s main creator hides on a lower-usage wing.

Before this slice Hardwood had overall, potential, position, archetype, form, morale, fatigue and injuries. Rotation-weighted overall feeds the match odds. Its original scoring engine produced team half-scores and distributed points by minutes, overall and tactics; rebounds and assists depended substantially on listed position. That works for a prototype but cannot explain a player being a dangerous corner shooter or an ineffective rim protector. Do not add cosmetic ratings that the engine never uses.

## A player profile with four separate layers

1. **Attributes** answer “How well can they do it?” Use the existing 0–99 scale. Each attribute has a defined action, not a standalone multiplier on a player’s points. Overall remains a sorting estimate, not a match input on top of these attributes. Potential is separate from present ability.
2. **Tendencies** answer “How often will they try it, given the play?” Start with shot location preference, catch-and-shoot versus pull-up, pass versus attack, and willingness to crash the glass. Tendencies are not talent. Coaching can shift the opportunities and instructions but should not instantly remake a player.
3. **Role and court fit** answer “Can they do this job here and against this opponent?” Combine the relevant attributes, position familiarity, physical match-up, and four teammates, then show the reasons. A player can be a useful stretch big without being a good switch defender. Avoid raising or lowering everyone solely by their nominal position.
4. **Match stats** answer “What actually happened?” Store attempts, makes, opportunities and minutes so rates can be interpreted, and never show a scouting grade as a measured percentage. Form, morale, fatigue and injuries are current state, not permanent ability. Height and wingspan are physical measurements; they should inform reach and size matchups once the engine models them, not award automatic points.

### Proposed attribute catalogue

| Group | Ratings | What they change |
| --- | --- | --- |
| Finishing | Rim finishing, touch, post scoring | Layups/dunks under pressure, floaters and short paint shots, back-to-basket attempts |
| Shooting | Free throws, mid-range, corner three, above-the-break three, pull-up control | Make rate where relevant; pull-up control moderates movement and self-created shot difficulty rather than adding a second general three-point boost |
| Creation | Ball handling, passing, off-ball movement, screening | Press resistance, pass quality, finding open space/cuts, and how often a screen creates an advantage |
| Defence | Point-of-attack defence, help awareness, rim protection, discipline | Staying in front, rotating on time, contesting at the rim, and defending without gifting fouls |
| Rebounding | Offensive rebounding, defensive rebounding | Securing live misses in different contexts; crashing is a tendency or instruction with a transition trade-off |
| Physical and mental | Burst, lateral quickness, strength, stamina, decisions, composure | Separation, switches, contact, fatigue across stints, choice quality, and execution when rushed; composure should not give a guaranteed late-game bonus |

Start with **nine live ratings**, not the full catalogue: rim finishing, corner three, above-the-break three, handling, passing, perimeter defence (point-of-attack for now), rim protection, offensive rebounding and defensive rebounding. Other actions use transparent league baselines until their ratings are active. Use existing fatigue and tendencies for the first build; do not expose the rest as selectable or trainable until its action works.

### Zones, shot types and pressure

Keep **Rim · Non-rim paint · Mid-range · Corner three · Above-the-break three** as mutually exclusive locations. Later subdivide by side when there are enough attempts to make comparisons useful. On a drive an attacker might get a layup, draw a foul, turn it over or pass out. On a three, the model first determines location and shot type, then applies the matching rating and contest. A corner catch-and-shoot and a contested above-the-break pull-up are not the same problem. A player who goes 4-for-6 from the corner gets “4/6” alongside the percentage, not a permanent hot zone after one match.

### Example: same overall, two very different rotation choices

- **Ellis Reed, 76 OVR** (illustrative): corner three 86, above-the-break three 72, handling 55, perimeter defence 81. His best jobs are corner spacer and point-of-attack defender. Alongside a lead guard he can punish help off the corner and take a difficult defensive assignment, but he’s an awkward emergency creator against a press.
- **Noah Vale, 76 OVR** (illustrative): corner three 68, above-the-break three 80, handling 84, perimeter defence 59. Better as a pick-and-roll creator when the starter sits. He can create an above-the-break look or find a roll man, but needs defensive cover.

Give each role a shortlist of its key attributes and an explanation such as “strong corner shooting; struggles to create off the dribble.” Start selectable offensive roles with **Lead Creator, Corner Spacer, Roll Big**; start defensive jobs with **Pressure the Ball, Protect the Rim** and a neutral option. Use the player’s slot and minutes to resolve usage. Do not add points simply for selecting a role. E.g. playing two interior bigs together may offer more rebounding but reduce space for a drive, and sending more players to the offensive glass can concede easier transition chances.

## What the next playable code slice should prove

1. Add deterministic attributes and tendencies to the fictional BSBL roster. Populate known player IDs using stable defaults anchored to the existing archetypes, with individual variation and explicit authored test profiles. Preserve existing overall, potential, contracts and lineups on migration. Keep completed results as-is; pending half-time saves must be finished by their saved engine version or safely held until their fixture is complete, never silently discard or resimulate that first half.
2. Keep it text-first: one player card, one comparison, visible role fit and shot-attempt totals by zone. In the first match slice, resolve a narrow set of possession outcomes using those attributes and the opposing matchup. Handling affects turnovers under pressure; passing and off-ball opportunity affect created looks; the location skill and defensive contest affect makes; rebound ratings help assign live misses. The first milestone is **corner spacer versus creator**, not a new graphics engine or a large tactics menu.
3. Work toward the scoreboard being *produced* by these outcomes, not a preset half-score with new attempts painted on top. In each half, a team’s score must match 2 × two-point makes + 3 × three-point makes + free throws made. No more makes than attempts, no assist on a miss or free throw, and at most one credited assist per made field goal. An offensive rebound prolongs the current possession; only count it where a live miss can be recovered. Keep Quick Sim, half-time saves, stats, minutes and playoff results on the same engine. Recalibrate pre-game odds rather than counting overall and all its component skills twice.
4. When the underlying events reconcile, add full shooting splits, assists, turnovers, offensive/defensive boards, steals, blocks and fouls as each is supported. Then add efficiency and context: eFG%, usage, assist-to-turnover ratio and opponent shooting by zone with minutes/attempts displayed. Do not infer defence from blocks and steals alone. Leave lineup plus/minus and on/off splits until actual shared court minutes are modelled. Different rulesets supply their own timings and court dimensions; avoid hardcoding one league’s geometry into future international saves.
5. After attributes directly affect matches, make training specific: e.g. a corner-shooting programme moves that skill gradually; a ball-handling block should not raise a player’s unrelated shooting or defence. Give scouts sensible uncertainty and favour larger samples. Basic users can still delegate role and training choices, with an explanation when a coach picks a lower-overall specialist.

## Acceptance checks

- Holding minutes, tactics and opponents still, one-at-a-time ratings change the intended metric over many seeded matches, not guaranteed outcomes on one seed. Corner shooting should increase corner makes given comparable attempts without directly improving pull-up shooting or free throws. Tendencies move shot share without directly increasing make probability. Compare against a neutral control.
- Using Reed and Vale, demonstrate Reed getting more corner opportunities when assigned to space and Vale handling pressure better at the point. Compare both in the same lineups/roles as well as their preferred roles. Show the reasons in the report. Test a defender change separately so the measured effect is attributable.
- A low-minutes player is not the best shooter on a tiny sample; distinguish scouting grades from shot results and show player minutes and shooting denominators.
- Same-seed Quick Sim equals a half-time save/reload with Keep Plan. A later change affects only the unplayed part. Validate all scores and tracked events through a full season, playoff overtime and rollover; verify career saves remain portable.

References: [Football Manager’s role and familiarity design](https://www.footballmanager.com/fm26/features/possession-out-possession-fm26s-new-tactical-evolution) · [NBA stats glossary](https://www.nba.com/stats/help/glossary) · [NBA zone reporting](https://www.nba.com/stats/quicklinks).

## Playable first slice

Open **Tactics → Player ratings and roles**. The default comparison is Dante Vale (Bristol) versus Finn Gallagher (Newcastle), both 76 OVR. Inspect the nine live abilities, compare any two players, or assign one of three offensive roles to your own rotation. Automatic selects by position/archetype. New matches simulate ball-handler decisions, turnovers, field-goal attempts in five zones, assists, free throws and live rebounds before calculating the score. The Results screen exposes makes/attempts and turnover opportunities. The match remains an abstract half engine, not a full court trace; specific defensive assignments, individual training, true shooting percentage and advanced possession rates are not implemented here.

The fixture’s match-engine version protects legacy half-time saves. Older completed reports remain readable without inventing shot breakdowns. The pre-game percentage is still a planned-lineup heuristic, not calibrated odds for this engine. Listed position or an idle reserve does not get a scoring-usage bonus from outside the rotation. Three-point fouls, overtime detail and lineup stints remain simplified. Save schema 11 preserves the active career if an older backup consumes the storage allowance.

## Expanded shooting profile

Engine version 4 adds short paint touch, mid-range and free-throw conversion. These affect accuracy in the matching situation, not shot selection or trips to the line. Tactics compares all 12 live ratings side by side; Results shows actual makes and attempts by zone and player. Stock clubs and free agents have deterministic shooting profiles. Legacy players without a saved rating use neutral values, and versions 3 and earlier finish paused matches without adopting version 4 rules. The separate [on-court skill catalogue](ON_COURT_SKILL_CATALOGUE.md) distinguishes current and proposed skills.
