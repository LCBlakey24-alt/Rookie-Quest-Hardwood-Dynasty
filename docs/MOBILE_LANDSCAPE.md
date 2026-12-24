# Hardwood Champions on a sideways phone

The mobile browser build supports both orientations. On a short, touch-first landscape screen (up to 1000 CSS px wide and 540 CSS px tall), the Career menu collapses just like the portrait mobile layout. Opening the menu or a detailed report still allows vertical scrolling; no screen is cut off merely to avoid scrollbars. The live scoreboard, controls and court use tighter spacing, with touch targets at least 44 CSS px high. Decorative bench artwork may be hidden on short landscape views but lineup and substitution controls remain accessible.

Do not lock orientation, disable pinch zoom or set the phone viewport to a desktop resolution. The same career is preserved when the phone is rotated. Large accessibility text sizes retain their existing more spacious match layout and visible report content. Mouse-driven desktop and TV layouts retain their own behavior.

## Acceptance
Browser emulation is a layout check, not proof of device graphics performance. Test rotated Android touch at 915×412 and 844×390 CSS px, including menu navigation, rotation back to portrait and back again, Coach Live/2D playback, match controls and tactic selections. Test real hardware separately on the S25 Ultra, low-powered Android/WebView and iOS. For 3D, the browser must support WebGL 2; use the 2D fallback on unsupported or slow devices rather than changing the match simulation.

## Follow-up from physical playtest (24 December)

The first landscape pass makes controls reachable but is not a final mobile experience. The 844×390/915×412 screenshots show the calendar and club banner occupying much of the management viewport, and the match court sharing almost half of its width with the play-analysis panel. Lewis wants a substantially more compact, mobile-first design.

- Match: viewing-first landscape workspace with the score/time in a thin persistent scoreboard; maximise the court inside its aspect ratio, avoid vertical page scrolling during play. Move commentary, roster, tactics and detailed statistics to labelled accessible tabs or slide-over panels that can be opened without losing the current match. Keep the critical play/pause, tactics, substitution and speed controls at least 44 CSS pixels in touch target size. Keep graphics fallback and retry available.
- Management: compact persistent team name/crest, current date, advance and menu; fold the seven-day calendar into one tap, replace large decorative hero panels with small headers, use paginated lists, category tabs, and detail drawers rather than enormous cards. Keep full contents available with touch, keyboard and screen-reader navigation. No tiny-font scaling or hiding required decisions.
- Test on 844×390 and 915×412, with browser toolbars present and safe areas, both orientations, long names/text scaling, 2D and 3D, active matches and page transitions. Compare actual screenshots and record clipped controls, font size, court area, and scroll requirements. Desktop and TV views must remain unchanged.
- Animation: investigate the reported unexplained forward lean; correct planted-foot support and recovery poses before adding visual complexity. Improve dribble hand/ball contact, acceleration, running gait, defensive slide and lateral step transitions; keep the existing match engine authoritative. Benchmark low-power phone/laptop before adding more crowds, effects or higher-poly materials.

This is a follow-up design, not a claim that these changes already ship.

## Match-first interface (confirmed by Lewis, 24 December 19:16)

Apply the same match-broadcast design on landscape mobile, desktop, TV and console. A live 2D or 3D court is the primary content, with a compact scoreboard, time, period and possession always visible. Use a slim row or edges of accessible tabs, not a vertically scrolling match report. Keep overlays translucent where contrast permits; preserve the court running behind them. Closing or switching panels must never discard the match, alter results or interrupt playback unintentionally. Landscape touch view must use the available screen area to show the full court; no horizontal scroll and ideally no vertical scrolling in normal play.

- Live statistics: team totals, player box scores, current game-only statistics and relevant comparisons; no unrevealed simulated possessions. Detailed definitions in LIVE_MATCH_BOX_SCORE_PLAN.md.
- Energy: live player fatigue, stamina and current lineup, substitutions including bench/reserve availability, roster rules, fatigue and relevant statistics; show planned minutes and actual minutes. Use genuine simulation state, not decorative numbers.
- Coaching: offensive/defensive tactics, tempo, substitutions, permitted timeouts, and coaching authority. Manager can choose assistant coach control or manual decisions; show who is responsible and give a clear way to retake control. Timeouts and automatic changes must actually follow league rules and simulation state, not merely UI flags. Preserve existing manual tactics behaviour, pause constraints and save continuity.
- Controls must work with touch, keyboard and controller; provide readable, accessible overlay backdrops and visible focus. Respect reduced motion, low graphics mode, and explicit 2D fallback. For portrait phones, support usable management and a rotate suggestion rather than locking unrelated content.
- Ship in slices: first match-first court and existing panel navigation with 2D/3D continuity, then accurate live box-score and fatigue displays, then timeout/coach authority integration. Test actual match, controller, touch, orientation, overlay and period-break behaviour before merge.
