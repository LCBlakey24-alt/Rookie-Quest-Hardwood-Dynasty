# Setting the game up in Steamworks

What to enter once the Steamworks account exists, and what the game already does about each item. Nothing here has met a real App ID yet: **none of it is verified on Steam.** The parts marked "tested" were tested without Steam, as described.

## 1. App ID and depots

1. Create the app in Steamworks. Note the App ID and, under SteamPipe → Depots, the depot ID for Windows (and Linux if you ship it).
2. Put them in [`desktop/steam.json`](../desktop/steam.json). `0` means "not set". Nothing about Steam runs until the App ID is there.
3. Add the Steam library, once you have accepted Valve's SDK agreement: in `desktop/`, run `npm install --save-exact steamworks.js@0.4.0` and commit the change. It is left out for now because it carries Valve's own `steam_api64.dll`, which that agreement covers.
4. Installation → General: set the Windows launch option to `Hardwood Champions.exe` and the Linux one to `hardwood-champions`. No arguments are needed.

Tested: with the library added and an App ID set but no Steam running, the packaged Linux game starts and plays normally.

## 2. Uploading a build

```bash
cd desktop
npm run pack:win:details        # on Windows, so the .exe gets its icon and details
npm run pack:linux              # only if you ship Linux
cd ..
node scripts/steam_build.mjs            # rehearsal: Steam checks everything, uploads nothing
node scripts/steam_build.mjs --upload   # the real thing, from a clean commit
```

The script writes the SteamPipe file and prints the `steamcmd` line to run. It never asks for a password, never uploads by itself and never makes a build live: you choose that on the app's Builds page. It stops if an ID is missing, the package is incomplete, or the package holds something players should not get (a save, a debug file, `steam_appid.txt`). Use a separate Steam account with only the build permissions for uploads. Valve's guide: [Uploading to Steam](https://partner.steamgames.com/doc/sdk/uploading).

## 3. Cloud saves

Use Auto-Cloud. The game needs no code for it. Under Cloud, allow 300 files and 256 MB per player (a career is about 1.2 MB after 23 seasons), then add three root paths, all with OS set to *All* and Recursive off:

| Root | Subdirectory | Pattern |
| --- | --- | --- |
| `WinAppDataRoaming` | `Hardwood Champions/Saves/careers` | `*.hdcareer` |
| `WinAppDataRoaming` | `Hardwood Champions/Saves/careers` | `selection.json` |
| `WinAppDataRoaming` | `Hardwood Champions/Saves/slots` | `*.hdsave` |

If you ship the Linux build, add one root override: original root `WinAppDataRoaming`, OS Linux, new root `LinuxHome`, add path `.config`, Replace Path off.

Settings are left out on purpose, so a Steam Deck keeps its TV layout and a desktop keeps its own. Leave Dynamic Cloud Sync off: the game does not reload a career that changes while it is open. Two Steam accounts that share one Windows login also share the save folder. Valve's guide: [Steam Cloud](https://partner.steamgames.com/doc/features/cloud).

To check: play on one computer, close the game, wait for Steam to finish syncing, then open it on another. Do the same with the first computer offline, and see what Steam's conflict window offers.

## 4. Achievements

Enter the 23 in [`packaging/steam/ACHIEVEMENTS.md`](../packaging/steam/ACHIEVEMENTS.md) with their pictures, then publish the change in Steamworks. The game unlocks each one when it is earned, sends anything earned offline at the next start, and takes in what the account already had from another computer.

Tested: with a stand-in for Steam, both directions, including Steam failing part-way. The real library's calls are untested.

## 5. Overlay

When Steam starts the game on Windows, the Steam library switches the game to a drawing mode the overlay can appear in. On Steam Deck the overlay is drawn by the system. **Untested.** Check Shift+Tab in the menus and during a live match, in full screen and in a window. If it does not appear, or the game stutters, the overlay can be left out by removing the `electronEnableSteamOverlay` line in `desktop/steam.cjs`; achievements keep working.

## 6. Controller and Steam Deck

- Choose Steam's **Gamepad** template as the default configuration. The game reads a normal gamepad, has its own on-screen keyboard and shows the pad's button names.
- Do not tick "Full Controller Support" until someone has finished a season on a real pad. So far the pad has only been simulated.
- Valve tests the Linux build first if there is one, and tries the Windows build if it does not do well. Shipping Windows only at first means one build to test. [Compatibility review](https://partner.steamgames.com/doc/steamdeck/compat) asks for the whole game on the pad, matching button pictures, text at least 9 pixels high at 1280 × 800, and 30 frames a second.

## 7. Store page

The pictures, trailer and text are in [`packaging/steam/store`](../packaging/steam/store/README.md).

## 8. The demo

The demo is a build of its own, not a setting, so it cannot be switched into the full game. `npm run build:demo` makes it. It lets a player take any club in any league, with every office page open, and play the club's first **eight games**, live or quick. It then shows how the start went, what the full game adds and a wishlist button. Nothing after the eighth game can be played. Solo career is left out.

1. In Steamworks, open the full game's page and add a demo to it. The demo gets an App ID and depots of its own. Put them under `demo` in [`desktop/steam.json`](../desktop/steam.json). The wishlist button uses the full game's `appId`. Until that is set, the button is replaced by a line of text.
2. Package and upload it with `npm run pack:win:demo` in `desktop/`, then `node scripts/steam_build.mjs --demo` (add `--upload` for the real thing). The script refuses a package that holds the other edition.
3. Cloud: both editions use the same save folder, so a career started in the demo is there when the full game is installed on the same computer. For it to follow the player to another computer, set the demo's Cloud page to share the full game's cloud storage.
4. Leave achievements off for the demo. What a player earns in it is kept on the computer, and the full game unlocks it at its first start.

Tested in a browser with both builds: the limit, a reload, a match left half way, the career carried into the full game and back ([`test/browser/demo_edition.py`](../test/browser/demo_edition.py)). **Not tested:** anything with a real App ID.

Dates to plan around, read in December 2026 and worth checking again: there is no February 2027 Next Fest. The next one runs **14–21 June 2027**. Registration closes on **25 April 2027**, and the store page and demo must be in review by **10 May**. A game can join only one Next Fest. Valve's pages: [June 2027 Next Fest](https://partner.steamgames.com/doc/marketing/upcoming_events/nextfest/june_2027), [Demos](https://partner.steamgames.com/doc/store/application/demos), [Coming Soon pages](https://partner.steamgames.com/doc/store/coming_soon).
