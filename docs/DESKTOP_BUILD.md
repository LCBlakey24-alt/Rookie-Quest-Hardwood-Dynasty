# Desktop build (Steam: Windows first, then Linux / Steam Deck)

Status (December 2026): **implemented locally** on branch `ccr-b6847c8c-5exchj`. It has been run on Linux under a virtual display, and on a GitHub-hosted Windows Server 2025 machine in CI. Nobody has yet launched it on a player's Windows PC, through the Steam client, on a Steam Deck or with a physical gamepad. It has no Steamworks integration and no code signing.

## What it is

`desktop/` is an Electron shell around the same web build. It has its own `package.json` and lockfile, so the web build, CI and Vercel are unchanged. Game rules stay in `src/`. The shell does five things:

- **Serves the game offline.** The built game is served from `app://hardwood/`, from files bundled with the app, with no network requests.
- **Saves to files.** Saves go to real files in the app data folder instead of browser storage (see below).
- **Owns display mode and interface scale.** Bigger monitors get a larger interface, not smaller text (see "1440p, 4K and ultrawide monitors" below). On a first launch the packaged build starts fullscreen, which is the PC sports-game convention. Settings → Display mode switches between windowed and fullscreen, and so do F11 and Alt+Enter. The choice and the window size are remembered. The minimum window is 1280×720, and the Steam Deck's 1280×800 is supported.
- **Behaves like a PC game.**
  - It runs as a single instance, so two copies cannot write the same saves.
  - Links outside the game open in the default browser.
  - The packaged build has no menu bar and no developer tools.
  - The title screen has **Quit to Desktop**.
- **Recovers from faults.** See "When something goes wrong" below.

## Save files

| What | Where (Windows) | Format |
| --- | --- | --- |
| Named careers (Load Game slots) | `%APPDATA%\Hardwood Champions\Saves\careers\<id>.hdcareer` | One JSON file per career: latest checkpoint, previous checkpoint and metadata |
| Which career Continue opens | `…\Saves\careers\selection.json` | `{ "current": "<id>" }` |
| Autosave slot and solo player careers | `…\Saves\slots\*.hdsave` | Same packed text the browser build stores |
| Preferences | `%APPDATA%\Hardwood Champions\settings.json` | Key/value JSON |
| Window size, display mode and interface scale | `%APPDATA%\Hardwood Champions\window.json` | JSON |
| Problem reports | `%APPDATA%\Hardwood Champions\Logs\problems.log` | Plain text, newest last |

On Linux and Steam Deck the folder is `~/.config/Hardwood Champions/`. Settings → Save files shows the exact path and has an **Open save folder** button.

**Careers from before the rename.** The program was called Hardwood Dynasty until 23 December 2026 and kept its files in a folder of that name. The first start of Hardwood Champions copies the earlier `Saves` folder, `settings.json` and `window.json` across, checks the copy, and only then uses it. The earlier folder is only read, never changed. If the copy fails (a full disk, say), the game keeps using the earlier folder, notes why in the problem report, and tries again next time. The rules are in `desktop/earlierFolder.cjs`. The app ID, save keys and file types keep their original names.

How saves are kept safe:

- **Atomic writes.** Every write goes to a temporary file, is flushed to disk, then renamed over the original. A crash or power cut leaves the old file or the new one, never a half-written file. Leftover temporary files are cleared at the next start.
- **A previous copy.** The version a write replaces is kept beside it as `<file>.prev`. Named careers also keep their previous checkpoint inside the file, which is what Load Game → Recover uses.
- **Deleting is reversible.** A deleted career is renamed to `<file>.deleted`, not destroyed.
- **Failures are reported.** A failed write (disk full, read-only folder) leaves the existing file untouched, and the game says so. For example: "Career not saved. The disk is full. Free some space, then save again."
- **Damaged files don't block start-up.** A damaged career file does not stop the game starting. The game explains the problem, and the `.prev` copy is still there.
- **Bad settings fall back.** An unreadable `settings.json` is kept aside, and the last good copy is used instead.

Browser careers do not move across automatically. Use **Export** in the browser build, then **Load Game → Import** in the desktop build. The existing import migrates older save versions.

