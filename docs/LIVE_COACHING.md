# Coach Live

Choose **Coach Live** on match day or for an eligible playoff fixture. Pick **Tip Off** for continuous play or **Play Next Minute** for one game-clock minute. The game stops at each period break under the competition's clock rules. A tie at the end of regulation leads to playable five-minute overtime periods.

## Choose which plays to watch

**Highlights** is the default above the court. It shows three-pointers, assisted finishes at the rim, scores that tie the game or change the lead, steals, blocks, timeouts and the substitutions you make yourself. In the final regulation period and overtime, it also includes baskets and made free throws that leave either side within five points or take them out of that range.

Choose **Every play** to see every recorded play, one after another, without the time in between.

Choose **Full match** to watch it as it would be played. The clock runs, both sides go up and down the floor, and misses, rebounds, turnovers and free throws all take their time. A ten-minute quarter takes about ten minutes of clock, plus the stoppages. The scoreboard and the commentary show the running time, with tenths in the last ten seconds of a period. Until the ball leaves a hand, the court says only which side has it, not who will shoot or from where.

Beside the court, **Match so far** counts field goals, threes, free throws, rebounds, turnovers, fouls in the period being played and each side's top scorer, and says when one side is on a run of six or more. It counts only plays the court has already shown, never the one still running. The table appears where the panel beside the court is tall enough for it, and never makes the court smaller: at the largest text size on a 1080p screen, and on small windows, the panel keeps to the play and the controls.

A trip to the line shows every throw. Each one has its own routine, goes in or stays out as the match recorded it, and makes its own sound as it reaches the ring. The score changes when the trip is over. A match recorded before the order of the throws was kept shows the makes first.

Switching coverage keeps the current play and takes effect on the next one. The browser remembers your preference. Skipped possessions still count towards the score and stats. You can follow the full commentary below the court or tick **Key plays only** to filter that list separately.

## Choose a court and a camera

Before tip-off, pick the **3D match** or the **2D court**, and the **Full match**, **Every play** or **Highlights**. The screen says roughly how long each takes. **2D** and **3D** above the court change the view at any time without losing your place in the play. The 3D match opens by itself only on a computer with a graphics card and with reduced motion off. If it runs too slowly, or cannot start, the 2D court takes over and says so. Your own choice is remembered on this device and is not overruled for slowness. Both show the same recorded plays at the same moment.

The camera list has **Sideline**, **Corner** and **Overhead** on both courts, and **TV broadcast**, **Courtside** and **Under the basket** in 3D. **TV broadcast** is what a new player sees first. It follows the match from the side. It cuts to a scorer while the ball is walked up, to the player who gave a foul away, and to a free-throw shooter until just before the shot. A cut never gives away a result. On the 2D court the three 3D cameras show the sideline, and your choice returns with 3D. **Follow ball** brings any camera closer and keeps it on the ball.

## Read the court

On the 2D court, circles are the home side and squares are the visitors. Markers use the match kits. In the 3D match, players wear them, and a ring and a name tag mark the featured player. The highlighted player is featured beside the floor. Use **Follow ball** to zoom in, or toggle it off for the full court. Reduced motion groups the commentary by minute and shows static positions.

### Why it mattered

Once a play is over, the panel beside the court names the play that was called, what the defence did and whether the player with the ball read it. In a full match the panel keeps the last play until the next one takes shape, with a line saying who has the ball now. When the play changed something, a **Why it mattered** line says what:

- the lead: a lead change late on, a comeback from six or more down, a tie broken, a run of eight or more points, the first lead of ten or twenty
- your plans: a play that keeps working or keeps failing, after at least four shots
- your players: foul trouble, a shooter who is hot or cold, a third steal or block, points milestones
- habits: turnovers on three trips running, offensive rebounds piling up, misses at the rim

