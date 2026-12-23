# Featured set plays and coaching styles

From **Tactics → Featured set play**, select Corner Kickout, High Pick-and-Roll or Early Outlet. This is a standing preference alongside the existing starter, minutes and individual role controls, not a promise to run one scripted path every trip. **No set play** keeps the previous approach. In a new Coach Live game, pause between minutes and choose a play or change the five; it applies to future possessions in that match only. Quick Sim uses the pre-match choice. Pending games with no coach snapshot retain their original live controls.

- **Corner Kickout:** favours a Lead Creator with the ball, a Corner Spacer as the shooter, and corner threes.
- **High Pick-and-Roll:** uses the creator, looks for a Roll Big, and shifts looks to the rim and short paint.
- **Early Outlet:** uses a Lead Creator and looks to outlet to a guard or wing for a rim look or above-the-break three.

The appointed lineup coach’s style is separate from GM control or delegation. The coach’s details are captured when the match starts. Their preferred play helps only when the correct passer and a different suitable receiver connect for an intended shot. Tactical knowledge determines the size of this adjustment. Other outcomes and player ratings get no general bonus. The Tactics preview checks planned minutes and health; it is not a guarantee that both players share the floor. Coach Live uses the actual current five. Naming your own defensive matchups and teaching a play through repetition are future features.

## Postgame report

Results → **What each set produced** groups possessions by the active plan, including no set play. It shows total possessions, points, points per possession, turnovers, field-goal attempts in the plan's target areas, and attempts that actually received a matching coach/role execution edge. The setting makes its own actions more likely and does not guarantee one, so these rows do not imply every possession ran the named action.

Offensive rebounds extend the same possession. Free throws contribute points but not field-goal attempts. The synthetic overtime deciding basket is reported separately when present. A live plan change starts a new bucket at the next possession window. Old results and fixtures that were already underway before this report remain untracked. A small sample is labelled rather than used to rank plays. The report is observational and does not affect RNG, tactical settings or saved career archives.

## Shared-floor fit in Coach Live

Before advancing a minute, the Tactics panel identifies an eligible handler and a distinct receiver already in the selected five, or tells you when no pair fits. The postgame report counts how often at least one matching pair was available on possessions with the set active. It separately reports target attempts while a pair was available. This does not identify how often a particular pair exchanged a pass; see the coach-fit shot count for attempts where the active roles and coach preference actually contributed.

A low shared-floor count suggests reviewing substitutions before dropping the set. If eligible pairs were regularly available but the team still missed the intended shot areas, try a different receiver or play. Small samples are labelled. Quick Sim and older Coach Live games do not claim shared-floor data, and recording it does not change match outcomes.

## What the players actually run

*Status: implemented locally and tested on this branch. Not yet verified in a release candidate or live.*

From possession engine 7, every trip with a known five on each side runs one of seventeen real actions, held as plain data in `src/game/courtActions.ts`: high and side pick-and-roll, pick-and-pop, dribble hand-off, give-and-go, pin-down, flare screen, backdoor cut, post-up with a split cut, isolation, drive and kick, horns, fast break with a trailer, second chance, overload and high-post flash against a zone, and a press break. Each says where five roles start (lead, big, wing, corner and link), who cuts, screens and passes and when, what the lead or the reader looks for, and four to seven ways out.

The engine picks an action that suits the five on the floor, the tactics, the featured set play, the defence and how the ball was won. High Pick-and-Roll favours the two pick-and-rolls and horns, Corner Kickout favours drive and kick and the others that end in a corner, and Early Outlet favours the break. It never replaces the odds the match already had: shot zones, tactics, coaching fit and player ratings still decide who shoots, from where and whether it goes in.

### Basketball IQ

`basketballIq` decides how well five players read it, in `src/game/courtReads.ts`:

- **Seeing it.** The defence does one thing: drops, switches, hedges, goes under, tags the roller, overplays a pass, and so on. A clever ball handler sees it and takes the way out that beats it. Others miss it and take the first look anyway, which is a harder shot.
- **Making something up.** When the first idea is gone, a clever player rejects the screen, cuts backdoor, moves for the kick-out or gives one more pass. Those are marked as improvised.
- **Stalling.** A play can break down late in the clock. Then one player has to make a shot. Low IQ makes this more common.
- **Defending it.** Clever defenders switch, tag and recover in time. Others arrive late, and the shot is more open.

The recording keeps what happened as facts: the action, who had which role, who guarded whom, what the defence did, whether it was seen, which way out was taken, and whether the help came in time (`CourtAction.play`). These fields are optional. Older recordings have none, an unusable one is ignored, and careers and matches already under way keep the engine they started with.

### On the court

`src/game/courtScript.ts` walks all ten players and the ball through the recorded action in real seconds: the trip up the floor, the ball movement the match recorded, the action, the shot from its recorded spot, and the box-out. Players run at human speeds, screens are stood still for, defenders stay between their player and the ring, and after a basket somebody takes the ball out of the net and throws it in from behind the line. The exact paths are drawn, not recorded: the match knows the action, the roles, the read and the result, not where every foot went.

A recording from an older engine has no actions to show, and the court draws a likely route for it as it always did.
