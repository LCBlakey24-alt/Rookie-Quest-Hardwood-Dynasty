# Post-game opponent shot quality

In Results → Where the margin came from, a report lead with Data Analysis 72+ compares the opponent's actual three-point makes with the simulator's expected makes. The box score is the same for every lead, including no lead. Game Planning 75+ can turn a clear finding into a suggestion, not an automatic tactic change.

The expected number is the sum of the individual make probabilities already used by the possession engine, not a league average or a measurement of defender distance. It's influenced by the shooter, assigned defence, shot zone and other matchup conditions; one game doesn't establish which factor caused the result. Turning tracking on doesn't change the random stream or any other game output.

- At least 16 opponent threes and complete coverage of both three-point zones are required.
- At 45% expected accuracy or above, the model rated the looks highly. A qualified lead can suggest testing a stronger perimeter defender while monitoring expected three-point accuracy.
- At 40% expected accuracy or below, making at least three extra threes and beating the expectation by at least 12 percentage points suggests watching before changing the rotation.
- Other results show the comparison without a new rotation recommendation. Clear handling, rebounding or interior findings still take priority.
- Example: 12/24 with 8.0 expected calls for watching; 12/24 with 11.0 expected can justify a test. The 36 points from three are identical.

Only managed fixtures collect extra evidence in the career. The game records a sum and coverage count per recorded field-goal zone, not an event log. It leaves out free throws and the synthetic overtime tie-break basket. Older completed results keep their existing report, and an older paused match only gains a shot quality read if every relevant attempt is covered after finishing. New paused and completed saves retain the evidence with the existing format.
