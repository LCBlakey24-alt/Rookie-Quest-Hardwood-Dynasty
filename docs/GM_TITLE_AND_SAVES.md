# Hardwood Dynasty GM title screen and saves

The title screen is for GM Mode only. It shows Continue first if a career is open, otherwise New GM Career is first. Settings works before starting a career, and controls display density, motion preference and default focus. Main menu from the dashboard or a paused game returns without changing the current franchise.

There is one active browser save and a rolling backup, not multiple save slots or cloud sync. Continue resumes the current career including a half-time or Coach Live save. Load Game previews both readable slots by club, season, phase and save date. Importing a file reads and previews it without writing; Import and continue is the explicit replacement. An invalid file or failed write does not replace the current career.

New GM Career warns about replacement and offers a file export before club selection. Browsing clubs and going back does not change memory, local storage or RNG; taking charge is the commit. A valid previous primary is written to backup before an intentional replacement. If that protection fails, abort the replacement. If the primary write fails, keep the old primary and attempt to restore the previous backup. A corrupt primary never replaces a known good backup. Restoration protects a still-readable current save in the same way. Do not depend on the rolling backup as a permanent archive; export a file for that.

The opening screen intentionally omits Player Career and future-mode promises. Board expectations and delegation already exist inside the career; a fuller onboarding journey is separate.
