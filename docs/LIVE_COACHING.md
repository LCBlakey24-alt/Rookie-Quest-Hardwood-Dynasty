# Live coaching prototype

On Match Day, choose **Coach Live**. This is a second way to manage the fixture, alongside the existing half-time route and Quick Sim. It also appears in Playoffs when your club is playing the active stage.

1. Tip off, or advance a single game-clock minute. The score updates and the play-by-play shows actual simulated field goals, free throws, turnovers and rebounds from that minute.
2. Play pauses at every ten-minute quarter break. Pause during a quarter to change the five on court, return lineup decisions to automatic rotation, or change Pace, Offence, Defence or Rebounding.
3. Those changes only affect possessions subsequently simulated. Nothing is precomputed and revealed as a replay. Live tactics do not overwrite the franchise's saved plan. Score and minutes from every quarter roll into the existing box score, results and staff report. Tied regulation proceeds to playable five-minute overtime periods.
4. Reload or import a saved live match to resume paused with its clock, RNG, lineup, tactics and completed play-by-play intact. Coaching results record the quarter scores. No platform-specific controller/console validation yet.

The prototype batches plays into one-minute windows, not separate play clocks or graphical animations. It retains the existing possession model. Live rotation uses whole minutes; post-game condition is based on those minutes (capped at 40 by the current regulation workload model).

## Basket-by-basket playback

The engine still resolves one minute at a time using the original possession schedule. Normal and Slow display the resulting events in order, moving the appropriate score only on scoring events. Fast and reduced motion show a resolved minute immediately. Pausing flushes the already-played minute and stops before any new simulation; a reload restores that same committed boundary. Slot changes and tactics are noted on the first minute they apply, not on every edit or automatic substitution.

At full time, View Results saves the fixture once. Results has a quarter picker for the newest completed Coach Live match in the current season, including if you have quick-simmed a newer game. Keep one full event timeline per active season; the previous result retains its quarter scores and box score after another live game, and season history remains compact.

Comparison against the preceding draft: all 60 seeded Coach Live results, game statistics and 117,200 total random draws were unchanged, ignoring the new replay-only field.
