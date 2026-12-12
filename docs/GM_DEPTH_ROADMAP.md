# Hardwood Dynasty: GM depth roadmap

## What currently works

The desktop GM prototype supports a season and playoff loop, contracts and free agents, staff responsibility, player profiles, live coaching and season rollover. Weekly practice changes form, morale, fatigue and match preparation. Playing minutes contribute to a general OVR progress meter. Rollover applies age effects, retires players, renews the market and opens a new season. These are not individual training, owned youth teams or a playable camp phase. The two dribble ratings already affect left/right tendencies under pressure; they do not describe a shooting hand.

## Priority order

1. **Targeted player development.** Create a stored rating change independent of OVR and a small dated record of the training that caused it. First test weak-hand handle, then catch-and-shoot threes or free throws. Weekly focused sessions and camps should share this path so they affect the exact same inputs that the live match uses. Respect age, workload, coaching and rating caps. Don’t silently improve unrelated attributes.
2. **Playable offseason.** Before rollover, choose one player's camp or rest in a short, finite window. First prototype: the same tough decisions (use a camp place, skip other training, or recover) without a pretend transfer-budget debit. Add a priced option only once a persistent development budget and transaction ledger can back it. Record player, dates, focus, completed workload and observed change; record zero gain honestly where appropriate. Retention/injury eligibility must be checked before assigning and on rollover. Add staff delegation only after the manual path works.
3. **Recruitment and long-save AI.** Give prospects dated, named scout reports with uncertainty rather than automatic recommendations. Give rivals real squad building, development, recruiting and contract decisions; ensure departed players, rookies, promotions and retirements keep stable identities. Then add owned academies, youth budget, promotions, reserve minutes and loans. The existing prospect class is not an academy.
4. **Tactical and league depth.** Broaden practiced sets and defensive assignments; calibrate live versus Quick Sim under equivalent tactics; then build country-specific league rules, GM mobility and a real club economy for facilities and arenas. Keep Player Career and 3D scenes out of the first GM release.

## First end-to-end target

Compare two copies of the same career: assign weak-hand camp in one and rest in the other. At the next season opener, show the exact changed rating (or no gain) and test how the new left/right gap changes ball-hand choice under pressure. Reload before and after completing camp and verify no duplicated gain. Run through at least two seasons including a contract expiry, and make sure an ineligible or departing player cannot receive the club's camp slot by accident.

## Display rule

Show facts by default: input ratings, minutes, selected sessions, workload, dates, results and measured changes. Avoid unsigned recommendations, invented staff quotes and inferred labels presented as facts. Opinions appear only with an identified staff member and only when requested or delegated. Keep baseline views short and reveal detailed evidence on demand.
