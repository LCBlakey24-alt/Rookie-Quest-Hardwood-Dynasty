# Manager conversations and staff agendas

Every season should have meaningful contacts from players, coaches, scouts and directors, not
just a welcome notification. Each event needs a stable identity, sender, condition, due date,
cooldown, appropriate channel and available replies. No repeated daily spam; urgent injury,
contract or discipline events are exceptions. Examples:

- Scout notices a plausible prospect → ask for permission to start a real scouting assignment;
  show expected expense, travel/assignment time, existing workload and target. Accept only when
  the game can actually book that assignment; decline/defer changes the scout's reaction.
- Assistant coach recommends a real play or training session based on recent match data or next
  opponent. Authorisation schedules the existing training task, not invented tactics.
- Player discusses playing time, form, confidence, role, contract, teammate relationship or
  specialist training. Praise, support, challenge, decline and meeting options have nuanced
  results based on morale, personality, evidence and consistency with past promises.
- Staff ask for resources/feedback, training priorities or permission to act; the manager can
  initiate contact with both players and staff. Only assigned tasks that have a real game
  action are actionable. Use existing budgets/calendar and preserve prior decisions.
- Staff morale and player morale are distinct, provide reasons for changes, bounded effects,
  no free spamming boosts. Track one response per event and per-person cooldown across save/reload.
- Online human-manager messages remain separate, private in-game communication and mutually
  approved real transactions (see ONLINE_SHARED_LEAGUES.md). No real email/phone sharing.

First slice: deterministic recurring inbox triggers and real reply handling; tests across multiple
weeks/seasons, reload, club switch, cooldown, outstanding messages, no duplicates and actual
consequences. Later expand variety, delegation and the set of meaningful assignments.

Rival managers should send actual pending trade/transfer proposals with an offer ID; an enquiry
does not create or settle a deal. Reporters can request a short quote about team performance,
staff, players or rumours. Response choices should affect existing fan/board confidence and
player/staff relationships only when genuinely applicable; explain whose trust changed and why,
with cooldowns and one response per request.

Board objectives: use pre-season club reputation, squad and competition length to derive attainable
but differentiated goals (finish/playoffs, wins vs expected, wage/financial sustainability,
player development, cup target, fan/locker-room expectations). Review progress periodically,
including praise when a target is reached early and discussion of revised stretch ambitions.
Do not silently change a contractual original target midseason. Consistent underperformance,
failed warnings and confidence should drive credible dismissal risk; avoid instant sacking
from one loss or blanket win-count targets. Test with contenders/struggling clubs, early
achievement, late-season pressure and older save continuity.