**Steam Cloud (not set up yet).** When the Steamworks app exists, use Auto-Cloud with root `WinAppDataRoaming` and the subfolder `Hardwood Champions/Saves`, matching `*.hdcareer`, `*.hdsave` and `selection.json`. Do not sync the rest of the folder, which holds Chromium caches.

## Controller (console-style)

These controls work in every build, browser included. They follow the conventions of console sports and management games.

| Input | Action |
| --- | --- |
| D-pad / left stick | Move focus. Up and down stay inside the sidebar or the page; left and right cross between them. |
| A / ✕ | Select. On a dropdown or number field, A opens it, the D-pad changes the value, A keeps it and B restores the old value. |
| B / ○ | Back, close a dialog, or return to the Dashboard |
| X / □ | Delete a character while the on-screen keyboard is open |
| Y / △ | Jump to the Continue button (Advance One Day, Go to match day, Go to playoffs) from any front-office page. Where the Continue button is hidden, Y jumps to the page's own next action instead: the next playoff game on the Playoffs page, the first choice of a board meeting or Governor briefing that is due on Board & Finance, or Keep Plan at half-time. A then confirms it. In a live match Y plays and pauses straight away. |
| LB / L1 | Focus the front-office menu |
| RB / R1 | Jump to the current page's actions |
| LT / RT (L2 / R2) | Previous or next front-office page |
| Menu / Options | Open or close Settings |
| Right stick | Scroll long pages and dialogs |

- **Prompt bar.** A bar at the bottom of the career and match screens shows these buttons while a pad is in use, and hides on mouse or keyboard input. A prompt appears only where its button does something: the live match shows Select, Play / Pause, Actions and Scroll.
- **Match screens.** Live coaching and half-time have no menu, so the first press lands on the main action (Tip Off, Keep Plan) and RB returns to it.
- **Controller disconnect.** If the pad in use disconnects while a live match is playing, the match pauses and a notice says so. Reconnecting, or using the mouse or keyboard, clears the notice.
- **Glyphs.** The labels match the pad: A/B with LB/RB for Xbox, ✕/○ with L1/R1 for PlayStation, and A/B with L1/R1 for Steam Input and Steam Deck.
- **Continue button.** Every front-office page has one Continue button in the bottom-right corner; see [the dashboard layout note](GM_DASHBOARD_LAYOUT.md). Y reaches it; the D-pad passes it by, so it never interrupts moving through a page.
- **Focus order.** Up and down visit rows in order, as in TV and console UI toolkits, so a control alone on a row is never skipped. Within rows that overlap, a control in line with the current one wins. Leaving a full-width control lands on the first control of the next row.
- **Dropdowns and number fields.** Closed, they are passed over like any other control, so a row of them does not trap left and right. In a number field, left and right make small steps and up and down large ones; stepping below the lowest value clears an optional field back to "Auto".
- **On-screen keyboard.** A on a text field (career, club and player names, searches, kit chest text, feedback) opens a keyboard. The D-pad moves between keys, A types, X deletes, **Done** keeps the text, and B or Menu cancels and restores the old text. It writes into the real field as the player types, so searches filter live and each field keeps its own length limit. A physical keyboard still types while it is open. It is the game's own keyboard, so it does not need Steam's.
- **Scrolling tables.** A scrolling region that holds controls is not a pad stop itself; the D-pad goes straight to the controls inside it. Before this, the minutes caps on the Staff page could not be reached by pad.
- **Tests.**
  - `test/browser/gm_controller_pages.py` plays the Today card, Inbox, Board & Finance and the Staff minutes caps by pad at 1920×1080 (Xbox), 1280×800 (Steam Input, in both the Compact and TV layouts) and 1280×720 (DualSense).
  - `test/browser/gm_controller_reach.py` maps every D-pad move on the title and setup screens, all 18 front-office pages, Settings, the phone and a player profile, and fails if any control cannot be reached (494 controls). It runs at 1280×800 in the Compact and TV layouts.
  - `test/browser/gm_controller_match.py` plays the live match and half-time screens by pad, including the disconnect pause, at 1280×800 (TV layout) and 1920×1080.
  - `test/browser/gm_controller_keyboard.py` names a career and searches the inbox with the on-screen keyboard at 1280×800 (TV layout) and 1280×720.
