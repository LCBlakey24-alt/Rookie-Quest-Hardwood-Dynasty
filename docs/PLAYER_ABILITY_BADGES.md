# Specialist player badges (initial GM career implementation)

Four fictional basketball specialties can be earned in a managed club career. Open Roster → player → Badges. The card describes the specific performance target, required completed training improvement, progress and contextual effect.

| Badge | Actual match evidence | Required training gain (at least one relevant skill) | Match benefit |
|---|---|---|---|
| Spot-up Shooter | 12 assisted three-pointers made | Corner or above-the-break three | +1.5 percentage points on a three after a pass |
| Shot Creator | 15 self-created mid-range/three-point makes | Handling, mid-range or above-the-break three | +1.5 pp on a self-created jumper |
| Posterizer | 5 made contact dunks | Contact dunk, vertical leap or strength | +1.5 pp on a contact dunk already selected; no override of physical reach |
| Rim Protector | 10 recorded blocks | Rim protection or vertical leap | −1.5 pp to a close-range shot when this player contests |

A training assignment alone never unlocks a badge: a real skill gain from established training/camps is necessary. The engine records the actual qualifying events (not guesses from PTS or shot location), combines their counts over periods, and the managed club awards them once on final fixture settlement. Match counts carry between seasons and through the normal player record; the seasonal fixture ledger prevents duplicate awards. Badges use existing skills instead of changing overall, potential or established ratings.

New fixtures use possession engine version 8. Version 7 and earlier retain the prior behavior, including existing paused games. The only gameplay effect is a context-specific shot probability change; the three offensive effects cannot stack, and a rim protector can offset one. No new random draws; no changes to coaching/academy training logic or league scheduling.

This first slice progresses the managed club's players, with both Quick Sim and live match results. Off-screen AI-controlled clubs and the experimental shared-world server do not yet earn badges in their own simulations. They may use already-earned badges when such a player moves clubs. Next work: rival training and progression, scouting-visible badge knowledge based on verified reports, more specialist badges and balancing across league types. No external profile reveals hidden badges.
