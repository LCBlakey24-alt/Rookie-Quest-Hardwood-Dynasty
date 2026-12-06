# Hardwood Dynasty: the global basketball world and club growth

**Roadmap, not implemented.** Manager Mode remains the priority. Finish and test the core decisions in a single league before scaling it into a global game. No new graphics are needed to prove any of the systems below.

## Design decision: real structures, fictional basketball

Use real countries and cities where useful. Take each competition's **structure** from a documented, season-specific real-world model, while creating original competition names, clubs, crests, players, venues and history. Don't duplicate a real team's identity under a thin rename. Don't present a fictional schedule or financial number as real. In-game profiles should explain how that league works without requiring the player to know the real-world model.

Define each country's system and each competition as data, not special cases in the match engine:

- League levels, groups/conferences, league and cup calendars, schedule rules, table sorting and tie-breaks.
- Promotion/relegation only where the reference system uses it. Model automatic places, access playoffs, licensing or arena requirements independently. Support closed leagues, expansions, drafts, play-ins and franchise rules separately.
- Where applicable, include salary rules, import and homegrown limits, registration windows, loan and buyout rules, youth/development routes, and continental qualification. Keep domestic standings separate from continental competitions and prevent conflicting fixture dates.
- Maintain a source, reference season, known simplifications and rule version for each format. Keep existing saves on their original rules unless an explicit later season update applies.

Two good validation references, **not promised first releases**: [France's LNB 2025–26 competition guide](https://cdn.lnb.fr/uploads/content-library/479223c18a91fadc3adbe1e7b95c62fb1aa326e3b8475544d53f41d55c95e5e6.pdf#page=8) illustrates a tiered competition with access outcomes; the [NBA's 2026 play-in explanation](https://www.nba.com/news/nba-play-in-tournament) illustrates a different postseason entry rule. The existing fictional BSBL remains the starter competition. Don't label it an exact recreation until its own chosen reference and deviations are documented.

## A connected player and club market

- Managers can scout, negotiate with and sign eligible players abroad. In Player Career, a fictional player may pursue opportunities anywhere, but receiving an offer and being eligible are not automatic. Minutes, competition level, wages, role, playoff exposure, development, travel, relationships and club finances should make staying or moving different choices.
- Keep stable player and club IDs across countries, tiers and seasons. Carry contracts, stats, awards and relationships across moves. Check registration eligibility on the relevant date, avoid a player being under two exclusive active contracts, and record loan terms or buyout payments where the competition permits them.
- Let the user choose which leagues run in full detail, which run in a lighter background mode, and which are off. Background leagues still need plausible standings, contracts, player movement and promotions when enabled; they should not need the player clicking through every fixture.
- Keep the existing management philosophy: **hands-on, staff-led or mixed**. Later, delegate scouting regions, transfer shortlists, contract negotiations within an approval limit, and matchnight operations. The manager should be able to inspect and override recommendations. Board approval remains distinct from a coach's permission.

## A good player can lift a club, and sometimes its league

Model a link, not a guaranteed reward: strong performance, availability and a popular player staying may increase ticket demand and sponsor appeal. A sustained rise across multiple clubs can lift league reputation, attract more talent and affect the next media or sponsorship deal. Promotion can increase exposure but also costs. Relegation, a player leaving, poor performances, overpricing or overspending can reverse progress.

- Separate club cash, club reputation, league reputation and audience size. A player's popularity is not itself cash. Revenue comes through identified transactions such as tickets, hospitality, sponsorship, league distributions or prize money.
- Model capacity and demand separately. More seats don't sell themselves. Ticket prices, opposition, results, local fan base, access and event costs all matter. Account for wages, bills, travel, operating costs, debt or rent and committed projects.
- Record where money came from; handle local currencies and cross-border fees consistently. Avoid counting the same payment as new money twice when it moves between clubs or between a league and a club.
- Change audience and reputation gradually, with limits and costs so the richest clubs don't automatically run away with every save. A smaller team should be able to grow by developing players, picking affordable improvements and filling its venue consistently.

## Arena, facilities and matchnight

| Area | Decisions to model | Why it matters |
| --- | --- | --- |
| Stands and seating | Add or refurbish a stand, change seat mix and pricing, add accessible and premium sections, plan phased closures | Capacity, sightlines and demand; capex and temporarily lost ticket income |
| Access and concourse | Expand parking where possible, improve drop-off, transit partnerships, entry queues, toilets and concessions | Attendance experience, operating cost and repeat visits; the right access investment depends on the venue |
| Atmosphere and show | Lighting, sound, scoreboard, entrances, warm-up and pre-show production | Matchnight experience, sponsor inventory and staffing or maintenance costs |
| Basketball facilities | Practice courts, recovery space, gym, medical and academy facilities | Training capacity, development, recruitment and operating costs |
| Fan matchnights | Family, student, community, heritage, giveaway or rivalry nights; pick pricing, capacity and staffing | Local engagement, ticket and concession revenue, promotions spend and fan loyalty |

Every project has a cost, construction time, operating cost, board approval or landlord constraints, and an explanation of its effect. Later, show forecasts as estimates with assumptions, never guaranteed income. Projects may take seats offline while work is underway. The first implementation can be text and numbers: an arena inventory, project queue, one event and a before/after ledger. No 3D stadium builder is necessary.

## Build and prove it in this order

1. **Now:** one reliable and interesting manager match and season. Next agreed code step is the text-only half-time decision. Keep the current match, prep, playoffs and save/reload tests green.
2. **World rules proof:** finish season rollover. Add one contrasting playable domestic rule set, including a second tier if testing promotion, and one linked foreign market. Verify eligibility, schedule, tie-breaks and year-to-year membership. Run at least one end-to-end international transfer with all records preserved.
3. **Club growth proof:** implement a matchnight ledger, one small seating/access project and one fan night. Compare equal fixtures with different demand and confirm the project affects capacity, cash and costs without creating automatic profit.
4. **Scale deliberately:** add more verified national rule sets, continental qualification, both simulation detail levels, staff delegation, deeper arena works and the cross-border player career. Each new league needs a documented source, original branding, a season/rollover test, and transfer compatibility.

**Long-run playtest:** take a small fictional club through promotion where available, persuade a standout player to re-sign rather than move overseas, and decide between player wages and an arena improvement from the actual budget. See how attendance, costs and sponsorship change over time. A different choice should produce a believable alternative, not merely a different headline.
