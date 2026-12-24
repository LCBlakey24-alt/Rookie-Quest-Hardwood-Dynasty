# Steam store page (draft)

Everything here is a draft for the owner to approve. Nothing has been uploaded and there is no Steam page yet. The upload steps are in [Steam set-up](../../../docs/STEAM_SETUP.md).

## Pictures

| File | Where it goes in Steamworks |
| --- | --- |
| header-capsule-920x430.png | Header capsule |
| small-capsule-462x174.png | Small capsule |
| main-capsule-1232x706.png | Main capsule |
| vertical-capsule-748x896.png | Vertical capsule |
| library-capsule-600x900.png | Library capsule. Use this one, not the plainer one in `packaging/brand/`. |
| page-background-1438x810.png | Page background (optional) |
| screenshot-1 to screenshot-10 | Screenshots, in this order |

The library hero, library logo and icons are in [`packaging/brand`](../../brand/README.md). The achievement icons are listed in [ACHIEVEMENTS.md](../ACHIEVEMENTS.md).

- The capsules are the approved wordmark, unchanged, over the game's own title picture. `node scripts/steam_store_art.mjs` makes them again.
- The screenshots are the real game at 1920 × 1080 in its normal layout, taken on 23 December 2026 from played careers with nothing drawn over them. Take them again if those screens change. The first two show the 3D court, the last one the flat tactical court.
- London Lionsgate is left out of the pictures and the trailer on purpose. It shares its name with a film company, and that is still an owner decision.

## Trailer

`hardwood-champions-trailer-1080p.mp4` is not kept in the repository because of its size. It was sent to the owner on 23 December 2026: 61 seconds, 1920 × 1080, 30 frames a second, H.264 with stereo AAC. Apart from four title cards and the closing logo, every shot is a recording of the real game. The music is the game's title track and the effects are the ones the game played. It was recorded before the 3D court existed, so its match shots show the flat court. Record those shots again on a computer with a graphics card before publishing.

## Short description

Steam allows 300 characters.

> Run a basketball club your way. Pick any of 290 fictional clubs in 17 leagues, build the squad, bargain with agents, win over the dressing room and coach every game live. Every promise you make is remembered.

## About this game

> **Your club. Your calls.**
>
> Hardwood Champions puts you in the general manager's chair. Take over any of 290 fictional clubs across 17 leagues, from a 2,000-seat hall in Britain to a championship arena in North America, or create your own.
>
> **Build your squad**
> Search thousands of fictional players around the world. Bid against rival clubs, settle terms with agents, arrange season-long loans and decide who to sell before the deadline. Bring through your own academy, or scout college players and build through the draft in North America.
>
> **Know your players**
> Everyone in the dressing room wants something. Promise minutes, offer support or set a challenge, and live with the result. A broken promise can end in a transfer request.
>
> **Coach every game**
> Watch the full match in 3D from the sideline, courtside or under the basket, or just the highlights. Your team runs real plays, and a flat tactical court shows how they work. Pause at any time to change the line-up, the pace, the defence or the set play. Short of time? Jump to half-time or play the whole game in one click.
>
> **Run the club**
> Set the training week, hire staff, work within the wage budget, improve your arena and keep the board on your side. Lose their trust and you may be looking for another job.
>
> **Features**
> - 17 leagues and 290 clubs, every one playable, each with its own colours, crest and uniforms
> - Live matches in 3D or 2D, in full or as highlights, with five cameras, instant replays, shot maps and match reports
> - Players and their basketball IQ decide how each play is run, with each league's own court lines and referee signals
> - A transfer market with rival bids, agents, loans and deadlines
> - Player personalities, promises and partnerships
> - Careers that run for season after season, with awards, records and club history
> - 23 achievements
> - Mouse, keyboard or controller, with keys you can change and a large-text layout for TVs and handhelds
> - Play offline, with careers saved on your own computer

## Things the page must say

- **Languages:** English only (interface). Leave full audio and subtitles unticked: nobody speaks in the game.
- **Players:** single-player.
- **Controller:** every screen can be reached with an emulated controller. Do not claim full controller support or Steam Deck support until someone has checked them on a real controller and a real Steam Deck.
- **Artificial intelligence:** use the draft answer in [ART_PROVENANCE.md](../../../docs/ART_PROVENANCE.md). Its open questions need the owner's answers first.
- **Everything is fictional:** clubs, leagues and players. Do not name a real league, club or player on the page.
- **Not in the game yet:** Player Career is only a preview. Do not advertise it.

## System requirements (not measured)

These are a starting point, not test results. The game has not been measured on a low-end computer. Check them on real hardware before publishing. The 3D court asks the most of the graphics card, and nobody has timed it on a real one. A computer that cannot run it gets the flat court, which plays the same match.

| | Minimum | Recommended |
| --- | --- | --- |
| System | Windows 10, 64-bit | Windows 11, 64-bit |
| Processor | Dual-core, 2 GHz | Quad-core, 3 GHz |
| Memory | 4 GB | 8 GB |
| Graphics | Integrated graphics | Integrated graphics |
| Storage | 1 GB | 1 GB |

Tick Windows only. Linux and macOS versions have not been checked on real computers.

## Suggested tags

Basketball, Sports, Management, Simulation, Strategy, Singleplayer, Choices Matter, 3D, Casual, Replay Value