If it is your problem, it adds something you can change during the match. Most plays have no such line. The rules are in `src/game/playMeaning.ts`. They read only the plays shown so far, so they cannot give a result away, and they change nothing in the match or the save. A recording with a gap gets no counts, and matches recorded before plays were kept show no play name.

### Referees

Every match has a crew of **three referees**, because every league in the game has a real counterpart that uses three. They wear the shirt of their rule book: grey with black sides under international rules, black and white stripes in college, and plain grey with a number on the back in the NABL. On the 2D court they are the small round markers without initials. Hover over one for its title and job.

They work the way three-person crews do. The **Lead** stands behind the baseline, the **Trail** follows the ball near the same sideline, and the **Centre** is level with the free-throw line on the other side. When the ball changes ends the Trail sprints ahead and becomes the Lead. When the ball settles on the Centre's side the Lead crosses over and the other two swap jobs. After a foul, the referee who called it reports to the scorer's table and moves across the floor.

Their signals follow the rule book of the league, down to which fingers show a three:

| What was recorded | What the crew shows |
| --- | --- |
| Three-point shot | One arm up with three fingers, then both arms if it goes in |
| Two-point basket | Two fingers flagged from the wrist (international rules only) |
| Foul | Fist up, how many shots, then to the table: the player's number, the kind of contact and the penalty |
| Basket and a foul | Fist up once the ball has dropped, the basket is counted, one free throw, then the report to the table |
| Offensive foul | Fist up, then the league's own signal: a fist into the open palm under international rules, a hand behind the head in college, a punch forward in the NABL. Then the direction of play |
| Free throws | Before every throw the Lead shows how many are left, and under international rules the Centre does too. Between two throws the Lead takes the ball under the board and bounces it back to the shooter |
| Turnover | Open palm, then the direction of play |
| Substitution | Crossed arms under international rules, then the wave on |
| Restart after a whistle | The chop that starts the clock |

A short label beside the referee says the same in words. Referees only answer what the recording already shows, and never signal before it happens. The recording does not say what kind of contact a foul was, so the crew mimes a likely one and no text names it. A turnover is either an offensive foul, which is recorded, or something the recording does not explain, so there are no travel or double-dribble signals yet.

