# Managing player relationships

In a GM career, open **Squad → Dressing room**. Choose a player in the directory, or open **One-to-one** from a player profile or phone contact. A new save is optional. Previous careers start with their existing trust scores.

## Your choices

- **Offer support** or **Challenge player**. Players react according to their personality. Security and loyalty matter to some players, while others respond well to competition. Personal conversations have a three-game cooldown. Trust also reflects earlier phone and media decisions.
- **Promise minutes**. Check the target before committing. Review the rotation in Tactics and check who controls the lineup. The club measures actual playing time across the next three games the player is fit for. An available player who stays on the bench records zero. Injuries pause the review. An existing contractual minutes promise takes priority over the usual role target.
- **Pair players**. Both teammates need five minutes each in at least two of the next three games when both are fit. They can play separate shifts. A successful partnership builds both players’ morale and trust. Each player can have one active partnership, and a pair can start once per season.
- **Respond to a transfer request**. A missed commitment or an extended spell with very little court time can lead to a request. The GM receives an email and a dashboard task. A request pauses renewals. Keep a new three-game commitment to earn a withdrawal, or explore a swap if the British trade window and contract allow it. The existing trade, release, expiry and minimum-squad rules still apply. No player is automatically traded or released.

## Negotiate an extension

Open **Contracts → Negotiate** for an eligible expiring player. Choose annual pay, length and playing time. A player may decline, counter or agree in principle. During talks, the preview shows the effect on projected payroll. The player’s explicit reply is saved. Only signing commits terms to next season. A changing budget, demand or transfer request can block an earlier deal. Revise or withdraw it to free up the negotiation slot. Quick renewal remains available for eligible players on standard terms.

In a fresh Bristol career, offer Ruben Scott £55,000 per year for two years with eight minutes a game. With neutral trust he counters at £65,000. Sign the counter and check that payroll reaches £1,619,000. His current salary stays unchanged until rollover.

## Continuity and verification

The versioned room log is optional under GM communications. It stores the latest 32 decisions and outcomes, recent playing time and active commitments, with the latest 12 outcome emails surfaced on the phone. Returning teammates can finish reviews across seasons. Offers close at season change. A roster exit ends that player’s active review and partnerships. A new club starts a fresh room.

Run `npm ci` and `npm test` from the repository root. For a focused run use `node --test test/dressing-room.test.mjs test/renewal-talks.test.mjs`. The model checks include role and partnership reviews for every playable club.

With Python Playwright, Chromium and the production preview running, run the following. Set `GAME_URL` and `CHROMIUM_PATH` if different from the local preview and Playwright defaults.

```sh
python test/browser/dressing_room.py
python test/browser/renewal_talks.py
python test/browser/season_payroll.py
python test/browser/bristol_career_slice.py
python test/browser/orlando_career_slice.py
```

For the first scenario, set `DRESSING_ROOM_EXPORT` to a fresh JSON path to export a disposable Bristol career at the point of the request. The scenario checks the trade form without submitting a swap, then follows the email back to a private review and restores the player’s role.
