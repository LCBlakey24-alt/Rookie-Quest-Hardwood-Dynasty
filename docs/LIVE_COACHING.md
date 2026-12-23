# Coach Live

Choose **Coach Live** on match day or for an eligible playoff fixture. Pick **Tip Off** for continuous play or **Play Next Minute** for one game-clock minute. The game stops at each period break under the competition's clock rules. A tie at the end of regulation leads to playable five-minute overtime periods.

## Choose which plays to watch

**Highlights** is the default above the court. It shows three-pointers, assisted finishes at the rim, scores that tie the game or change the lead, steals, blocks and substitutions. In the final regulation period and overtime, it also includes baskets and made free throws that leave either side within five points or take them out of that range.

Choose **Every play** to see every recorded play, one after another, without the time in between.

Choose **Full match** to watch it as it would be played. The clock runs, both sides go up and down the floor, and misses, rebounds, turnovers and free throws all take their time. A ten-minute quarter takes about ten minutes of clock, plus the stoppages. The scoreboard and the commentary show the running time, with tenths in the last ten seconds of a period. Until the ball leaves a hand, the court says only which side has it, not who will shoot or from where.

Switching coverage keeps the current play and takes effect on the next one. The browser remembers your preference. Skipped possessions still count towards the score and stats. You can follow the full commentary below the court or tick **Key plays only** to filter that list separately.

## Choose a court and a camera

Before tip-off, pick the **3D match** or the **2D court**, and the **Full match**, **Every play** or **Highlights**. The screen says roughly how long each takes. **2D** and **3D** above the court change the view at any time without losing your place in the play. The 3D match opens by itself only on a computer with a graphics card and with reduced motion off. If it runs too slowly, or cannot start, the 2D court takes over and says so. Your own choice is remembered on this device and is not overruled for slowness. Both show the same recorded plays at the same moment.

The camera list has **Sideline**, **Corner** and **Overhead** on both courts, and **Courtside** and **Under the basket** in 3D. On the 2D court the two close cameras show the sideline, and your choice returns with 3D. **Follow ball** brings any camera closer and keeps it on the ball.

## Read the court

On the 2D court, circles are the home side and squares are the visitors. Markers use the match kits. In the 3D match, players wear them, and a ring and a name tag mark the featured player. The highlighted player is featured beside the floor. Use **Follow ball** to zoom in, or toggle it off for the full court. Reduced motion groups the commentary by minute and shows static positions.

The score and commentary reveal the outcome after the action finishes. A short dissolve leads into the next attack when the footage skips ahead or players would otherwise run through each other. The simulation records the players involved, their lineups, the score and the shot spot or zone when available. Movement, ball flight and off-ball spacing illustrate those events. The game does not measure exact trajectories or player locations. A free-throw trip has a single illustration with the actual number made and attempted in the commentary.

## Make a substitution

1. Before tip-off or while paused at a minute boundary, choose **Make substitution**. During a partially displayed minute, choose **Finish this minute** first. The existing lineup editor also remains available.
2. Select a player to take off and a replacement. Check position, minutes, fouls and fatigue. The drawer uses the match engine's eligibility checks, including workload limits. You can cancel without changing the rotation.
3. Choose **Confirm substitution**. The manual five takes effect next minute. **Restore auto** returns the choice to the coach. In-game changes leave your franchise plan intact.

## Watch a replay

**Instant replay** pauses the match. It opens on the last few revealed plays, or on the most recent play in reduced motion. Seek with the timeline, step through individual plays, filter by highlights, period or scoring plays, and switch between half, normal and double speed. On a controller, press A to edit the timeline, use the D-pad to move, then press A to confirm or B to undo. Closing the replay leaves the match paused. Completed highlight reels include the closing score. If a company has bought the club's replays, its card opens each one.

The engine resolves a minute at a time. Playback speed and replay controls never advance the simulation themselves. A reload restores the last committed minute, including its full commentary, score, lineup, tactics and random state.

**View Results** saves the fixture once. Results keeps the newest completed Coach Live replay in the active season, even after a newer Quick Sim. The GM office's **Club TV** also offers the recording when its featured match has one. Earlier games retain summary statistics. Quick Sim does not record a court replay. Existing text-only replays still work, and a resumed older live save can start recording new plays without inventing earlier action.

## Local checks

Run `npm test` for the simulation, save and build checks. With the game running at `GAME_URL`, run `python test/browser/tactical_court.py`, `python test/browser/court_3d.py` and `python test/browser/live_scoreboard.py` using Playwright and Chromium. The controller scenario uses simulated input. Physical controllers and consoles still need device testing.
