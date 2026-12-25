# Postseason balance audit — Hardwood Champions #219

Baseline: 5a56f9a22c64dbdc27252cb6aeddc4764dfef40d. Synthetic stock/fictional data only. No changes to rules, old saves, deployments or recording. 1540376 differs from this head only in a CI workflow.

## Source findings

- `src/game/playoffs.ts` and `src/game/seasonProgress.ts`: British top eight, seeded 1–8 / 4–5 / 2–7 / 3–6. Every round is one game, not a best-of series. Later home slots follow the bracket. Already disclosed in `docs/PRODUCT_SPEC.md` as a fictional rule with real hosting unverified.
- `src/game/nablPostseason.ts`: North American two-step Play-In, then first to four wins and host sequence 2–2–1–1–1. Finals home assignment uses regular record/head-to-head, not simply conference seed. `europePostseason.ts`, `nationalPostseason.ts` and `iberianPromotion.ts` express formats separately.
- `src/App.tsx`: managed tactics only on the managed side; CPU opponents use common `defaultTactics`. Shared league difficulty is separate (`sharedLeagueWorld.ts`) and not applied in offline GM. Role selection, fatigue/fitness, roster and player skills still matter. Win odds in `winProbability.ts` are forecasts, not the result selector; actual play uses possession probabilities, pace, rotations, stamina, match-night form and hallmarks.
- `App.tsx` builds the postseason bracket from settled records, shares the seeded stream with quick and live simulation, guards the sim action with a lock, and saves the stream draw index and pending game. `managedMatch.ts` rejects a pending game that is already present in settled results. A non-user playoff game's fixture metadata is recorded for modern formats; legacy BSBL consumes a unique oriented matchup per bracket.
- Real issue (verify effect before tuning odds): the fixture-day map, training windows and rest lookups are regular-season-only. Applying those same lookups to postseason gives no date. The AI discards saved load/form, freezes some pending injury recovery and doesn't record postseason workload, while the managed club keeps condition and generic weekly prep. Fix by introducing a stable rules-versioned postseason calendar for new careers (explicit first date, series spacing, travel/rest and predictable recovery) and routing both match modes, workload, injury recovery and calendar through it. Starting a new method after import of an old mid-postseason season should not retcon completed dates or injuries. This repair needs product agreement on each league's fictional spacing and should not invent a seed bonus.
- `playerAttributes.ts` derives an existing Clutch number, but there is no consumer of that number in the simulation. Do not advertise it as already effective. `playerBadges.ts` supports bounded, fixture-idempotent evidence/small mechanical bonuses and is a good modeling precedent.

## Playoff specialties design

Use a versioned context with two separate concepts: playoff game (rules/stage context) and clutch trip (last two minutes of regulation or OT, pre-trip margin within five). A player can be a pressure organiser, closer, or defensive stopper, not simply above-average in every playoff minute. Pair each with an opportunity-dependent behavior: pressure organiser reads doubles and protects possession; late closer improves their existing good shot only; stopper contests without fouling. No added random draw, seed-dependent power, scripted comebacks, or late fantasy boosts. Bound effects in probability points and calibrate on paired seeded repeated simulations, close-game quality and win distributions. Display credible samples with makes/attempts and comparable expected outcomes; distinguish true trait (hidden until sufficiently scouted), observed record and staff opinion. Bookkeeping uses fixture ID + season to prevent duplication. Pass the version/context through both Coach Live and Quick Sim, persist it with a pending fixture; old saved fixtures keep their original engine. Test home/away role symmetry, regular/postseason clock parity, threshold boundaries, foul-outs, reload/settle once, competition rule differences and robust sample sizes.

## Privacy-preserving optional measurement

Start with synthetic QA and an optional local/export-only diagnostic. If remote reporting is ever wanted, disabled by default, clearly explained, separate consent with opt-out, aggregate counters only. Counter dimensions: build/engine version, competition rules family, neutral/home/away, series length, seed band (1–2/3–6/7–8), pregame strength-gap band, count of matches/series/wins. Do not send user, save or player IDs, names, IP-linked analytics, timestamps, raw fixtures, seed values, play-by-play, chat or device identifiers. Bucket/suppress very small cells, use coarse release windows, collect no live metrics before consent and retention/deletion decisions. Samples from successive years in one save are not independent, so compare multiple independent careers or cluster estimates.

## Controlled match benchmark

30 seeded independent streams per comparison. Both teams cloned from one fictional stock roster profile; IDs differ (some generated skills and athletic makeup are ID-derived), then one side's OVR alone raised by +4 or +8. These are directional checks, not a precise probability for any particular title run.

| OVR gap | Lower OVR wins, away BSBL one-off | Lower OVR wins, neutral BSBL one-off | Lower OVR wins, NABL-style best of seven |
|---|---:|---:|---:|
| +4 | 5/30 | 14/30 | 8/30 |
| +8 | 6/30 | 5/30 | 0/30 |

No systematic preference for the lower seed established. One-off results are noisy; 0/30 is not evidence of impossible upsets. Public build and the user's save were not inspected. Source-level workload reproduction (a fictional AI player): known 80 fatigue/55 form → 78/57 with one clear date, but undated entry reads the base form of 70 and no historical fatigue. This is a real model discontinuity, not proof that it caused the reported consecutive titles.

Exact candidate verification: 32 of 32 checks in `node --test test/nabl.test.mjs test/national-formats.test.mjs test/competition-rules.test.mjs`, including play-in recording, best-of-seven bracket progression, repeated fixture IDs, saved halftime parity, Quick Sim and Coach Live.

## Local result-balance comparison (candidate, 25 December)

Analytics now offers a separate Result balance tab with observed, current-season regular and playoff counts, total scoring, close games, blowouts, non-neutral home wins, neutral games and recorded-forecast upset rates. An upset uses an actual, non-even recorded pregame forecast; no forecast is invented for legacy records. The export is user-initiated JSON containing aggregate counts only and never automatically sent. There is no remote reporting, saved-player profiling, or seed manipulation; future cross-save/series analytics would need explicit privacy controls and sufficient sample sizes. Existing analytics are separated into selectable pages; longer detail sections retain natural reflow.
