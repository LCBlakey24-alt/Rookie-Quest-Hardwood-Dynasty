# Next season’s payroll

In a GM career, open **Contracts → Payroll planner**. Select a squad size from 8 to 14 to see the average annual wage available per opening. This is a comparison tool. It resets on leaving Contracts, commits no money and never releases players. For the actual decision, use the contract rows or **Browse free agents**. Amounts follow the currency selected in Settings.

The forecast counts continuing contracts, agreed deals and renewals. Expiries, retirements and unsigned offers are excluded. NABL draft additions count once the draft closes, in the same priority order and within the same roster limit as the season change. Eligible rights from prior years can fill a place too. A later signing may leave fewer places for rookies.

Budget left compares that forecast with the club’s current signing allowance, including applicable replacement room. Future funding can change. A low-cost signing below the squad minimum may qualify for an exception. Actual approvals and individual terms still apply.

## How rivals plan

- Rivals price the remaining vacancies using interested free agents’ contract terms. They reserve cover for missing positions before optional bench depth. Competing clubs can bid for the same player.
- Existing contracts keep their wages. A rookie takes a roster place and earns their contract wage. Registering them leaves the club’s free-agent bid available. Earlier saves can identify a draft registration from the archived selections when the optional signing source is absent.
- The plan protects eight core players and all five positions. Active deals, including funded rookies, count towards the club’s normal playing squad. Additional bench places can stay open. Generated cover remains available when the club needs a player and the market cannot fill that need within budget.
- Unplaced picks retain their rights under the existing rules. Changes apply to future decisions in an existing save.

## Reproducing the checks

After installing dependencies with `npm ci`, run `npm test`. For focused checks and two complete seasons per career, use the following from the repository root.

```sh
node --test test/rival-planning.test.mjs test/season-payroll.test.mjs
for seed in 4427 7229; do
  GM_SEED=$seed node test/soak/gm-careers.mjs 2 OPS BSBL NABL
done
```

The season output includes each league’s roster size range, cover and market signings, and how many new rival picks joined or remained unsigned. The checks cover reloads, clubs’ budgets, unique registrations, position coverage and rookie ownership. A changed offseason can alter subsequent results and player decisions.

With the production preview running on port 4173 and Python Playwright installed, run `python test/browser/season_payroll.py` and `python test/browser/orlando_career_slice.py`. Set `GAME_URL` and `CHROMIUM_PATH` for a different preview or browser. The Bristol scenario checks a renewal, target changes, a phone viewport, reload, currency and market navigation. The Orlando scenario checks a live draft, the completed forecast and actual wages after the first game of Season 2. Set `OFFSEASON_EXPORT` to a fresh JSON path to keep the disposable Orlando career at the end of the draft.
