# Career difficulty (GM coaching)

Choose difficulty alongside the club directory, before accepting a job. It is saved with that career and shown in the club header. Beginning another new career starts on Sixth Man again; changing a selection before accepting does not change an existing career.

| Difficulty | Rival tactical decision-making |
|---|---|
| Rookie | One predictable, legal balanced plan; no matchup adaptation. |
| Sixth Man | Original rival Fast/Transition/Man-to-Man plan. Default for existing saves with no difficulty setting and the new-career default. |
| All-Star | Selects offensive focus for the CPU's actual available lineup, while other instructions remain balanced. |
| MVP | Selects from different offensive and defensive styles using CPU lineup strengths and the opponent's public club style/reputation/positions. |
| Hall of Fame | Compares additional legal pace, defensive and offensive combinations, rebounding/usage choices, and a supported featured set if the CPU has a healthy pair that fits it. |

The opponent profile is an estimate from public club information, not exact hidden player skills, fatigue, private manager instructions, or match RNG. CPU own lineup ratings are read to select a suitable strategy; they are never modified. The heuristic is not a prediction or guaranteed win. In a particular matchup two levels can choose the same plan, and a simpler coach can beat a sophisticated coach. Higher difficulty means more tactical decision-making, not suppressed human ratings or guaranteed monotonic win percentages.

The selected CPU tactic feeds the same actual possession engine and is snapshotted into the match at tip-off (all managed and off-screen GM fixtures). Pre-match win-odds preview uses the same policy with the available roster snapshot; injuries and actual prepared lineups can still alter the plan at tipoff. No engine version change, new random rolls, hidden rating/finance bonuses, or changes to already paused matches.

The first implementation is pre-match tactical decisions only. In-match AI adjustments, opponent-specific scouting reports, staff recruitment, trading and development behavior, and a separately reviewed mapping to the experimental shared-world difficulty are future work.
