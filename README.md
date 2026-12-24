# Hardwood Champions

<img src="public/branding/hardwood-champions/hardwood-champions-logo-dark.webp" alt="Hardwood Champions" width="285">

A fictional basketball management game prototype.

## Start here

[Game specification and build priorities](docs/PRODUCT_SPEC.md) · [AI contributor instructions](AGENTS.md) · [Claude Code entry point](CLAUDE.md) · [Brand note: official logo, colours and lettering](docs/BRAND.md) · [Portrait fit, career progression and multi-season tests](docs/PORTRAITS_AND_CAREERS.md)

For Codex or Claude Code: “Read the README, AGENTS.md and the game specification, then continue the highest-priority unfinished GM slice relevant to my request. Check the current branch first and verify the result.”

The specification distinguishes the default branch, development candidates and the [public browser playtest](https://hardwood-dynasty-playtest.lcblakey24.chatgpt.site/). It does not describe every planned feature as shipped.

[What the integrated candidate of 22 December 2026 contains, what was tested on it and what is still open](docs/PRODUCT_SPEC.md#22-december-2026-integrated-candidate-verification). Nothing in it is on the default branch or live.

[Club guide and replay library in the review build](docs/CLUB_GUIDE_AND_REPLAYS.md)

[Console layout design and screen-by-screen acceptance](docs/CONSOLE_LAYOUT.md) · [Single-screen desktop and console roadmap](docs/SINGLE_SCREEN_DESKTOP_CONSOLE.md)

[Player careers, club histories and court cameras](docs/LIVING_CAREERS.md)

[Watching and coaching a match live, in 3D or on the 2D court, in the review build](docs/LIVE_COACHING.md)

[Planning next season’s payroll and testing rival recruitment](docs/OFFSEASON_PAYROLL.md)

[Player personalities, dressing-room conversations and negotiated renewals](docs/DRESSING_ROOM.md)

[Living world news, player relationships, proactive texts and disciplinary board](docs/WORLD_SOCIAL_AND_DISCIPLINE.md)

[International transfers, agents, season loans and competing bids in the review build](docs/TRANSFER_MARKET.md)

[Worldwide talent balance](docs/WORLD_TALENT_BALANCE.md) · [League recruitment and ambition](docs/LEAGUE_RECRUITMENT_AMBITIONS.md) · [Skippable career guide](docs/CAREER_GUIDE.md) · [Private online shared leagues roadmap](docs/ONLINE_SHARED_LEAGUES.md) · [Cross-platform career saves](docs/CROSS_PLATFORM_CAREERS.md)

## Vision

Hardwood Champions is a web-based basketball management game where players build a fictional franchise, manage rosters, set tactics, simulate seasons, develop talent, and eventually experience a dedicated player career mode.

## Early Direction

- Fictional teams and players first
- Web-based prototype
- Manager mode as the first playable loop
- My Career and Story Career are planned after the GM release checks
- Dark sports command-centre UI using the Midnight Court theme

## First Playable Target

The first target is a small but working loop:

1. Pick a fictional team
2. View the roster
3. Set a starting five
4. Simulate the next match
5. View the result and box score
6. Update the league table
7. Progress through a season

## Future player modes

- **My Career** is an open-ended career as one player, from first opportunity through training, team moves, setbacks and retirement.
- **Story Career** uses the same basketball systems for authored chapters with recurring characters, branching choices and consequences that carry forward.

Build one playable month of My Career first, then one Story Career chapter. See the [player modes roadmap and acceptance checks](docs/PLAYER_CAREER.md).

## Project roadmap

[Current milestones](docs/ROADMAP.md) · [Desktop build for Steam](docs/DESKTOP_BUILD.md) · [Global leagues and club growth](docs/GLOBAL_LEAGUES_AND_CLUB_GROWTH.md) · [Text-first Player Career](docs/PLAYER_CAREER.md)

### Development audit and next releases
- [League squad and matchday rules audit](docs/LEAGUE_ROSTER_RULES_AUDIT.md) (research, not yet enforced).
- [Physical player profile](docs/PHYSICAL_PROFILE.md) and [ability badges](docs/PLAYER_ABILITY_BADGES.md).
- [Tactical playbook roadmap](docs/TACTICAL_PLAYBOOK_ROADMAP.md), [academy navigation / affiliate roadmap](docs/YOUTH_ACADEMY.md).
- [Private cloud account foundation](docs/CLOUD_ACCOUNTS_BETA.md) (disabled beta; existing offline careers do not need accounts).
- [Recurring manager conversations roadmap](docs/MANAGER_CONVERSATIONS_ROADMAP.md).
- [New GM opening squad depth](docs/OPENING_ROSTER_DEPTH.md), [recurring club conversations](docs/RECURRING_CLUB_CONVERSATIONS.md) and [career difficulty](docs/CAREER_DIFFICULTY.md).
- [Manager career market roadmap](docs/GM_CAREER_MARKET_ROADMAP.md), [player development roadmap](docs/GM_CAREER_AND_DEVELOPMENT_ROADMAP.md) and [match audio](docs/MATCH_AUDIO_ROADMAP.md).
- [Expected Peak and specialist camps](docs/DYNAMIC_EXPECTED_PEAK.md), [calendar advance](docs/GM_CALENDAR_ADVANCE.md), [targeted regional scout briefs](docs/REGIONAL_SCOUT_BRIEF_IMPLEMENTATION.md), and [arena management](docs/ARENA_MANAGEMENT.md) (see each document for implemented scope and remaining work).
- [British competition formats](docs/BRITISH_COMPETITIONS_ROADMAP.md), [playoff balance and clutch roadmap](docs/PLAYOFF_BALANCE_ROADMAP.md), and [detailed scout brief expansion](docs/SCOUT_BRIEF_ROADMAP.md) are researched future work, not current game modes.
- [Private account provider setup](docs/CLOUD_PROVIDER_SETUP.md): recovery and Google OAuth remain feature-gated and unconfigured in public builds. Local and desktop play need no account.
