# Hardwood Dynasty Roadmap

## Current focus

Manager Mode first, code before graphics. The draft now supports complete seasons, live half-time decisions and rolling the same squad and career into a new year. The next player-depth milestone is one [attribute-driven matchup](PLAYER_ATTRIBUTES_AND_COURT_FIT.md): a corner spacer versus a lead creator, with visible differences in actual match stats.

## Long-term roadmap

- [Player attributes and court fit](PLAYER_ATTRIBUTES_AND_COURT_FIT.md): separate ability, tendencies, role and results; make zone strengths and defensive jobs affect the text simulation.

- [Global leagues, player movement and club growth](GLOBAL_LEAGUES_AND_CLUB_GROWTH.md): season-specific real-world competition structures with fictional identities; promotion/relegation where appropriate; cross-border transfers; league and club economics; arenas, facilities and fan nights.
- [Player Career](PLAYER_CAREER.md): a separate text-first mode in the same world, with chapters continuing the same save.
- [Youth basketball and career paths](YOUTH_AND_CAREER_PATHS.md): England's junior leagues, a player career from childhood, a coach career, sports-hall courts, upgrades you can see and custom courts. Eight slices with a finish line for each.
- [Manager season baseline](MANAGER_SEASON_BASELINE.md): the current playable loop and its verified scope.

The foundations below are retained as staged design milestones, not a list of today's open tasks.

# Phase 1: Project Foundation

Goal: Create a working React/TypeScript web app foundation.

Tasks:

- Set up Vite + React + TypeScript
- Add Tailwind CSS
- Add base folder structure
- Add Midnight Court colour tokens
- Add basic routing/navigation
- Add placeholder screens

Success criteria:

- App runs locally
- Dashboard page displays
- Design theme is visible
- Navigation works

---

# Phase 2: Fictional BSBL Data

Goal: Add the first fictional British Super Basketball League data.

Tasks:

- Add 12 BSBL teams
- Include English, Welsh, and Scottish teams
- Add 10 fictional players per team
- Add player ratings and archetypes
- Add team tactical identities
- Add initial schedule generator or fixed schedule

Success criteria:

- User can see all BSBL teams
- User can view a roster
- Data is strongly typed
- Bristol Breakers, Cardiff Dragons, Glasgow Giants, and the other starter teams exist

---

# Phase 3: Core Game Loop

Goal: Make the game playable in a basic form.

Tasks:

- Add team selection
- Add dashboard state
- Add next fixture logic
- Add match simulation engine
- Add match result screen
- Add league standings calculation
- Add season progression

Success criteria:

- User selects a team
- User simulates a match
- Score is generated
- Box score is generated
- Standings update
- User can continue through a short season

---

# Phase 4: Roster and Tactics

Goal: Let the user influence match outcomes.

Tasks:

- Add roster screen
- Add starting five display
- Add bench order later
- Add tactics screen
- Add pace/offence/defence/rebounding/usage settings
- Feed tactics into match simulation

Success criteria:

- User can view key player ratings
- User can see current tactical setup
- Tactics affect simulated results

---

# Phase 5: Season Finish and Playoffs

Goal: Complete the first satisfying season loop.

Tasks:

- Detect end of regular season
- Generate playoff bracket for top 8
- Simulate quarter-finals
- Simulate semi-finals
- Simulate final
- Crown champion
- Add season summary screen

Success criteria:

- A champion can be crowned
- User receives a season result
- Save feels like a complete BSBL season

---

# Phase 6: Player Development

Goal: Add long-term progression.

Tasks:

- Add age-based development
- Add potential-based growth
- Add morale/form influence
- Add end-of-season progression
- Add veteran decline

Success criteria:

- Young players can improve
- Older players can decline
- Seasons feel connected

---

# Phase 7: Player Career Mode Prototype

Goal: Build a simple created-player career loop.

Tasks:

- Add create-player screen
- Add position/archetype selection
- Add starting team assignment
- Add player minutes/role system
- Simulate player stats across games
- Add career summary screen

Success criteria:

- User can create one player
- Player joins a team
- Career stats are tracked
- Player can improve over time

---

## Forward build order

1. Build one attribute-driven matchup while protecting half-time and multi-season saves. Add focused development and meaningful offseason renewals in separate passes.
2. Add a contrasting competition format and a working transfer market.
3. Prove club economics with one arena project and one fan night, then widen the world.
4. Build Player Career on the shared world rather than starting a second simulation.
