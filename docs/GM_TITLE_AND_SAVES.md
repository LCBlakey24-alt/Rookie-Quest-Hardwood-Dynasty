# GM title screen and saves

On the first launch in a browser tab, Rookie Quest Games presents the Hardwood Dynasty wordmark. The silent opening runs for 2.7 seconds. **Skip intro** has focus immediately. Activate it with the controller, keyboard or touch, or press Escape. The menu opens directly when the game or operating system requests reduced motion, when the opening sequence preference is off, or when the intro has already played in this tab.

**New GM Career** opens club selection. Accepting the job creates an independent named career. Before a career exists, this is the first focused title-menu action. Once a career is active, **Continue** takes that place and the title shows the current club, season, phase and save time. Continue resumes the selected career, including an unfinished match.

**Load Game** opens named careers, checkpoints, file import and export. **Settings** works before taking a job and inside a career. Preferences are stored on this browser. **Playtest & feedback** opens a local feedback note that players can copy and share.

See [Named GM careers](NAMED_CAREERS.md) for the save format, legacy slots, recovery and transfer between devices. The launch regression in [title_sequence.py](../test/browser/title_sequence.py) exercises the opening, focus, reduced motion and resuming Bristol.
