# Trade conversation in the GM inbox

Status: first version implemented locally (December 2026). It has not been verified in a release candidate or live.

A BSBL player swap now reads as one dated conversation. The GM phone's trade email and the Trade Centre's correspondence panel both show it. Each entry states who said it and what kind of statement it is:

| Entry | Author | Standing |
| --- | --- | --- |
| Your offer | You | Fact |
| Accept, counter or decline | Rival GM | Decision |
| Sales line about the player | Rival GM | Claim (not independently verified) |
| Scout read of that claim | Named scout | Opinion |
| Medical inspection | Named medical reviewer | Assessment |
| Registered, withdrawn, refused or lapsed | League office or you | Fact |

In the phone, the conversation is laid out as an email chain, with a *To:* line, greeting and sign-off on each message, and your confirmation email before the registration notice. Each reply button shows the email it sends. See [GM_PHONE_AND_BROWSER_SAVES.md](GM_PHONE_AND_BROWSER_SAVES.md#phone-button-notifications-and-reply-tone-december-2026).

Dates use the club calendar (`Season S · Week W · Day`). Saves from before this change, without recorded dates for scout reviews, leave that entry undated.

## Next actions

Actions come from the same rules as the Trade Centre (`src/game/clubTrades.ts`), built in `src/game/tradeConversation.ts`. Each action carries the offer number, so a message about a replaced offer cannot touch the new one. The engine ignores the action, and so does the App handler.

- Awaiting reply: review the offer or withdraw it.
- Counter: *Revisit terms with …* opens the Trade Centre with the requested player loaded. You can also walk away.
- Declined: the decline is the outcome. There is nothing to withdraw, and the GM can send a new offer from the Trade Centre.
- Accepted in principle: ask the scout about the claim, ask for a medical, confirm the swap, or walk away. Confirmation is disabled if the swap no longer passes Trade Centre checks, the medical failed, or the medical is stale (the squad has played since). Without a medical on file, confirming means accepting the availability risk.

When a medical is requested again, the earlier result stays in the thread, marked *Out of date*. A refusal closes the offer and is shown as a refusal, never as a diagnosis. Private injury details never appear in the conversation.

A replaced offer moves to a read-only *Earlier offers* list with its final status (an open offer from an earlier season shows as lapsed) and the number of the offer that replaced it. The list keeps the last eight. The outcome appears once and is preserved through save/reload. Old saves without the new optional fields (`pastTradeOffers`, `closedAt`, `medicalHistory`) still load and act as before.

## Scope

BSBL only. All 12 BSBL clubs get the supported route. The other 278 stock clubs have no trade window, no trade conversation and no trade action. Free Agents and Contract Offers are unchanged.

## Verification

- `test/trade-conversation.test.mjs` covers:
  - successful, refused, failed, stale, withdrawn and replaced offers
  - a repeated confirm
  - a JSON round trip
  - all 12 BSBL clubs and the 278 other stock clubs
- `test/browser/gm_trade_inbox.py` runs against a built preview, with Bristol in the phone thread:
  - scout, medical, then a double-clicked confirm, giving exactly one completed trade
  - after a reload, the outcome is shown once in the Trade Centre
  - a counter leads to *Revisit terms* (prefilled), then *Withdraw offer*
- Untested: phone-sized viewports and touch input.

## Screenshots

Captured from the built game (Bristol, 1440×900): [docs/screenshots/gm-trade-inbox](screenshots/gm-trade-inbox/).
