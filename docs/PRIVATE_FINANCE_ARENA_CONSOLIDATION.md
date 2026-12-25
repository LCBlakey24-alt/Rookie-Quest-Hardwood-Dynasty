# Consolidated finance / arena foundations — private trials only

Base: e0f403f2311c810dd22661a4e379c4be3e68d259 (v0.1.11). This is a consolidation of previously reviewed drafts, not public product activation. Existing signed contracts, budgets, fixtures, roster data, save formats and career results must remain as before. Do not describe this branch as production-ready economic or arena gameplay.

## Source preservation

| Draft | Exact source head | Preserved scope |
|---|---|---|
| #287 | `bf893a1d5ee0aede7313ee2354da9e52df68e92e` | league economy references, all-17 wage/skill audit, machine-readable evidence |
| #290 | `7c1a2e82acb8a7bfdee39b42ade60a6b67f1afce` | calibration prototype, stable talent tiers and rare affordable prospects |
| #291 | `ff4bfc76da20547035be6e39b7b077b69372be33` | tagged legacy/synthetic financial policy, draft wage/offer/payroll constraints |
| #293 | `a16fe8d92ce5c2b5637f3aa598f8924f5e4fe7db` | isolated real career fixture, command-replay trial |
| #294 | `6fd975fa9f0bd84d9390e92d652dbe7f4654cead` | 14 native regular/postseason formats, rollout guards |
| #311 | `cf1764d356453657b105337a6e9422c8bd3c661c` | modeled commercial scenarios, native fixture revenue, cash/payroll/staff liabilities |
| #313 | `7a7d86361ab818f325b67a36507b24b8528206ef` | dated approved property rights and installation, staffing, parking/retail/stock, save-codec optional shape |
| #318 | `926c26be48ece6607b88d7be0dfbf77b96c28188` | isolated actual facility-receipt treasury adapter and multi-season liability blocking |

The first six drafts are ancestors of #311, the last two are ancestors of #318; compared individually with zero commits behind. Their terminal stack files were transplanted, not selected piecemeal. Each stack changed only one existing path, `src/data/competitions.ts` and `src/types/careerSave.ts`, respectively. Main blobs exactly matched each stack's own ancestor (`f6c2a924e56887ab84e09313bf2e076ce6745331`, `4a65ef65e5c9eb90ef95345b13449e329a8eab7a`), so these add a non-mutating expanded opening snapshot helper and an optional future venue state field without replacing newer live work. All other code/docs/tests retained from the two terminal tips, except audit release metadata now reads the exact package version instead of hard-coded historic v0.1.9. No test assertion weakened. No new manifest, release, UI or active gameplay call.

## CI consolidation: identical test coverage

The seven draft-only workflows are superseded by `.github/workflows/private-finance-arena-qa.yml`, preserving all nine distinct test files and the opening-audit JSON artifact, without seven redundant full builds. Each suite runs independently against the same exact head; then the full TypeScript/Vite build runs. Existing main Build, browser and other workflows are untouched.

| Former workflow | Exact suites retained |
|---|---|
| league-economy-reference.yml | league-economy-reference; league-opening-audit, upload audit JSON |
| market-calibration-prototype.yml | league-economy-reference; market-calibration-prototype |
| market-financial-policy.yml | league-economy-reference; market-calibration-prototype; market-financial-policy |
| market-trial-career.yml | market-trial-career |
| market-trial-postseason.yml | market-trial-career; market-trial-postseason |
| market-revenue-trial.yml | market-revenue-trial |
| private-venue-treasury.yml | private-venue-treasury; venue-commercial |

## Still gated

These are two deliberately separate experimental layers: #311 uses a scenario market/native-match recipe with modeled commercial assumptions, while #318 consumes *existing* match gate + arena receipts and the canonical #313 venue receipt. Their incompatible membership/market accounting and prior ledger shapes are not silently merged. No second spendable treasury, no legacy parking/theme merchandise double credit, no unapproved installed facility, no duplicate inventory COGS cash deduction, no claiming annual rates as actual historical payroll. Actual payment requires an explicitly audited obligation and current cash. Full unified finance, roster/trade/AI/board approvals/cost receipts/contract calendar and mid-season proration, genuine safe staffing, licensing/rights, 40-year balance and data migration plus native QA remain separate product work. NABL draft and Spanish promotion/relegation still unavailable in private market trial v2. Real-world sources document rules/partial aggregates; simulated values are modeled, not actual accounts or observed salaries.

## Post-review

No old PR is closed or main merged by this consolidation. Retire old branches only after exact target coverage is verified, durable replacement identified and maintainer explicitly approves.
