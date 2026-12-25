# Manager identity and growth (optional profile v1)

New GM careers can edit the fictional manager name and starting age in the
club offer. Choose Unknown rookie, Former player, Established manager, Club
owner or Custom. All use the same nine starting points across Communication,
Coaching and Negotiation (start min 1, max 6; each later skill can reach 8).
The balanced rookie's effects exactly match the old game; specialists have
real weaknesses too. Age/background are not used as arbitrary talent or
gender attributes. Legacy careers retain the original neutral effects until
the user explicitly creates a balanced profile mid-career; no historic XP.

The GM Office profile dialog displays identity, XP, rank and allocatable
points. Credit only successfully settled managed fixtures (4 XP and 2 more
for a win), and archived seasons (20 XP and an additional 25 for a title).
Fixture IDs, club IDs and season are deduplicated; already archived seasons
cannot award again. One skill point per 60 XP, spending checked against
current balance, ceiling, and the displayed spend revision. Profile is
versioned in CareerHistory and malformed optional profiles are discarded
without changing the rest of the save. No new paid content or external data.

Actual bounded effects:
- Communication changes one-to-one check-in/challenge trust by -1 to +2.
  A bad challenge remains negative; player personality and cooldowns remain.
- Coaching changes the preparation edge from manager-led offense/defense
  practices (.59 to 1.15 per completed session instead of .75); staff-led
  sessions are unchanged. The prepared fixture snapshots the effect.
- Negotiation changes the asking factor on explicit player renewals by
  -6% to +2.4%; the existing 80% wage floor, trust, contract eligibility,
  promised minutes, roster, payroll and signing confirmation still apply.
  Does not yet influence other staff/transfer negotiations.

This is a first meaningful growth slice, not a finished custom manager avatar,
full job reputation/eligibility, all negotiation systems, staff qualifications,
or cross-device online identity. Existing profiles cannot switch backgrounds
or reset their points. XP is career-local, not a paid currency or online rank.
