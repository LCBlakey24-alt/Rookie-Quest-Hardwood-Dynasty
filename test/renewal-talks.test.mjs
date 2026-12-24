import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { competitions } = await load('data/competitions');
const { lockRosterContracts, getTeamAnnualWages } = await load('game/contracts');
const { projectOffseasonRoster } = await load('game/contractOffseason');
const { seasonPayroll } = await load('game/seasonPayroll');
const { establishMarketBaseline } = await load('game/freeAgentMarket');
const { applyRenewal, currentRenewal, renewalPreview } = await load('game/renewalTalks');
const { encodeLocalSeasonSave, decodeLocalSeasonSave } = await load('game/localSave');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { roomState } = await load('game/dressingRoom');
const club = lockRosterContracts(competitions.BSBL.teams.find(t => t.id === 'bristol-breakers'));
const playerId = 'bristol-9';
const ruben = team => team.roster.find(p => p.id === playerId);
const history = establishMarketBaseline({ ...createEmptyCareerHistory(), competitionRulesId: competitions.BSBL.id,
  clubBudgetVersion: 1 }, club);
const offer = (annualWage, round = 0, yearsRemaining = 2, promisedMinutes = 8) => ({
  kind: 'offer', playerId, round, terms: { annualWage, yearsRemaining, promisedMinutes },
});
const quick = { kind: 'quick', playerId };
const confirm = round => ({ kind: 'confirm', playerId, round });
const apply = (h, action) => applyRenewal(club, h, 1, action);

test('decline, revise, reload and sign the exact counter once, effective only at rollover', () => {
  const source = structuredClone({ club, history });
  const refused = apply(history, offer(1000));
  assert.equal(refused.history.renewalTalk.reply, 'declined');
  assert.equal(apply(refused.history, confirm(1)), null);
  const sent = apply(refused.history, offer(55000, 1));
  assert.equal(sent.team, club);
  assert.equal(sent.history.renewalTalk.reply, 'counter');
  assert.equal(apply(sent.history, quick), null);
  assert.equal(apply(sent.history, confirm(1)), null);
  const save = decodeLocalSeasonSave(JSON.stringify({ version: 12, selectedTeamId: club.id, currentSeason: 1,
    tactics: {}, careerHistory: sent.history, results: [] }));
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave(save)).careerHistory;
  assert.deepEqual(restored.renewalTalk.counter, offer(65000).terms);
  const signed = apply(restored, confirm(2));
  const player = ruben(signed.team);
  assert.equal(signed.history.renewalTalk, undefined);
  assert.deepEqual(player.nextSeasonContract, { ...restored.renewalTalk.counter, status: 'Secure' });
  assert.deepEqual(player.contract, ruben(club).contract);
  assert.equal(getTeamAnnualWages(signed.team), getTeamAnnualWages(club));
  assert.equal(seasonPayroll(signed.team, signed.history, 1).wages, 1619000);
  assert.equal(applyRenewal(signed.team, restored, 1, confirm(2)), null);
  assert.equal(applyRenewal(signed.team, signed.history, 1, quick), null);
  const next = projectOffseasonRoster(signed.team);
  assert.deepEqual(ruben(next.team).contract, player.nextSeasonContract);
  assert.equal(ruben(next.team).nextSeasonContract, undefined);
  assert.deepEqual({ club, history }, source);
});

test('a written offer respects trust, minutes and security, and can be withdrawn without changing wages', () => {
  const low = apply(history, offer(62000, 0, 1, 8));
  assert.equal(low.history.renewalTalk.reply, 'counter');
  const flexible = apply(history, offer(62000, 0, 3, 28));
  assert.equal(flexible.history.renewalTalk.reply, 'accepted');
  const trusted = apply({ ...history, gmCommunications: { trust: { [playerId]: 12 } } }, offer(62000, 0, 1, 8));
  assert.equal(trusted.history.renewalTalk.reply, 'accepted');
  const signed = apply(flexible.history, confirm(1));
  assert.equal(ruben(signed.team).nextSeasonContract.promisedMinutes, 28);
  const withdrawn = apply(trusted.history, { kind: 'withdraw', playerId, round: 1 });
  assert.equal(withdrawn.team, club);
  assert.equal(apply(withdrawn.history, confirm(1)), null);
  assert.equal(ruben(apply(withdrawn.history, quick).team).nextSeasonContract.annualWage, 65000);
});

test('a request arriving mid-talk blocks both signing routes but leaves withdrawal available', () => {
  const sent = apply(history, offer(65000));
  const room = roomState(undefined, club, 1);
  room.players[playerId] = { recent: [0, 0, 0], request: 'broken' };
  const blocked = { ...history, gmCommunications: { room } };
  const changed = { ...blocked, renewalTalk: sent.history.renewalTalk };
  assert.equal(apply(blocked, offer(100000)), null);
  assert.equal(apply(blocked, quick), null);
  assert.equal(apply(changed, confirm(1)), null);
  assert.equal(apply(changed, { kind: 'withdraw', playerId, round: 1 }).history.renewalTalk, undefined);
  const distrusted = { ...sent.history, gmCommunications: { trust: { [playerId]: -20 } } };
  assert.equal(apply(distrusted, confirm(1)), null);
  assert.equal(apply({ ...distrusted, renewalTalk: undefined }, quick), null);
});

test('offers and counters cannot bypass payroll, contract, roster or saved-player checks', () => {
  const restricted = { ...history, replacementWageLimit: 1610000, clubBudgetVersion: undefined };
  const reply = apply(restricted, offer(55000));
  assert.equal(reply.history.renewalTalk.reply, 'counter');
  assert.equal(apply(reply.history, confirm(1)), null);
  assert.equal(apply(restricted, quick), null);
  assert.equal(apply(history, offer(500000)), null);
  for (const bad of [offer(65001), offer(65000, 0, 2, 29), offer(65000, 0, 0), offer(NaN)]) {
    assert.equal(apply(history, bad), null);
  }
  const malformed = { ...history, renewalTalk: { ...reply.history.renewalTalk, counter: offer(65000, 0, 3).terms } };
  assert.equal(currentRenewal(club, malformed, 1), undefined);
  assert.equal(apply(malformed, confirm(1)), null);
  assert.equal(applyRenewal(club, reply.history, 2, confirm(1)), null);
  assert.equal(applyRenewal({ ...club, id: 'new-club' }, reply.history, 1, confirm(1)), null);
  assert.equal(applyRenewal({ ...club, roster: club.roster.filter(p => p.id !== playerId) }, reply.history, 1, confirm(1)), null);
  const full = { ...club, roster: [...club.roster, ...Array.from({ length: 5 }, (_, i) => ({
    ...club.roster[0], id: 'future-' + i, contract: { annualWage: 1000, yearsRemaining: 2, status: 'Secure' },
  }))] };
  assert.equal(applyRenewal(full, history, 1, quick), null);
});

test('promises use each league’s regulation minutes and exclude outgoing deals', () => {
  const team = { ...club, roster: club.roster.map((p, i) => i >= 7 ? p
    : { ...p, contract: { ...p.contract, promisedMinutes: 28 } }) };
  const terms = offer(65000).terms;
  assert.match(renewalPreview(team, history, 1, ruben(team), terms).reason, /200 minutes/);
  assert.equal(applyRenewal(team, history, 1, offer(65000)), null);
  assert.ok(applyRenewal(team, { ...history, competitionRulesId: competitions.NABL.id }, 1, offer(65000)));
});