- **Not covered.** The on-screen keyboard has letters, digits, space and `' , . -` only, and always adds at the end of the text. The pad tests use an emulated standard-mapped pad; no physical pad has been tried, and a real disconnect has not been tried.

### Keyboard

Mouse is the main input on a PC, with a few keys that mirror the pad:

| Key | Does | Pad equivalent |
| --- | --- | --- |
| Arrow keys | Move between controls | D-pad |
| Enter | Select | A |
| Escape | Back, or close a dialog | B |
| Space | Jump to the day's main action; pressing it again presses that action. In a live match it plays and pauses straight away | Y |
| Q / E | Previous / next career page | LT / RT |
| F11 or Alt+Enter | Fullscreen or windowed (desktop build) | |

The shortcuts are off while typing in a field, with Ctrl, Alt or Shift held, and inside the pad keyboard. Space only acts when nothing is selected, so a focused button, tick box or scrolling table keeps its own Space. `test/browser/keyboard_shortcuts.py` covers this. Keys cannot be rebound yet.

### Big screens and Steam Deck

- **TV layout on first start.** Steam sets `SteamDeck=1` on a Steam Deck and `SteamTenfoot=1` in Big Picture mode. When either is set and the player has not chosen a layout, the game starts in the TV layout (20px base text instead of 14px). Settings → Interface layout changes it, and the choice is kept. `HARDWOOD_BIG_SCREEN=1` does the same, for testing.
- **Smallest text.** Valve's Deck guidance asks for text of at least 9px at 1280×800. The smallest label across the career pages measured 8.7px in the Compact layout. It is now 10.1px in Compact and about 14px in TV, before any Text size setting.
- **Week strip.** In the TV layout the seven-day strip fits the screen, so game day is visible without scrolling at 1280 wide. On screens up to 900px tall it scrolls away with the page instead of staying pinned, which used to cover a fifth of a Deck screen.
- **Test.** The desktop end-to-end test starts once with `SteamDeck=1` and checks for the TV layout. Real Deck hardware is not checked.

### 1440p, 4K and ultrawide monitors

The game is laid out for a 1920×1080 window. Before this, a bigger monitor only made everything smaller: at 2560×1440 the text was 14px and the league table stretched 2,300px between a team's name and its numbers.

- **Interface scale (desktop build).** Settings → Interface scale is **Auto** unless the player picks a size. Auto enlarges the whole interface by the same factor in each direction, so a larger screen shows the 1080p layout bigger and sharper: 133% at 2560×1440, 200% at 3840×2160, and 100% at 1920×1080 or smaller. The height decides on an ultrawide screen (3440×1440 is 133%), so the layout gains width and never loses height.
- **Chosen sizes.** 100%, 110%, 125%, 150%, 175%, 200%, 250% and 300% are offered up to the largest that still leaves the game its minimum 1280×720 of room in the current window. The choice is kept in `window.json`. A choice too big for a smaller window is applied at that window's limit and shown as such.
- **Ultrawide (all builds).** Past 2,200px of width the career pages sit in a centred column about 2,040px wide and the sidebar stays at the screen edge. The TV layout's larger text is not capped at those widths. The title and match screens were already centred.
- **Windows display scaling** (125% or 150% in Windows settings) multiplies with this. The window's size is measured in scaled units, so Auto should still land on the 1080p layout, but that has not been tried on a real Windows display.
- **Tests.** `test/desktop-ui-scale.test.mjs` covers the sizing rules. The desktop end-to-end test grows the window to 2560×1440 where the screen allows, checks the page really is laid out at the scaled size, picks a size in Settings and checks it survives a relaunch. `test/browser/ultrawide_layout.py` checks the centred column on eight pages at 2580×1080 and 3440×1440, and that 1920×1080 and the TV layout still fill the screen.

Screenshots: [docs/screenshots/desktop-controller](screenshots/desktop-controller).

## When something goes wrong

A fullscreen game with no menu bar must never leave the player looking at a blank window.

