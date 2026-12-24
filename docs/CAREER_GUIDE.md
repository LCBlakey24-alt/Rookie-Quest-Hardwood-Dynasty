# Optional career guide

After the first successful new-club appointment, the Career toolbar offers **Tutorial**. It is never a blocking popup: a player can ignore or close it, use the seven-step walkthrough, or choose Skip/Finish to dismiss the first-career invitation. The Help/book button stays available and opens the topic for the current GM screen, with a topic selector for the rest of the game and direct navigation to available GM pages. College and draft topics appear only in NABL careers.

The guide stores only a local presentation preference (pending/dismissed); it does not write anything into saved career data or advance time. Existing career saves without this preference do not automatically receive a new tutorial prompt. Closing without Skip/Finish preserves the invitation. Controller A/B, Escape, keyboard navigation and touch use a native modal dialog. Short landscape phones and large-text layouts can scroll the guide when necessary instead of clipping content.

When adding a GM page, update the contextual chapter list in `src/game/careerGuide.ts`; `test/career-guide.test.mjs` compares the actual navigation list to help topics. Only explain features that are currently available. Do not describe planned console publishing, native phone packaging or unavailable online play as shipped.
