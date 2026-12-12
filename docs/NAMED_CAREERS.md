# Named GM careers

From the title screen, **New GM Career** creates an independent slot when you accept a job. The default slot name is the club name. **Continue** resumes the last selected career; **Load Game** lets you switch, rename, export, or delete an inactive career after confirmation. Files are imported as new slots rather than overwriting anything.

Named careers are stored in this browser and do not sync. Clearing browser data, changing devices or opening a different preview address will not move your careers. Use **Export** and then **Import a save file** to transfer one. Wait for the autosave to finish before closing; if storage fails, the current in-memory session remains exportable.

Each named slot keeps the last completed checkpoint and the previous readable checkpoint. **Recover** opens that previous checkpoint as a separate named career, even if the latest checkpoint cannot be read. It does not roll back or delete the source. IndexedDB transactions keep the slot and active selection consistent, while revision checks stop an outdated tab overwriting a newer checkpoint of the same career.

Existing one-slot browser saves and their rolling backups remain accessible under **Older browser saves**. Nothing migrates or deletes them automatically. Open the original then choose **Make a named copy of current career** to keep playing in the new system; later named autosaves do not change the original.

## Browser regression

Build and serve the game, install Playwright for Python with Chromium, then run:

```sh
GAME_URL=http://127.0.0.1:8786 python test/browser/named_careers.py
```

This uses isolated synthetic careers. It exercises copying a legacy save, switching clubs, refreshing, renaming, export/import, confirmed deletion, corruption recovery, storage quota failure and a stale second tab.
