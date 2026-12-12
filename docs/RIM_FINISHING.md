# At-rim finishing

**Player profile → Attributes → Finishing** gives six ratings: standing, driving and contact dunks, plus standing, driving and contact layups. These are ability ratings, not shooting percentages. **Measurements** still shows standing and running vertical, standing reach and the resulting jump reaches separately.

In new games the engine selects a standing, moving or traffic situation for an at-rim field-goal attempt. Transition creates more moving looks and defender contest affects traffic. The engine then picks a layup or eligible dunk using the player's two ratings in that situation. Dunk eligibility is based on standing or running jump reach, with higher clearance required in traffic. “Below reach” means the player will pick a layup rather than try that dunk in the current model.

The chosen technique and existing court-location rating both enter the shot probability. Lower-body drive and upper-body strength contribute on contact attempts, but do not guarantee a make. Existing shooting, defending, fouls and shot-chart rules still apply. A contact finish is a traffic situation in the model, not a recorded foul. Play-by-play names the finish used, including missed or blocked attempts. There are no dedicated season counters per method yet.

Live and quick simulation both use the same shot logic. The flag is captured at tip-off so already-running games keep their original shot selection and RNG sequence. Individual skill training and camps remain future work.
