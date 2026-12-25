# International & development foundations candidate

Base: `e0f403f2311c810dd22661a4e379c4be3e68d259`. Consolidated source map; all underlying source references and limitations stay in individual documents.

| Original PR | Exact source head | Official-source notes and boundaries | Native regression |
|---|---|---|---|
| #298 | `df87664f86d00ad2bee5a4bfa7b4c7290fbd264b` | [ARGENTINA_REGISTRATION_2026_27.md](ARGENTINA_REGISTRATION_2026_27.md) | `test/argentine-registration.test.mjs` |
| #304 | `507e4b0070e09e19a002d7b0bf3df1b847ecdc71` | [ARGENTINA_PYRAMID_2026_27.md](ARGENTINA_PYRAMID_2026_27.md) | `test/argentine-pyramid.test.mjs` |
| #305 | `c02df9aecd184162e7b7fa815f4d3b35490c1a3f` | [GREECE_COMPETITIONS_2026.md](GREECE_COMPETITIONS_2026.md) | `test/greek-super-cup.test.mjs` |
| #308 | `dddbde47af475b92571c59617074eab69ead6dd0` | [GREECE_REGISTRATION_2026.md](GREECE_REGISTRATION_2026.md) | `test/greek-registration.test.mjs` |
| #309 | `d7ad1ea75972bbbd400261a2a9b08718601fe34d` | [GREEK_ELITE_2026.md](GREEK_ELITE_2026.md) | `test/greek-elite.test.mjs` |
| #299 | `cffd997b085cd62bb5ccfd141f4552e718117a2e` | [DEVELOPMENT_PATHWAYS_2026.md](DEVELOPMENT_PATHWAYS_2026.md) | `test/development-league.test.mjs` |
| #310 | `a98269f13a9fdcdfc1614adb0b211cb129ed4ab8` | [DEVELOPMENT_COURT_RULES_2026.md](DEVELOPMENT_COURT_RULES_2026.md) | `test/development-court-rules.test.mjs` |
| #303 | `6da3a243f13ce84ddbf6f642a43642da814d17cb` | [COLLEGE_EXPANSION_2026.md](COLLEGE_EXPANSION_2026.md) | `test/college-expansion.test.mjs` |

#310 is incremental from #299, not an additional copy of its earlier changes. All eight deltas applied with three-way checks. No public routes, new leagues on the career picker, promotion or registration activation, existing career migration, or logo/licensing change. Argentina registration is inactive without explicit proof-gated policy; lower-tier rollover is not called by live careers. Greek and US development/college engines are guarded prototypes, not claims of rulebook completeness. New reserve-only rules opt in exclusively through private recipe and reserved IDs, and previous senior/college/FIBA matches retain prior rules. This candidate intentionally excludes international cup/calendar work from #295, #302, #306, #301 and #307.
