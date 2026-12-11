# Hardwood Dynasty: GM Mode and two player careers

**GM Mode remains the release priority.** Prove one complete season, offseason and save/reload across selectable clubs before starting player modes. Neither player career is playable by implication.

| Mode | What the player controls | What makes it different |
| --- | --- | --- |
| GM Mode | Club operations, roster, staff, training and tactics | You run the organisation. |
| My Career | One created player's development, relationships, career moves and selected on-court decisions | Open-ended and replayable. Pick an entry route; follow offers, minutes, injuries, trades, cuts, recovery and retirement. No scripted success or mandatory ending. Losing a place opens another route. |
| Story Career | One created player's actions within a particular authored storyline | Recurring characters, remembered choices and branching chapters. A veteran who defended you early might later compete for your starting place. Chapters change circumstances, not match results behind the scenes. |

## Build sequence

1. **My Career first:** one playable month with two viable routes. Set position and goals, manage a weekly calendar, train, answer coach messages, make a few key possession decisions, and see the consequences in selection or offers. Prove a recovery path if you miss the team, and save/reload through both routes.
2. **Story Career second:** reuse those systems for one authored Trial Week, with a recurring coach and teammate, two genuinely different paths and a later callback. Test upgrading a completed Chapter 1 save to unlock Chapter 2 without resetting the player or their history.
3. **Shared systems:** use the same fictional world, calendar, game engine, ratings, contracts, injuries and progression. Keep the player interface, abilities and authority separate from GM Mode. Text, messages and decisions first; maps are for useful locations, not required 3D roaming. A timing-based shot meter or training drill can come later; provide an untimed alternative and do not block progression on motor skill.

## First playable player chapter: The Trial Week
- Monday: a coach texts an invitation to trial. Pick a position and set one personal goal.
- Before the trial: choose where to spend a limited time slot on a generated neighbourhood map: the club gym, community court or home. Show travel time and the reason to go; don't require free-roaming 3D.
- Training: one short, keyboard- and touch-friendly drill. Read the defence and choose pass, drive or shoot. Give feedback; use the result to affect a relevant skill or coach trust. Offer an untimed text alternative with the same progression.
- Social: choose whether to help a rival teammate after practice or spend the slot on your own preparation. Write a different follow-up text and carry the result into selection.
- Saturday: simulate a trial game. Tell the player why they were offered a roster place, another trial, or a development route. A setback opens a path, rather than deleting the save.

## How to add chapters without selling another game

Make chapter content data-driven. Stable chapter, character, event and location IDs let the game attach new content to an existing save. Store completed chapters, relationship and story flags, active objectives, calendar day and the map seed in a versioned career save. Build the setting around authored locations placed on a seed-generated map so the story never depends on a missing building. Keep the same player and history when new chapters arrive; do not force a fresh career. Treat chapter content, simulation rules and saved state as separate pieces.

First Story Career extension test: finish Trial Week, add a small second chapter, then prove the old save unlocks it with the same map, coach relationship and decisions. Expand beyond one week only after someone plays twice and takes a different route because the first choice mattered.
