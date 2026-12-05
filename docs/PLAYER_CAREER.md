# Hardwood Dynasty: two ways to play the same basketball world

**Manager Mode first.** Build a detailed basketball club sim: roster and starting five, minutes, tactics, scouting, recruitment, contracts, staff, player development and a season worth managing. First prove the loop: pick a lineup → see a credible matchup estimate → play a fixture → read a consistent box score → adjust your plan. Leave Ringmaster and the studio hub out of this workstream.

**Player Career next.** A text-first story from one player's perspective. Same fictional clubs, calendar, ratings and match engine; separate player save, interface and decisions. No video is required. Keep messages, social choices and training optional to read quickly, but make the good decisions matter on court.

## First playable player chapter: The Trial Week
- Monday: a coach texts an invitation to trial. Pick a position and set one personal goal.
- Before the trial: choose where to spend a limited time slot on a generated neighbourhood map: the club gym, community court or home. Show travel time and the reason to go; don't require free-roaming 3D.
- Training: one short, keyboard- and touch-friendly drill. Read the defence and choose pass, drive or shoot. Give feedback; use the result to affect a relevant skill or coach trust. Offer an untimed text alternative with the same progression.
- Social: choose whether to help a rival teammate after practice or spend the slot on your own preparation. Write a different follow-up text and carry the result into selection.
- Saturday: simulate a trial game. Tell the player why they were offered a roster place, another trial, or a development route. A setback opens a path, rather than deleting the save.

## How to add chapters without selling another game

Make chapter content data-driven. Stable chapter, character, event and location IDs let the game attach new content to an existing save. Store completed chapters, relationship and story flags, active objectives, calendar day and the map seed in a versioned career save. Build the setting around authored locations placed on a seed-generated map so the story never depends on a missing building. Keep the same player and history when new chapters arrive; do not force a fresh career. Treat chapter content, simulation rules and saved state as separate pieces.

First extension test: finish Trial Week, add a small second chapter, then prove the old save unlocks it with the same map, coach relationship and decisions. Expand beyond one week only after someone plays twice and takes a different route because the first choice mattered.
