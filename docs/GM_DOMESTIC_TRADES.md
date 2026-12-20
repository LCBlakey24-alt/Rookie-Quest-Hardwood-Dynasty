# Domestic player swaps

In the review branch, **Transfer market → Domestic swaps** opens the Trade Centre. Propose one contracted player in exchange for one on another club’s core roster. Both clubs must be in the same current competition. A promotion or relegation in Spain changes which clubs you can approach. The [transfer market](TRANSFER_MARKET.md) handles fees, loans and cross-league moves.

Your league’s registration deadline applies. The British window runs through round 16. Other competitions use two thirds of their scheduled rounds, rounded to the nearest round including byes. No decisions can be taken during a match. The squad, wage and minutes checks include returning loans. Pending extensions, current loans, players already moved this season and separate draft and free-agent registrations are excluded.

The rival GM weighs squad depth, player value and wages. They can agree, decline or suggest a different player. [The GM inbox](GM_TRADE_INBOX.md) and Trade Centre share one dated conversation. Load a counteroffer to review it before resubmitting. A medical you request can block confirmation if it fails, is refused or becomes stale. An offer closes if another deal changes either registration.

Confirmation updates both rosters, market exclusions and the trade log together. Identity, contract, injury and progression follow each player. Completed performances remain with their original club. A player who moves after one game cannot play a second time in a fixture still pending from the same round.

Use `test/browser/gm_trade_inbox.py` for the Bristol–Glasgow conversation and `test/browser/league_trades.py` for examples outside Britain.
