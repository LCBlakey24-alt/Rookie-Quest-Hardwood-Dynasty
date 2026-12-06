# Post-game coach's report

Results shows the managed team's perspective, including on the road and in overtime. The points contributed by twos, threes and free throws reconcile to the final margin. The leading scoring margin is an explanation of **where the score separated**, not a counterfactual claim about what caused it. The report also gives the recorded half-time/second-half scores, five shot zones, and two possession measures: turnovers per handling chance and offensive rebounds per available rebound. A handling chance is an engine event, not an official possession count.

One next-game suggestion is chosen only when a stat clears minimum opportunities and a meaningful single-game gap. It can point to ball handling, defensive rebounding, perimeter defence or rim protection, with a follow-up measurement. When evidence is weak, keep the current plan and collect more games. Review Tactics opens the existing screen without changing anything. Partial or inconsistent older saves do not receive an invented breakdown.

Verified: 50 automated tests, lint, build, 80 seeded score reconciliations (including overtime), desktop game play, read-only Tactics navigation, 720p TV, and an older save with no complete shot data. This change does not modify the match engine or how saves are written.

## Staff report lead

Use **Staff → Post-game report lead**. Choose anyone currently employed, regardless of title; Mara is the default, and no lead gives the same match facts without staff advice. Data Analysis 72+ adds a shot-volume versus accuracy read when the sample is large enough. Game Planning 75+ adds the qualified tactical recommendation. Communication 75+ turns that recommendation into a clearer follow-up check. These are report capabilities, not simulation bonuses or a claim of causation.

Mara can advise a change using her tactical knowledge. Finn can explain the numbers without prescribing the lineup. Staff and their scores are captured with each result from the prepared routine; changing the lead later doesn't rewrite a completed report. A released analyst falls back to Mara for future matches. Older results keep the standard unattributed report. Season archives still use their existing compact career summaries.

Verified same-seed coach, analyst and facts-only runs share identical results and scoring tables. Browser tests covered appointment, half-time reload, staff release and historical attribution. All 53 tests, lint and production build passed.
