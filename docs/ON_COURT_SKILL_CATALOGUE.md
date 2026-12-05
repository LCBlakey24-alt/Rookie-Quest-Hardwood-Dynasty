# Hardwood Dynasty: on-court player skill catalogue

A Manager Mode design reference. **Live** means the rating listed is wired into the current match engine. **Planned** does not mean implemented. Keep this alongside [court fit and match statistics](PLAYER_ATTRIBUTES_AND_COURT_FIT.md). All club/position examples are fictional. Desktop and TV are the first targets for any player-profile UI.

## Shooting and finishing

| Rating | Status | What it should affect |
| --- | --- | --- |
| Rim finishing | Live | Converting field-goal attempts at the rim. |
| Short paint touch | Planned | Floaters, hooks and other non-rim paint shots. |
| Contact finishing | Planned | How much a legal contest/contact hurts an otherwise identical rim attempt; not a separate foul-drawing boost. |
| Post scoring | Planned | Creating or improving a back-to-the-basket look before the release; location still determines the base shot skill. |
| Mid-range | Planned | Making field goals outside the paint and inside the arc. |
| Corner three | Live | Making corner threes; no boost to other threes. |
| Above-the-break three | Live | Making non-corner threes. |
| Free throws | Planned | Converting a free throw once awarded; not how often one is awarded. |
| Catch-and-shoot footwork | Planned | Getting set after a pass and preserving shot quality before the closeout. No bonus to an already-set shot. |
| Pull-up control | Planned | Reducing the shot-quality penalty when shooting off the dribble. |
| Drawing fouls | Planned | Converting a legal attacking opportunity into a foul when the defender commits illegal contact; separate from finishing and FT accuracy. |

## Passing, dribbling and creation

| Rating | Status | What it should affect |
| --- | --- | --- |
| Ball handling | Live | Avoiding lost-ball turnovers under pressure. |
| Dribble creation | Planned | Creating separation against an on-ball defender; different from simply keeping control. |
| Passing | Live | Improving created-shot quality and assist credit in the current prototype. |
| Passing vision | Planned | Spotting the open roller, corner or early outlet before that window closes. |
| Passing under pressure | Planned | Safely delivering a pass out of a trap, through a narrow lane or on the move. Keep general Passing as the base execution rating. |
| Off-ball movement | Planned | Timing cuts, relocating into space and giving the ball handler a useful target. |
| Screening | Planned | Timing/angle and legality of screens; effective screen contact may also depend on strength once contact is modelled. |

## Defence

| Rating | Status | What it should affect |
| --- | --- | --- |
| Perimeter defence | Live | Applying ball pressure and contesting outside shots. Later split the mechanics into staying in front and closing out if there is a meaningful distinction in play. |
| Rim protection | Live | Contesting close looks. Track actual blocks separately once the engine produces them as events. |
| Help defence | Planned | Getting into the lane on time without needlessly leaving a shooter unattended. |
| Screen navigation | Planned | Staying with the assignment when going over, under or around a screen. |
| Post defence | Planned | Denying deep catches and holding position against a post attacker; different from arriving as the helper. |
| Hands and anticipation | Planned | Deflections and clean steals against a vulnerable pass or dribble, with failed attempts potentially exposing the defence. |
| Foul discipline | Planned | Contesting or reaching without committing avoidable fouls. No blanket increase to steals or blocks. |

## Rebounding and physical tools

| Rating | Status | What it should affect |
| --- | --- | --- |
| Offensive rebounding | Live | Challenging for and recovering live offensive misses. |
| Defensive rebounding | Live | Challenging for and recovering live defensive misses. |
| Box-out technique | Planned | Establishing position before a rebound; strength alone does not secure the ball. |
| Acceleration | Planned | First-step separation on drives and recovery. |
| Top speed | Planned | Running lanes, chasing breaks and recovering in transition. |
| Lateral quickness | Planned | Staying attached on slides, reacting on switches and recovering on closeouts. |
| Strength | Planned | Holding position on screens, post-ups and box-outs. |
| Vertical leap | Planned | Reach on jumps and competitive recovery of high balls; combine with actual size only when relevant. |
| Stamina | Planned | Rate of fatigue across real playing stints. Fatigue itself is a changing condition, not the rating. |

## Basketball IQ and composure

| Rating | Status | What it should affect |
| --- | --- | --- |
| Offensive decisions | Planned | Choosing a worthwhile shot, pass or drive from the legal options, not adding another shooting bonus. |
| Defensive decisions | Planned | Choosing whether to switch, help, or stay home. Help defence governs execution/recovery after the choice. |
| Composure | Planned | Limiting execution loss when rushed; no guaranteed late-game boost. |

## Do not confuse skills with other data

- **Measurements:** height, wingspan and weight can matter in reach, contact and match-ups when modelled. They are not points or ratings by themselves.
- **Tendencies:** willingness to take a pull-up, attack a closeout, gamble for a steal or crash the glass changes *what a player attempts*, not *how good they are at it*.
- **Roles and position:** Corner Spacer, Lead Creator and Roll Big describe assigned jobs. Formal defensive assignments are still future work. A role should create opportunities, not award a flat power boost.
- **Context:** potential, morale, form, fatigue and injury are separate from permanent abilities. A box score is evidence, not the rating. Avoid applying overall again wherever a specific skill already governs the action.

## Order to implement and prove

1. **Finish the shooting map:** add short paint touch, mid-range and free throws. The prototype records all three outcomes but does not yet give players individual ratings for those actions. Use neutral defaults for legacy players so adding the fields alone does not buff them. Keep older pending matches on their saved engine.
2. **Give defence real match-ups:** separate help, screen navigation and foul discipline after modelling the corresponding opportunities. Start with on-ball defender and rim helper, then add individual fouls, steals and blocks where the event really occurred.
3. **Add physical and decision skills with real game context:** acceleration with drives, speed in transition, strength with legal contact, and stamina once line-up stints actually track workload. Show the ratings on player and scouting screens only after their mechanics are working.

Check each skill using many identical seeded fixtures with the same players, roles and minutes. Raise only one rating and check the intended outcome per opportunity: for example, better free throws should increase makes per attempt, not trips to the line; better mid-range should not make corner threes more accurate. Verify scoring and box-score totals, legacy half-time saves, and no pressure to pick players by overall alone.
