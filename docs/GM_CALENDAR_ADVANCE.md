# GM calendar advance

Dashboard and Schedule have **Advance calendar** for the dated regular season and established offseason training block. Advance a week, a calendar month, choose a date, or choose a scheduled arena opening if that opening lies in the current dated phase.

- Advance reaches the **start** of the selected date. It quick-simulates every unresolved league fixture *before* that date, using the regular match settlement for preparation, league results, transfers, injuries, and match-day money. It does not resolve any game on the date itself.
- Booked club board meetings and league governor briefings stop the advance for a decision instead of being silently missed. An unknown date stops the simulation; a date that a league's prep slots do not represent can land on the nearest reached step, which is shown explicitly.
- Regional scouting and arena projects use the existing game date. Match-linked medical rehab and revenue progress through actual simulated matches, not blank days. During the offseason, scheduled training uses the existing training block and only prior dates are processed.
- Playoffs have no dated season calendar yet. Finish them with the normal bracket controls. Advance does not cross a season rollover, approve construction, settle contracts, or bypass a roster/draft requirement. Existing quick-sim and season shortcuts retain their own behavior.
- No save version change. The existing preparation-day index and offseason training cursor retain the reached position.

Checks: `node --test test/calendar-advance.test.mjs test/fixture-calendar.test.mjs`; `GAME_URL=http://127.0.0.1:4179 CHROMIUM_PATH=/path/to/chromium python test/browser/calendar_advance.py`.