- **A screen that cannot be drawn** shows a recovery screen instead (web and desktop). It says the fault wrote nothing to the career, and offers **Restart Game**, **Copy Problem Report**, and on desktop **Open Saves Folder** and **Quit to Desktop**. Restart Game is focused, so A on a pad or Enter restarts. After a restart, Continue opens the last checkpoint; Load Career → Recover previous checkpoint opens the one before it.
- **The game window's process dying** (out of memory, a graphics driver fault) restarts the game at its menu with a one-line notice. If it dies again within 30 seconds the game closes with a message instead of looping.
- **Problem reports.** On desktop each of these, and any other uncaught fault, adds an entry to `Logs/problems.log` in the app data folder. An entry holds the time, game version, operating system, window size, the error and where in the code it happened. It is built from the fault, not the career: the save, the career name and local folder paths are not added to it. The log is capped at about 1 MB (one older file is kept) and at 40 entries per session. Nothing is uploaded; a player has to send the file themselves.

## Commands

From the repository root, `npm ci` and `npm test` are unchanged. For the desktop shell:

```sh
cd desktop
npm ci                 # Electron 45.7.0 + electron-builder 26.18.0, pinned by desktop/package-lock.json
npm run dev            # builds the web game, then opens it in Electron (windowed in development)
npm run pack:win       # release/win-unpacked/Hardwood Champions.exe (a Steam depot is this folder)
npm run pack:win:details   # the same, run on Windows: also writes the icon, name and version into the .exe
npm run pack:linux     # release/linux-unpacked/hardwood-champions
npm run test:e2e       # end-to-end desktop test (needs a display: xvfb-run -a on Linux)
npm run test:packaged  # starts the packaged game for this platform and plays a disposable career
SOAK_SEASONS=25 npm run test:soak   # plays many seasons through the game's screens and records save size, timings and memory
```

Containers that run as root also need `ELECTRON_EXTRA_ARGS=--no-sandbox` for the tests. Set `HARDWOOD_DATA_DIR` to point a run at a disposable data folder.

`npm run pack:win` leaves the `.exe` unedited (`signAndEditExecutable: false`), so it builds on Linux without Wine, but Windows then shows the file as "Electron". `npm run pack:win:details` on Windows writes the icon, game name and version into it. Neither signs the executable.

### CI and the Windows download

`.github/workflows/build.yml` runs two desktop jobs on every pull request and on `main`:

- `desktop` (Linux): the end-to-end test, then it packages the Linux folder and runs the packaged smoke test.
- `desktop-windows` (Windows): the same end-to-end test, then it packages the Windows folder with the `.exe` details, runs the packaged smoke test against `Hardwood Champions.exe`, and keeps the folder as a download.

The download is the artifact **Hardwood-Champions-Windows-unsigned** on the workflow run's page in GitHub Actions. It is kept for 14 days. Unzip it and run `Hardwood Champions.exe`. It is unsigned, so Windows SmartScreen will warn before it starts. It is a playtest build, not a release.

## Verified so far (Linux container, virtual display)

- **Problem log unit tests.** `test/desktop-problem-log.test.mjs` (part of `npm test`) has 4 tests: entries are appended with build details, control characters and oversized entries are tidied, the log rolls over once, and a log that cannot be written reports it instead of throwing.
- **Unit tests.** `node --test test/desktop-file-store.test.mjs` (part of `npm test`) has 9 tests covering:
  - keys round-tripping to file names
  - persistence across restarts
  - `.prev` copies
  - crash leftovers being swept
  - disk-full refusal without overwrite
  - recoverable deletes
  - unreadable-settings fallback
  - named career add/list/checkpoint/select/delete
  - path-escape refusal
  - damaged career files
  - a non-ASCII data path
- **End-to-end test.** `desktop/test/desktop-e2e.mjs` runs Electron 45 with a disposable fictional career and a non-ASCII data folder. It covers:
  - a new career writes a `.hdcareer` file, and nothing goes to IndexedDB
  - Quick Sim checkpoints with a previous copy
  - Settings → Fullscreen applies and is remembered on the next launch
  - F11 and Alt+Enter toggle display mode
  - a cold relaunch → Continue opens the same career without rewriting it
  - a simulated disk-full write shows the warning and leaves the file byte-for-byte unchanged
  - a damaged career file still lets the game start, with a message
  - a screen that cannot be drawn shows the recovery screen, writes a problem report and leaves the career file byte-for-byte unchanged; Restart Game then Continue reopens the career
  - a fault that does not blank the screen is only noted in the log
  - a stopped game window restarts at the menu with its notice, and a second stop straight away closes the game. The test raises Electron's own event for this; a really killed window was checked once by hand on Linux and restarted the same way
