# Physical profiles and court bodies

Players have one deterministic simulated body measurement model, keyed by player ID and registered position. Existing height, weight, arm span, standing reach, hand span, vertical leap and strength formulas are unchanged; hand length uses the court model's existing anatomical fitting formula, and foot length adds a descriptive estimate in centimetres. Age is the actual career age, not a new generated value. Athletic skill ratings use the existing detailed skills and are not duplicated in saves.

* Own club: exact game measurements and ratings in Roster → player profile → Attributes → Measurements; height and weight are also in the profile header.
* World player directory: expand Physical profile & athleticism. Own players have complete data; publicly familiar opposition has coarse height and weight estimates; completed current-season scouting exposes coarse estimated physical ranges. Unknown players' measurements and external athletic ratings stay hidden. These are estimates, not actual combine test records.
* Three-dimensional matches (including Lite) already use the same height, span, reach, mass and hand size, through the existing court rig; model geometry is tested against the player profile. Foot length is informational in this iteration, not a new shoe/animation parameter.
* No new save fields or rating changes. Legacy saved players derive the same body measurements from existing state. Existing simulation body effects remain unchanged; presentation does not alter simulation.

Regression checks: `node --test test/physical-profile.test.mjs test/court-bodies.test.mjs`; `python test/browser/physical_profile.py` with a local running game and Playwright Chromium.