The rules live in `src/game/officials.ts` (who stands where and when) and `src/game/officialSignals.ts` (the hands), with tests in `test/officials.test.mjs`. Sources: the [FIBA 2026 rules](https://assets.fiba.basketball/image/upload/documents-corporate-fiba-official-rules-2026-v1-0.pdf), the [NCAA 2024–25 men's rules](https://nbcsports.brightspotcdn.com/15/c2/e15320424538aa0c375182350c65/ncaa-2024-25-mens-rules.pdf), the [NBA 2023–24 rules](https://ak-static.cms.nba.com/wp-content/uploads/sites/4/2023/10/2023-24-NBA-Season-Official-Playing-Rules.pdf) and [three-person mechanics](https://bendigobasketball.com.au/wp-content/uploads/2019/12/3-person-officiating-basic-mechanics.pdf). Not every league's own handbook was available: for Korea, Japan, China, Australia and Germany the crew of three follows general reports on professional basketball.

The score and commentary reveal the outcome after the action finishes. A short dissolve leads into the next attack when the footage skips ahead or players would otherwise run through each other. The simulation records the players involved, their lineups, the score and the shot spot or zone when available. Movement, ball flight and off-ball spacing illustrate those events. The game does not measure exact trajectories or player locations. A free-throw trip has a single illustration with the actual number made and attempted in the commentary.

### Court lines

Each league plays on the lines its own rule book asks for, on both the 2D and the 3D court.

| | Britain, Europe and the other national leagues | NABL | College |
| --- | --- | --- | --- |
| Rule book | [FIBA 2026](https://assets.fiba.basketball/image/upload/documents-corporate-fiba-official-rules-2026-v1-0.pdf) | [American professional, 2023-24](https://ak-static.cms.nba.com/wp-content/uploads/sites/4/2023/10/2023-24-NBA-Season-Official-Playing-Rules.pdf) | [American college, 2024-25](https://nbcsports.brightspotcdn.com/15/c2/e15320424538aa0c375182350c65/ncaa-2024-25-mens-rules.pdf) |
| Three-point arc from the ring | 6.75 m | 7.24 m (23 ft 9 in) | 6.75 m (22 ft 1¾ in) |
| Three-point line from the sideline in the corner | 0.90 m | 0.91 m | 1.02 m |
| Lane | 4.90 m wide | 4.88 m wide, with a dashed half circle | 3.66 m wide |
| No-charge arc | 1.30 m to its outside | 4 ft to its inside | 4 ft to its inside |
| Players beside the lane at a free throw | 3 defenders, 2 attackers | 3 defenders, 2 attackers | 4 defenders, 2 attackers, and the two places by the baseline stay empty |

The marks beside the lane, the throw-in lines, the bench and coach marks and the substitutes' box also follow the books. A three is always shot with both feet behind that league's line, and a long two from inside it.

All leagues share one 28 by 15 metre floor. The two American courts are really 65 cm longer and 24 cm wider, so their middle is a little short and the corner line is about 17 cm nearer the ring than it should be. The small shot charts on the profile and report pages are diagrams, not scale drawings, and look the same in every league.

The sizes live in `src/game/courtLines.ts`, with tests in `test/court-lines.test.mjs`.

### Baskets and clocks

The baskets in the 3D match are the ones your club has bought. The ten **Baskets** levels in the arena office run from a painted board on a padded post to a wheeled championship system with a four-sided clock and lights round the glass. Sponsors who paid for the baskets are on the padding.

Sizes follow the [FIBA 2026 equipment rules](https://assets.fiba.basketball/image/upload/documents-corporate-fiba-official-rules-2026-equipment-v1-0.pdf): the board, the target behind the ring, a ring 45 to 46 cm across inside, and a net of twelve loops hanging 40 to 45 cm. College and NABL boards are 6 ft by 3 ft 6 in.

The net is made of cord that can only pull. A clean shot opens it and makes the bottom flick. The ring stays exactly where it is for every shot, miss and rebound. Only a dunker hanging on it tips it, by about twenty degrees until the player lets go, and then the stand settles within four seconds, as the rules ask.

From basket level 5, a clock hangs above each board. It shows the match clock in a full match and the minute otherwise. The shot clock counts down only in a full match: 24 seconds and 14 after an offensive rebound, or 30 and 20 in college. The game records each trip's length, not the shot clock itself, so the display is worked out from that and goes dark when it cannot be known.

The rules live in `src/game/arenaFittings.ts` (what a hall shows), `src/game/hallClock.ts` (the clocks) and `src/court3d/net.ts` (the net), with tests in `test/court-basket.test.mjs`.

### Halls, benches and boards

The 3D hall is the one your club owns. Its size follows the class of venue, and each level bought in the arena office can be seen:

- **Seating:** plank benches, then chairs, tip-up seats and padded seats. From level 6 the corners fill in, from level 7 there is a second tier above a gallery, and from level 8 the gallery has lit boxes.
- **Lighting:** each level adds another system, from rows of gym lamps to a full grid. They hang above the court, so the low cameras show them best.
- **Cameras:** each level adds to the crew, up to a camera on wires that follows the ball.

On nights when your club sells tickets, the stands are as full as the gate was, and the match record keeps that figure for replays. Other matches use a usual crowd for the class of venue. Small halls show the live score on their walls and big ones on a screen above the court.

Every substitute has a chair of their own. The head coach stands with folded arms or hands on hips and applauds a basket by their own side, the assistants sit nearest the scorer's table, and dark clubs wear lighter warm-up tops so that the bench can be seen.

In the British league, lit boards run right round the court and the benches sit behind them. Each panel holds one whole advert and the boards move on every eight seconds. This layout follows the owner's description of British matches; no published source for it was found. Other leagues keep their boards along the front of the stands, with the benches in the open.

The rules live in `src/game/arenaFittings.ts`. `src/court3d/stands.ts`, `courtside.ts` and `rig.ts` build the hall, with tests in `test/court-hall.test.mjs`.

### The ball

Each league plays with an original ball in the style of its real counterpart, marked with the league's own name. No maker's name or mark is copied.

| Leagues | Ball | Why |
| --- | --- | --- |
| British, and others under international rules | Twelve panels in orange and cream | Molten supplies [Britain](https://www.sportcal.com/news/slb-continues-uk-basketballs-long-standing-molten-relationship/), [Brazil](https://lnb.com.br/noticias/lnb-e-molten-fecham-acordo-por-tres-temporadas-e-empresa-japonesa-sera-a-fornecedora-oficial-da-bola-do-nbb-caixa/) and [FIBA](https://www.fiba.basketball/en/news/molten-unveils-fiba-eurobasket-2025-official-game-ball) |
| NABL | Eight panels of dark leather | The NBA's ball is leather with [eight panels](https://www.nba.com/news/wilson-nba-official-game-ball-unveil) |
| College | Eight panels, brighter orange | A Wilson ball is used in the [NCAA tournament](https://en.wikipedia.org/wiki/Basketball_(ball)) |
| ECL | Eight panels, orange | Spalding supplies the [EuroLeague](https://www.eurohoops.net/basket/spalding/?lang=en) |
| OPS | Eight panels, orange | An undated report says Australia's NBL [signed with Wilson](https://www.botinagy.com/blog/nbl-casts-away-old-balls/) |

No source was found for the balls used in Korea, France, Italy or Germany, and sources for China disagree. Those leagues have the international ball. The choice is in `src/game/matchBall.ts`.

### Moves

In the 3D match every recorded shot, stop and dribble is played with one of a set of moves. The match decides what happened. The move only decides how it looks, so a make and a miss are the same until the ball reaches the ring.

| What was recorded | What you may see |
| --- | --- |
| Dunk | One hand, two hands, tomahawk, cradle, windmill or backwards. The last four need a player with height to spare, and are most likely with nobody in the way. Some dunkers hang on the ring. |
| Lay-up | Overhand, finger roll, scoop, reverse, euro step, double clutch, or a power lay-up off both feet |
| Jump shot | Catch and shoot, pull-up, step back, fadeaway, turnaround, hook or floater, to suit the spot and the option the play used |
| Block | Swatted away, or smothered with two hands |
| Steal | A dribble poked loose, or a pass picked off |
| Dribble | Straight, or changed over in front, between the legs or behind the back |
| Between plays | Hands on hips or knees, a clap for the scorer, a plea after a foul, or a look to the bench |
| Defence | A low stance on the ball, an arm in the passing lane, a slide to help, a run to close out, and hands up at the shot |

Each player has favourite moves and shoots with the hand on their profile. A right-hander on the left side of the ring sometimes finishes with the left. How high a player goes comes from their measured reach and jump.

The moves are drawn by hand from published descriptions of the technique. They are not motion capture. The sources are studies of the [lay-up](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10618240/), the [running two-foot jump](https://www.frontiersin.org/articles/10.3389/fspor.2025.1597058/full) and the [jump shot](https://pmc.ncbi.nlm.nih.gov/articles/PMC8822900/), and coaching guides to the [defensive stance](https://www.breakthroughbasketball.com/defense/stance) and [shot blocking](https://active.com/basketball/articles/8-drills-to-create-a-great-shot-blocker-d). No source was found for the steals.

The rules live in `src/game/courtMoves.ts`, and `src/game/courtStage.ts` turns them into positions. The tests are in `test/court-moves.test.mjs`.

## Make a substitution

1. Before tip-off or while paused at a minute boundary, choose **Make substitution**. During a partially displayed minute, choose **Finish this minute** first. The existing lineup editor also remains available.
2. Select a player to take off and a replacement. Check position, minutes, fouls and fatigue. The drawer uses the match engine's eligibility checks, including workload limits. You can cancel without changing the rotation.
3. Choose **Confirm substitution**. The manual five takes effect next minute. **Restore auto** returns the choice to the coach. In-game changes leave your franchise plan intact.

From possession engine 8 the bench's own changes are in the commentary too, and both courts show them: players jog off beside the scorer's table while the others come on. Changes made between periods are not shown. In **Highlights** only your own changes are.

## Call a timeout

Choose **Timeout** in the bar under the score. The number on it is how many you can still use now, and the marks under each club's name show both sides' count. Asked for while a minute is on, the timeout is taken at the end of that minute, and choosing the button again takes it back.

When the game stops, tell your team one thing and choose **Back to Play**:

| Talk | What it does |
| --- | --- |
| Draw up a play | Better shots for two minutes |
| Demand stops | Harder shots for the other side for two minutes |
| Steady the team | Half as much of each |

A timeout also rests everybody on both sides a little, ends a run, and lets new tactics bed in straight away. **Keep the timeout** goes back without spending it.

Rival coaches call timeouts of their own when a run goes against them, or late in a close game. Play stops for you as well, so you can change the lineup or tactics. When the other side has scored seven or more without reply, the bar suggests a timeout. It counts only baskets the court has already shown.

**Timeouts** in the tactics panel hands the decision to your staff. They then call them as rival coaches do, and play never stops for one. Your choice is remembered on this device. Quick Sim always leaves it to the staff.

The allowances follow each rule book. None can be called before the tip or at a break.

| Rules | Timeouts |
| --- | --- |
| International (FIBA 2026, article 18) | Two in the first half, three in the second with at most two in the last two minutes, one in each overtime, none carried over |
| North American professional | Seven, at most four in the last quarter and two in its last three minutes, two in each overtime |
| College (NCAA men 2025-26, rule 5-14) | Four, at most three after half-time, one more in each overtime, unused ones kept |

The international and college numbers were read in the rule books. The professional ones come from published reports of the rules, because the rule book itself could not be opened. Commercial timeouts are not modelled, and a timeout is only taken between two match minutes.

In 3D both teams walk to their coaches and the TV camera goes in on the side that asked. The talk is shortened to about four seconds. The rules are in `src/game/timeouts.ts`, with tests in `test/timeouts.test.mjs`.

## Watch a replay

**Instant replay** pauses the match. It opens on the last few revealed plays, or on the most recent play in reduced motion. Seek with the timeline, step through individual plays, filter by highlights, period or scoring plays, and switch between half, normal and double speed. On a controller, press A to edit the timeline, use the D-pad to move, then press A to confirm or B to undo. Closing the replay leaves the match paused. Completed highlight reels include the closing score. If a company has bought the club's replays, its card opens each one.

The engine resolves a minute at a time. Playback speed and replay controls never advance the simulation themselves. A reload restores the last committed minute, including its full commentary, score, lineup, tactics and random state.

**View Results** saves the fixture once. Results keeps the newest completed Coach Live replay in the active season, even after a newer Quick Sim. The GM office's **Club TV** also offers the recording when its featured match has one. Earlier games retain summary statistics. Quick Sim does not record a court replay. Existing text-only replays still work, and a resumed older live save can start recording new plays without inventing earlier action.

## Local checks

Run `npm test` for the simulation, save and build checks. With the game running at `GAME_URL`, run `python test/browser/tactical_court.py`, `python test/browser/court_3d.py` and `python test/browser/live_scoreboard.py` using Playwright and Chromium. The controller scenario uses simulated input. Physical controllers and consoles still need device testing.
