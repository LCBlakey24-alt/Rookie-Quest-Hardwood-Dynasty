import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = path => vite.ssrLoadModule('/src/' + path + '.ts');
const { competitions } = await load('data/competitions');
const { seasonPayroll } = await load('game/seasonPayroll');
const { renewPlayerContract, MIN_ROSTER_SIZE } = await load('game/contracts');
const { establishMarketBaseline, replacementWageLimit } = await load('game/freeAgentMarket');
const { getSigningWageLimit } = await load('game/freeAgents');
const { projectOffseasonRoster } = await load('game/contractOffseason');
const bristol = competitions.BSBL.teams.find(team => team.name === 'Bristol Breakers');
const orlando = competitions.NABL.teams.find(team => team.name === 'Orlando Comets');
const baseline = (team, league) => establishMarketBaseline({ competitionRulesId: league.id, clubBudgetVersion: 1 }, team);

test('every club uses the same budget as player offers and the same commitments as rollover', () => {
  for (const league of Object.values(competitions)) for (const team of league.teams) {
    const history = baseline(team, league);
    const plan = seasonPayroll(team, history, 1);
    const next = projectOffseasonRoster(team);
    assert.equal(plan.budget, getSigningWageLimit(team, replacementWageLimit(history, team)), team.name);
    assert.equal(plan.wages, next.projectedWages, team.name);
    assert.equal(plan.required, next.shortage, team.name);
    assert.equal(plan.room, plan.budget - plan.wages, team.name);
  }
});

test('a signed renewal replaces an expiring salary once, while a planning target does not change a contract', () => {
  const history = baseline(bristol, competitions.BSBL);
  const source = structuredClone({ bristol, history });
  const original = seasonPayroll(bristol, history, 1, 12);
  assert.equal(original.places, 3);
  assert.equal(original.perPlace, 70666);
  const renewed = renewPlayerContract(bristol, bristol.roster.find(p => p.name === 'Ruben Scott').id);
  const after = seasonPayroll(renewed, history, 1, 12);
  assert.equal(after.committed - original.committed, 65000);
  assert.equal(after.perPlace, 73500);
  assert.equal(seasonPayroll(renewed, history, 1).perPlace, undefined);
  assert.deepEqual({ bristol, history }, source);
});

test('retirements, deferred arrivals and excess wages keep the roster minimum separate from the target', () => {
  const players = bristol.roster.slice(0, MIN_ROSTER_SIZE).map((player, i) => ({
    ...player, age: i === 0 ? 50 : 24, contract: { yearsRemaining: 2, annualWage: 300000 },
  }));
  const history = { replacementWageLimit: 1600000 }; // legacy budget
  const team = { ...bristol, roster: players };
  const plan = seasonPayroll(team, history, 1);
  assert.equal(plan.retiring, 1);
  assert.equal(plan.required, 1);
  assert.equal(plan.room, -500000);
  assert.equal(plan.perPlace, 0);
  const arrival = { ...players[1], id: 'new', contract: { annualWage: 0, yearsRemaining: 0 },
    nextSeasonContract: { annualWage: 45000, yearsRemaining: 1 } };
  const updated = seasonPayroll({ ...team, roster: [...players, arrival] }, history, 1);
  assert.equal(updated.required, 0);
  assert.equal(updated.size, plan.size);
  assert.equal(updated.wages, plan.wages + 45000);
});

test('draft reserve waits for completion, ignores duplicate rights and only covers players who fit', () => {
  const roster = Array.from({ length: 13 }, (_, i) => ({ ...orlando.roster[0], id: 'pro-' + i,
    age: 25, contract: { yearsRemaining: 2, annualWage: 100000 } }));
  const team = { ...orlando, roster };
  const order = Array.from({ length: 60 }, (_, i) => ({
    number: i + 1, round: i < 30 ? 1 : 2, teamId: i % 30 === 0 ? team.id : 'other',
  }));
  const prospects = order.map(({ number }) => ({ player: { ...roster[0], id: 'rookie-' + number } }));
  const selections = order.map((pick, i) => ({ ...pick, playerId: prospects[i].player.id }));
  const history = { ...baseline(team, competitions.NABL),
    nablDraft: { season: 2, order, prospects, selections: selections.slice(0, 59) },
    nablRookieRights: [{ season: 1, teamId: team.id, number: 1, player: roster[0] }] };
  const pending = seasonPayroll(team, history, 2, 14);
  assert.ok(pending.draftPending);
  assert.equal(pending.draftWages, 0);
  history.nablDraft.selections = selections;
  const finished = seasonPayroll(team, history, 2, 14);
  assert.equal(finished.draftPending, false);
  assert.equal(finished.players, 14);
  assert.equal(finished.draftPlayers, 1);
  assert.equal(finished.draftWages, 140000);
  assert.equal(finished.room, pending.room - finished.draftWages);
  assert.equal(finished.perPlace, undefined);
});
