# Live match playback and tactical familiarity

**Highlights** plays selected moments by default. **Every play** shows the full sequence. Slow, Medium and Fast change the length of each movement and the time spent showing its outcome. Pausing or changing speed keeps your place within the play. Reduced motion groups events by simulated minute. The game pauses at each period break under the competition’s clock rules. Both coverage and speed are local preferences. They leave the simulation, full replay and career save unchanged.

At a break, or after pausing mid-quarter, lineups and instructions can be changed for the next simulated minute. The opening plan and the assigned coach's preferred set play are treated as familiar. New instructions applied outside that plan raise separate, short-lived attack and defence adjustment costs; multiple changes can stack to six minutes, and switching back to the opening plan clears that side's cost. The cost uses the match engine's existing shot-quality preparation input, with a maximum swing of 2.88 percentage points on a field-goal chance, before chance limits. It does not change underlying player ratings or club tactics. Choosing and then cancelling an edit before resumption has no effect. Existing paused games without the adjustment field keep their previous rules through completion.

See [Coach Live](LIVE_COACHING.md) for the 3D and flat tactical courts, substitution controls and recorded plays.

## The 3D court and future key moments

The 3D court is built on the candidate branch only. It replays recorded possessions and reads its timing from the flat court underneath, so speed, pausing and replays work the same on both. The rules it was built to, which still apply to anything added to it: use the existing game feed and telemetry; add spatial data before depicting movement the sim did not record. Offer a neutral “Key possession” cue, not a leaked outcome. Any tactical interpretation or advice still comes from the named coaching staff the GM actually asks or assigns, not an omniscient game overlay. Keep the text view and speed controls available independently of any 3D renderer.
