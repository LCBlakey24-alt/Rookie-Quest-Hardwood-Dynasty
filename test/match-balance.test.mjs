import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { simulateGame } = await mod('simulateGame');
const { BSBL_RULES } = await mod('competitionRules');
const { createSeededRng } = await mod('rng');

// Competitive-balance calibration, measured through the same quick-clock path a
// real BSBL fixture takes (workloads + competition rules). The design rule in
// docs/MATCH_ENGINE.md is that no team is ever a 0% or 100% chance: equal teams
// should produce mostly close games, and even the league's best against its
// worst must lose sometimes. The seeds are fixed, so these runs are exact; the
// bounds still leave room so a future engine retune only fails when the feel of
// the sport actually drifts.
const N = 60;
const options = (seed) => ({ competitionRulesId: BSBL_RULES.id, onCourtFatigue: true,
  homeWorkload: {}, awayWorkload: {}, rng: createSeededRng(seed) });
const series = (home, away, base) => {
  const margins = [];
  const scores = [];
  let awayWins = 0;
  for (let i = 0; i < N; i++) {
    const result = simulateGame(home, away, options(base + i));
    margins.push(result.homeScore - result.awayScore);
    scores.push(result.homeScore, result.awayScore);
    if (result.winnerTeamId === away.id) awayWins++;
  }
  const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
  return { margins, awayWins, meanAbs: mean(margins.map(Math.abs)), meanScore: mean(scores) };
};

test('equal teams split close games instead of trading blowouts', () => {
  const mirror = JSON.parse(JSON.stringify(teams[0]));
  mirror.id = 'mirror';
  mirror.name = 'Mirror';
  mirror.roster.forEach((p) => { p.id = 'mirror-' + p.id; });
  const run = series(teams[0], mirror, 3000);
  assert.ok(run.meanScore > 95 && run.meanScore < 120, `average team score ${run.meanScore.toFixed(1)}`);
  assert.ok(run.meanAbs < 14, `equal-team mean margin ${run.meanAbs.toFixed(1)}`);
  const close = run.margins.filter((m) => Math.abs(m) <= 5).length / N;
  const blowouts = run.margins.filter((m) => Math.abs(m) >= 20).length / N;
  assert.ok(close >= .18, `close games ${(close * 100).toFixed(0)}%`);
  assert.ok(blowouts <= .22, `blowouts ${(blowouts * 100).toFixed(0)}%`);
});

test('the best team beats the worst most nights but never every night', () => {
  const average = (team) => team.roster.reduce((sum, p) => sum + p.overall, 0) / team.roster.length;
  const sorted = [...teams].sort((a, b) => average(b) - average(a));
  const run = series(sorted[0], sorted[sorted.length - 1], 4000);
  const favourite = (N - run.awayWins) / N;
  assert.ok(favourite >= .8, `favourite won ${(favourite * 100).toFixed(0)}%`);
  assert.ok(run.awayWins >= 1, 'the underdog must steal at least one game in the series');
  const mean = run.margins.reduce((sum, v) => sum + v, 0) / N;
  assert.ok(mean > 8 && mean < 26, `favourite mean margin ${mean.toFixed(1)}`);
});

test('a moderate quality gap leaves the underdog a real chance', () => {
  const average = (team) => team.roster.reduce((sum, p) => sum + p.overall, 0) / team.roster.length;
  const sorted = [...teams].sort((a, b) => average(b) - average(a));
  const run = series(sorted[0], sorted[5], 5000);
  const upsets = run.awayWins / N;
  assert.ok(upsets >= .08 && upsets <= .45, `underdog won ${(upsets * 100).toFixed(0)}%`);
});
