# Live match playback and tactical familiarity

Slow, Medium and Fast are presentation settings. Each displays the same possession events in order, at a different rate, with a shorter visible game clock countdown between events. Reduced motion groups the same events by simulated minute at different rates instead. The game pauses at each period break under the competition’s clock rules. The browser remembers the speed separately from the match engine and save file. Key plays only filters the feed without discarding the full replay.

At a break, or after pausing mid-quarter, lineups and instructions can be changed for the next simulated minute. The opening plan and the assigned coach's preferred set play are treated as familiar. New instructions applied outside that plan raise separate, short-lived attack and defence adjustment costs; multiple changes can stack to six minutes, and switching back to the opening plan clears that side's cost. The cost uses the match engine's existing shot-quality preparation input, with a maximum swing of 2.88 percentage points on a field-goal chance, before chance limits. It does not change underlying player ratings or club tactics. Choosing and then cancelling an edit before resumption has no effect. Existing paused games without the adjustment field keep their previous rules through completion.

See [Coach Live](LIVE_COACHING.md) for the illustrated 2D tactical court, substitution controls and recorded plays.

## Future 3D key moments

Begin with replaying real recorded possessions, e.g. a corner kickout or a defender forcing a player onto their weaker hand. Use the existing game feed and telemetry; add spatial data before depicting movement the sim did not record. Offer a neutral “Key possession” cue, not a leaked outcome. Any tactical interpretation or advice still comes from the named coaching staff the GM actually asks or assigns, not an omniscient game overlay. Keep the text view and speed controls available independently of any 3D renderer.