- **Packaging.** `electron-builder --linux dir` and `--win dir` both produce app folders. The packaged Linux build launched fullscreen at 1280×800 with no page errors.
- **Packaged smoke test.** `desktop/test/packaged-smoke.mjs` starts the packaged game from another folder, with a non-ASCII data folder. It covers:
  - the package carries its own web build and reports itself as packaged
  - it starts fullscreen with no menu bar and no developer tools
  - no bundled image is broken, and the game makes no network request at any point
  - a new disposable career writes a `.hdcareer` file, and Quick Sim checkpoints it
  - a cold relaunch → Continue opens the same career without rewriting it
  - Quit to Desktop closes the game

- **Long-career soak.** `desktop/test/soak.mjs` (not in `npm test` or CI; about 25 minutes for 25 seasons) plays a disposable Bristol career season after season through the game's own screens: Finish Regular Season, Simulate To Season End, renew what the budget allows, sign free agents through Contract Offers when the squad is short, Start Season N+1. It quits and cold-relaunches at chosen seasons and checks Continue reopens the season the career had reached. It fails on any page error or problem-log entry. A run on 17 December 2026 (revision 15e70e3, Electron 45 on a virtual Linux display, so the times are for this container, not a player's PC):
  - 23 seasons, then the board ended the contract after a 4–18 season (the script renews whoever it can and signs cheap free agents, so the squad declined). The job centre opened normally. 0 page errors, 0 problem-log bytes.
  - The career file stayed between 1.03 and 1.20 MB (1.04 MB after season 1, 1.18 MB after season 23); the saves folder, with the previous copy, stayed under 2.4 MB.
  - Finish Regular Season took 1.9 s in season 1 and 2.7–2.9 s by seasons 21–23; the playoffs 0.4–0.6 s; Start Next Season 0.2–0.4 s.
  - Cold relaunch after seasons 1, 5, 10, 15 and 20: 0.5 s to the title screen and 0.2 s from Continue to the career every time.
  - The JavaScript heap moved between 45 and 142 MB with no steady climb.
  - Pages that keep growing: the Summary page draws every past season, so it went from 660 to about 5,100 page elements and from 90 to 180 ms to open. Other pages stayed between 75 and 185 ms.
  - Fixed after that run: past seasons on the Summary page are now drawn only when opened. A 6-season re-run went from 660 to 675 page elements (it was 660 to 1,720 over the same seasons before).

## Verified on Windows (CI only)

Commit `fca00b7` ran the `desktop-windows` job on a GitHub-hosted Windows Server 2025 machine. On it:

- `npm ci` and the web build work on Windows. They did not before: the lockfile listed only the Linux build tools.
- The end-to-end test above passed in full, with saves under a non-ASCII temporary folder.
- `Hardwood Dynasty.exe` was packaged and passed the packaged smoke test.

That is a clean server image driven by a test, not a person playing on a home PC. See the list below for what it does not cover.

## Not verified yet

- A person playing the Windows build on a consumer Windows 10 or 11 PC, including a real graphics card and monitor, a profile folder with non-ASCII characters, OneDrive-redirected folders, antivirus scanning and the SmartScreen warning.
- The Steam client, depots, Steam Cloud and Steam Input glyphs from Steamworks.
- Steam Deck hardware. Text fields now use the game's own on-screen keyboard, so Steamworks `ShowFloatingGamepadTextInput` is not needed for them; nobody has tried it on a Deck.
- Real 1440p, 4K and ultrawide monitors, and Windows display scaling. Interface scale was checked in windows of those sizes on a virtual Linux display, and in a 2560×1440 window on the Windows CI machine (Auto gave 133% there too). Neither is a physical monitor.
- Physical Xbox and PlayStation pads. The controller tests emulate standard-mapped pads in Chromium.
- Installer, upgrade and rollback between versions, code signing, and load time on low-end hardware.
