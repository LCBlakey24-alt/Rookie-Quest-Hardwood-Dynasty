# Hardwood Dynasty: skill combinations for scouts and GMs

This is a proposed scouting and match design, not a set of new active ratings. Companion to [on-court skills](ON_COURT_SKILL_CATALOGUE.md). Use short fit labels with reasons rather than permanent badges or hidden stat bonuses.

## The combinations to scout

| Scout label | Key skill pair | How the skills connect | Evidence to show, once tracked |
| --- | --- | --- | --- |
| **Foul-line threat** | Drawing fouls + free throws | One creates trips; the other converts the shots. A player can draw lots of fouls and still leave points at the line. | Foul trips per eligible attack, FTM/FTA, points from the line. No individual foul-drawing rating yet. |
| **Quick-release spacer** | Catch-and-shoot footwork + corner three **or** above-the-break three | Footwork gets the shot off before the closeout. The correct zone rating governs conversion. A catch-and-shoot player need not be good in both zones. | Catch-and-shoot 3PM/3PA by zone, with shot type and contest recorded. Currently zones exist, not the catch-and-shoot classification. |
| **Transition three threat** | Top speed + relevant three-point rating for a lane runner; pull-up control + above-the-break three for a self-creator | A fast wing gets into a passing lane ahead of the defence. A ball handler uses different mechanics to pull up before it is set. Don't give every fast shooter both jobs. | Transition catch-and-shoot and pull-up 3PM/3PA recorded separately; compare normal three-point attempts as well. |
| **Break starter** | Defensive rebounding + passing vision | Securing the board starts the chance. Recognising the outlet gets the ball to a runner before the defence recovers. Passing execution still matters on the actual pass. | Rebounds followed by an attempted and completed outlet, and transition chances from those outlets. Not every rebound or assist counts. |
| **Self-created scorer** | Dribble creation + pull-up control | One gets separation; the other carries that advantage into a controlled shot. Zone skill remains the base accuracy. | Self-created attempts, contest and makes by zone. Do not mistake a high shot volume for quality. |
| **Press release valve** | Ball handling + passing under pressure | Keep the ball long enough to find an exit and deliver it safely. | Successful exits versus recorded traps/presses and turnovers per pressured touch. Currently only more general handler chances are reported. |
| **Backdoor finisher** | Off-ball movement + rim finishing | Time a cut to receive the pass behind the defence; then convert the rim attempt. | Completed cuts and rim makes/attempts after cuts. |
| **Pick-and-roll outlet** | Screening + short paint touch | Set an effective screen, then provide a scoring option on a short roll when the defence takes away the rim. | Advantage-creating screens and short-roll paint makes/attempts. |
| **Low-foul rim anchor** | Rim protection + foul discipline | Contest close shots without gifting free throws. | Opponent close-shot makes/attempts on tracked contests and fouls per contest. Blocks alone are not enough. |
| **Possession closer** | Box-out technique + defensive rebounding | Win early position, then gather the live miss. | Recoveries per contested defensive-board chance and effective box-outs. |
| **Switch defender** | Lateral quickness + screen navigation | Handle the change of direction and stay attached through the screening action. | Drives kept in front and results on tracked screen possessions. |

## Two-player fits

- **Rebounder/outlet passer + lane-running three-point shooter.** One starts the fast break, the other converts it. Compare before and after changing the **other** player in the lineup.
- **Drive-and-kick creator + catch-and-shoot wing.** Pressure the paint, find the corner, then convert with space; a good shooter won't receive these looks if nobody creates them.
- **Pick-and-roll creator + screen-and-roll big.** The creator reads the defender or passes accurately on the move; the big makes the screen useful and gives them a credible finishing option. Report who created the advantage, not just the assist.
- **Ball pressure guard + disciplined rim protector.** The guard can steer the drive towards help; the big is only valuable on possessions where that help can arrive without gifting fouls or an open shooter.

## How this should work in the engine and scouting screen

1. **Create the opportunity, then resolve it.** Form a foul, pass, cut or open look first; then resolve the shot with the relevant ability, contest and context. Never apply a separate multiplier just for having the pair. Example: ten fouls that each award two shots give twenty free throws. At 80% that is sixteen expected points; the shooting rating must not create more fouls, and the drawing rating must not improve the 80%.
2. **Separate fit from proof.** The scouting card can say “projects as a quick-release corner spacer” and show both ratings, role and context. Add a separate evidence line once the engine records the relevant opportunities, with makes/attempts and the sample size. Use “not tracked” or “small sample” where appropriate, not a made-up rate. Current ratings are not observed percentages.
3. **Treat the weaker skill as a bottleneck.** A player at 90 drawing fouls and 55 from the line is a frequent foul drawer, not a complete foul-line threat. A 55/90 player is a good foul shooter who rarely earns trips. Show which part of the combination is missing; don't average either into the same fit label. Exact cut-offs can be tuned after simulations.
4. **Use role and lineup context.** A quick-release shooter in a stagnant lineup might see few useful chances. A fast-break fit only applies when the team gets a transition chance; an above-the-break three at the end of a set does not count.
5. **Test two ratings independently.** Use four cases: neither high, first only, second only, both. Keep opponent, rotation, instructions and seeds matched. The first rating should shift opportunity or contest as designed, the second should shift conversion on comparable looks, and unrelated actions should not get a direct bonus. Add a separate lineup swap for two-player fits.

## What I would build first

**Foul-line threat**. Individual free-throw conversion is already live. Add a player ability to earn a foul on eligible drives/paint attacks, paired with defender discipline to avoid confusing attack volume with skill. Start by retaining the current two-shot abstraction and recording eligible attacks, foul trips and actual FTM/FTA. Test that raising free throws still doesn't change trips, and that raising foul drawing doesn't directly change FT accuracy. Preserve pending matches on their original engine. Catch-and-shoot comes next, then transition shot classification. All three fit labels remain roadmap items until the supporting actions exist.
