# Youth basketball, three career paths and a ground you can see grow

**Status: planned, except where a line says otherwise.** The owner asked for this on 24 December 2026. It is written so that anyone, person or AI, can pick up one slice and finish it. Read [AGENTS.md](../AGENTS.md) first.

## What the owner wants

1. **A youth system** with schools, colleges, universities and small local clubs, modelled on how junior basketball works in England.
2. **Youth venues that look real.** Most junior games are in a hired sports hall, so the floor carries the lines of other sports too.
3. **A player career from childhood.** Start as a child in local games, grow up through the age groups, turn senior and play around the world.
4. **A coach career.** Start as a very young coach of a youth team, build knowledge and qualifications, and reach the top leagues.
5. **A club you can see improve.** When a GM of a small club buys better baskets, stands, electronic boards or a sponsor, it appears in the hall.
6. **Your own ground.** With a custom team you choose the colours of the court, its design, the name and the lettering.
7. **Courts that differ by more than colour**, with richer designs for richer clubs. *Built: see [club floors](COMMERCIAL_OPERATIONS.md#playable-a-floor-design-for-every-club).*

## How junior basketball works in England

These facts come from Basketball England's [National Basketball League rules and regulations 2026-27](https://irp.cdn-website.com/60928551/files/uploaded/nbl-rules-and-regulations-2026-27-070826155143.pdf.pdf), read on 24 December 2026 in a copy on a club's website.

**Age groups.** A player's age on 1 September decides the group. They may play above it.

| Group | Leagues | Levels | Ball | Youngest player |
| --- | --- | --- | --- | --- |
| Under 12 | Girls, mixed | One | 5 | Turning 10 |
| Under 14 | Girls, boys | Premier, Conference, Regional | Girls 5, boys 6 | Turning 11 |
| Under 16 | Girls, boys | Premier, Conference, Regional | Girls 6, boys 7 | Turning 13 |
| Under 18 | Women, men | Premier, Conference | Women 6, men 7 | Turning 15 |
| Senior | National League Divisions One to Three for men, One and Two for women, with the British Championship above | | Women 6, men 7 | 15 |

A girls' age group with too few teams has a single level.

**Season.** Teams in a division play each other home and away, or once in the Under 12s. Games are at weekends. The Under 14, 16 and 18 Premier leagues end in playoffs. The best Conference teams play off against the lowest Premier teams for next season's places. Under 16s and Under 18s also have a National Cup.

**Rules made for children.**

- No zone defence at Under 12, Under 14 or Under 16 Regional. At Under 16 and Under 18 Conference level it is allowed in the first and third quarters only.
- No full-court press when 20 points ahead at Under 12, Under 14 Conference, or Under 16 Conference and Regional.
- "All Must Play" at Under 12, Under 14 Conference and Regional, and Under 16 Regional. The first and third quarters are split into five-minute halves, and with ten players everybody plays one half of each.
- Half-time is ten minutes. There are two referees.

**Moving up.**

- An Under 18 may be licensed for two teams in different age groups at once, and may play for a senior team without limit.
- A senior club may run a nursery team for young British players who have left the Under 18s. Under 23s can be called up to the main team.
- The England talent programme has its own reserved dates, when no junior league games are played.

**Halls.**

- A junior court may be 28 by 15 metres, or the older 26 by 14, with one metre clear around it and about 50 seats.
- Division One men need 250 seats and Division Two men 100.
- A shot clock is needed at Under 16 and Under 18 Premier level. Lower levels need only a scoreboard and a clock.

**Coaches.** Every coach in the national leagues, assistants included, needs the Level 2 award, and a licence starts at 18. The [Level 3 certificate](https://www.1st4sport.com/Website/media/specs/PDFs/L3CCBBQ.pdf) also starts at 18 and builds on Level 2.

**Colleges and universities.** These points come from search results, not from pages that were read in full. Check them before building on them.

- Colleges for ages 16 to 19 play in the Elite Academy leagues, [EABL and WEABL](https://basketballengland.co.uk/leagues/academy-colleges), by invitation. The [College Basketball League](https://basketballengland.co.uk/news/2023/revamped-cbl-returns-for-2023-24) sits below them.
- Schools have a [national competition](https://www.basketballengland.co.uk/leagues/dynamik-schools-competition).
- [Aspire](https://www.basketballengland.co.uk/talent/talent-pathway/aspire-programme) is the talent programme for about ages 11 to 15, run in ten regions, and leads to the England teams.
- Universities play each other in [BUCS](https://www.bucs.org.uk/sports-page/basketball.html) on Wednesdays, and several also enter teams in the National League. [Loughborough](https://www.lboro.ac.uk/sport/sports/basketball-mens/performance) does both.
- A four-court [sports hall](https://microsites.sportengland.org/guidance-and-support/facilities-and-planning/design-and-cost-guidance/sports-halls) is 34.5 by 20 metres. Line colours for other sports vary from hall to hall. No national colour table was found.

**Not known yet:** how many teams each junior level has in 2026-27, how university players usually reach the professional league, and how other countries run youth basketball.

## Ground rules

- Use invented schools, colleges, universities and clubs. Real leagues and places are references, not names to show.
- Add one world, not three. All paths use the same clubs, people, calendar, match engine and save. A child in the player career can be a prospect in a GM's academy.
- Under 16s have no wages, agents, transfer fees or sponsors. Offers are a trial, a place and playing time.
- Show children as ordinary young people at sport. Injuries, releases and setbacks are handled gently, and there is always another route.
- Older saves keep working. Each slice adds to the save with a version and a test that loads an older career.

## What is already there to build on

| Need | Existing code |
| --- | --- |
| A club's academy, its intake, reports and promotions | `src/game/britishAcademy.ts`, [YOUTH_ACADEMY.md](YOUTH_ACADEMY.md) |
| American college teams and season | `src/game/collegeCompetition.ts` |
| A player career that starts as an adult rookie | `src/game/soloCareer.ts`, [PLAYER_CAREER.md](PLAYER_CAREER.md) |
| New people each year, ageing and retirement | `src/game/careerPipeline.ts` |
| Rule books, court lines and balls by competition | `src/game/competitionRules.ts`, `courtLines.ts`, `matchBall.ts` |
| Body size from real measurements | `src/game/physicalProfile.ts` |
| Jobs, sackings and applications | `src/game/boardEmployment.ts` |
| Arena upgrades drawn in the hall | `src/game/arenaOperations.ts`, `arenaFittings.ts`, `src/court3d/` |
| Sponsors on the floor, kit, boards and banners | `src/game/kitPlacement.ts`, `sponsorDeals.ts` |
| Custom clubs with a crest, colours, lettering and kits | `src/components/ClubBrandEditor.tsx` |

## Build order

Each slice is one complete piece of play. Do them in this order unless the owner says otherwise.

### 1. The sports hall

One new venue class for youth and local games: a hired hall with a wooden or synthetic floor, badminton, netball and volleyball lines under the basketball ones, wall bars, folded goals, a fold-out bench of seats and a small scoreboard. Basketball lines must stay the clearest thing on the floor on both the 3D and the flat court.

*Done when* a match can be shown there on both courts, players can be told apart from the lines in a greyscale picture, and a professional club's hall is unchanged.

### 2. One junior league

An Under 18 Conference division of invented clubs, attached to one English professional club. Weekend home-and-away games, two referees, zone defence only in the first and third quarters, and a promotion playoff. The GM's academy players take part and their minutes count towards how they grow.

*Done when* a season plays to a finish with no repeated or missing fixture, a promoted player keeps their identity and history, and results stay the same after a reload.

### 3. The rest of the ladder

Under 16, Under 14 and Under 12, with the ball sizes, "All Must Play" and press rules above, then local clubs, schools and colleges that feed them, then universities. Add the England talent programme as an invitation that clashes with league dates.

*Done when* one person can be followed from Under 12 to a senior debut without being copied, lost or aged wrongly.

### 4. Player career from childhood

Start at 10 or 11 with a school and a local club. Each season is a handful of weekends: training, games, school, friends and a few choices. Bodies grow year by year towards their adult measurements, and late growers exist. Ways up include a bigger club's trial, the talent programme, a college place, a university, an American college, or a small senior club. After that the world opens: Britain, Europe, North America and beyond.

*Done when* two different routes both reach a senior contract, being released from one leads to another, and the 3D player looks the right size for their age.

### 5. Coach career

Start at 16 helping with the Under 12s of a local club. At 18 take Level 2 and lead a team. Coaching ability grows through games, courses, mentors and what players say. It covers teaching, tactics, reading a game and looking after people. Jobs are won by results and reputation: Under 14, Under 18, college or university, a National League club, assistant at a professional club, then head coach. A coach runs the team but does not control the budget. That stays with the GM.

*Done when* a coach can be hired, do well, move up, be sacked and find another job, using the same live match, timeouts and tactics as GM Mode.

### 6. A ground you can see grow

*Partly built.* Seats, lights, cameras and baskets bought in the arena office already show in the 3D hall. A higher court level gives a richer floor design on both courts. Sponsors appear where their contract says.

Still to do: a visible difference at every basket level, electronic boards as something a club buys (at present the league decides), food stands, and a before-and-after picture when work finishes.

*Done when* every item sold in the arena office can be pointed to in the hall, on both courts where it is on the floor.

### 7. Your own court

*Partly built.* A GM can already choose the boards, stain, surround, key, three-point area, centre circle and figures that the court level has unlocked. Colours, the name of the ground and lettering are still to come.

A court page in the custom club editor: floor stain, key, three-point area, centre, surround, pattern, colours, ground name and lettering, with a live picture of the real floor. The same page for a GM who has bought the ground.

*Done when* the design survives a reload, shows in matches and replays, an older club loads with its usual floor, and a poor choice of colours cannot hide the lines.

### 8. The rest of the world

Repeat slices 2 and 3 for other countries, one at a time, from their own published rules. American high schools and colleges come first because the college season already exists.
