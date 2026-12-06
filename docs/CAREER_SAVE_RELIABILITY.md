# Career save reliability

Every autosave produces a snapshot of the actual open career. The browser write, backup write and export are separate operations. If the browser rejects the primary write, the screen keeps the last confirmed timestamp, leaves both stored copies alone, and provides **Export Current Career**, including during a paused game. If the primary succeeds but backup rotation fails, the new primary is still confirmed and the previous backup stays in storage. The game will not delete a usable backup to retry a write.

The version 12 save format stores each embedded crest once, even when shared by main/mini artwork or by a pending match. Older JSON saves with inline crests still import. New large uploads are resized for the game; small images retain their format. App preferences do not prevent the career or export controls opening when browser storage is disabled. Save files still belong to one local browser profile; this is not cloud sync or multiple save slots.

Verification scenarios:
- Inject a primary quota failure with an existing primary and backup. Verify no change to stored bytes, an explicit warning and current half-time export. Import that file into a fresh profile and verify the completed result matches the open career.
- Inject a backup-only failure. Verify the new primary is saved and the older usable backup remains. Block storage completely and verify the game opens and can export the live career.
- Upload valid PNGs near the editor limit and verify one crest asset for a single upload, two for different images, and no extra copies at half-time. Verify old JSON with large inline data round-trips.
- Repeat the opening match, mid-game reload, full season and offseason rollover for a high-budget club, a small club and a custom club, with hands-on, delegated and mixed management. Verify game counts, box score totals, non-duplicated rosters, archives and contract years.
