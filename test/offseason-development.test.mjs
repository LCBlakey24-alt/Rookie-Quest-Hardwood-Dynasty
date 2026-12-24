import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const game = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { campOptions, completeOffseasonCamp, WEAK_HAND_CAMP_FATIGUE } = await game('individualDevelopment');
const { handSkills, dribbleDecision, preferredHandShare } = await game('courtSkills');
const { playerSkills } = await game('playerSkills');
const { lockRosterContracts, renewPlayerContract, getTeamAnnualWages } = await game('contracts');
const { projectOffseasonRoster } = await game('contractOffseason');
const { rollRivalClubsForward, rivalWageBudget } = await game('rivalRollover');
const { applyRivalRosters } = await game('rivalMarket');
const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await game('localSave');
const { startMatch } = await game('simulateGame');
const { defaultTactics } = await game('tactics');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { startLiveCoaching, tickLiveCoaching } = await game('liveCoaching');
const { createSeededRng } = await game('rng');

const bristol = teams.find((t) => t.id === 'bristol-breakers');
const london = teams.find((t) => t.id === 'london-lionsgate');
const candidateId = 'bristol-2';
const prepared = lockRosterContracts(bristol).roster.reduce((club, p) => renewPlayerContract(club, p.id), lockRosterContracts(bristol));
const returning = projectOffseasonRoster(prepared).team;

test('one camp improves the weaker hand only; rest adds no fatigue and the same camp cannot apply twice', () => {
  const option = campOptions(prepared).find(({ player }) => player.id === candidateId);
  const rest = completeOffseasonCamp(prepared, returning, undefined, 1);
  assert.equal(rest, returning);
  const trained = completeOffseasonCamp(prepared, returning, candidateId, 1);
  const p = trained.roster.find(({ id }) => id === candidateId);
  const old = rest.roster.find(({ id }) => id === candidateId);
  assert.deepEqual(p.lastHandCamp, { season: 1, hand: 'left', before: option.before, after: option.after });
  assert.equal(p.fatigue, WEAK_HAND_CAMP_FATIGUE);
  assert.equal(old.fatigue, 0);
  assert.equal(p.overall, old.overall);
  assert.deepEqual(playerSkills(p), playerSkills(old));
  const a = handSkills(old, playerSkills(old).handle);
  const b = handSkills(p, playerSkills(p).handle);
  assert.equal(b.right, a.right);
  assert.equal(b.left - a.left, option.gain);
  assert.ok(preferredHandShare(b) < preferredHandShare(a));
  assert.equal(dribbleDecision(b, 90, 'Press', .8).rating, b.left);
  assert.equal(completeOffseasonCamp(prepared, trained, candidateId, 1), trained);
  assert.deepEqual(handSkills(p, playerSkills(p).handle, false), handSkills(old, playerSkills(old).handle, false));
});

test('injured, departing, incoming and near-equal hands cannot take the camp seat', () => {
  const player = prepared.roster.find(({ id }) => id === candidateId);
  for (const change of [
    { injury: { type: 'sprain', severity: 'Minor', gamesRemaining: 1 } },
    { nextSeasonContract: undefined, contract: { ...player.contract, yearsRemaining: 1 } },
    { contract: { ...player.contract, annualWage: 0 }, nextSeasonContract: player.contract },
    { age: 45 },
  ]) {
    const club = { ...prepared, roster: prepared.roster.map((p) => p.id === candidateId ? { ...p, ...change } : p) };
    const projection = projectOffseasonRoster(club).team;
    assert.ok(!campOptions(club).some(({ player }) => player.id === candidateId));
    assert.equal(completeOffseasonCamp(club, projection, candidateId, 1), projection);
  }
  const ambi = teams.flatMap((t) => t.roster).find(({ id }) => id === 'newcastle-2');
  const club = { ...prepared, roster: [...prepared.roster, { ...ambi, contract: player.contract }] };
  assert.ok(!campOptions(club).some(({ player }) => player.id === ambi.id));
});

test('Coach Live consumes the trained rating against Press', () => {
  const camp = completeOffseasonCamp(prepared, returning, candidateId, 1);
  // Isolate the permanent skill from temporary fatigue so only the hand input varies.
  const improved = { ...camp, roster: camp.roster.map((p) => ({ ...p, fatigue: 0 })) };
  const foundation = (team) => startMatch(team, london, { tipOffOnly: true,
    awayTactics: { ...defaultTactics, defensiveStyle: 'Press' } });
  const before = foundation(returning);
  const after = foundation(improved);
  assert.equal(before.away.tactics.defensiveStyle, 'Press');
  let affected = 0;
  for (let key = 1; key <= 75; key++) {
    // A whole half per seed: engine 6 softened per-roll rating swings, in
    // engine 7 the ball is not always in this player's hands and from engine 8
    // a reserve waits several minutes for a turn, so a shorter window is too
    // small to reliably catch the trained hand.
    const step = (m) => {
      const rng = createSeededRng(key);
      let live = startLiveCoaching(m, 'home');
      for (let i = 0; i < 20; i++) live = tickLiveCoaching(m, live, rng);
      return live;
    };
    if (JSON.stringify(step(before)) !== JSON.stringify(step(after))) affected++;
  }
  assert.ok(affected > 0);
});

test('rivals age the same identities, retire veterans, replace them, and use the saved roster in fixtures', () => {
  const retiring = { ...london.roster[0], age: 45 };
  const longDeal = { ...london.roster[1], contract: { annualWage: 80000, yearsRemaining: 2, status: 'Secure' } };
  const history = { talentSeed: 27, rivalRosters: { [london.id]: [retiring, longDeal, ...london.roster.slice(2)] } };
  const next = rollRivalClubsForward(history, teams, bristol, 2);
  assert.deepEqual(rollRivalClubsForward(history, teams, bristol, 2), next);
  assert.equal(rollRivalClubsForward(next, teams, bristol, 2), next);
  assert.ok(next.rivalRollover.retired > 0);
  const save = decodeLocalSeasonSave(JSON.stringify({ version: 12, selectedTeamId: bristol.id, currentSeason: 2, tactics: defaultTactics, careerHistory: {
    ...createEmptyCareerHistory(), ...next,
  }, results: [] }));
  const loaded = decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  const effective = applyRivalRosters(teams, loaded.careerHistory, 2, bristol.id);
  const rebuilt = effective.find(({ id }) => id === london.id);
  assert.ok(!rebuilt.roster.some(({ id }) => id === retiring.id));
  assert.ok(!next.freeAgentMarket.some(({ player }) => player.id === retiring.id));
  assert.ok(rebuilt.roster.some(({ id, age, contract }) => id === longDeal.id && age === longDeal.age + 1 && contract.yearsRemaining === 1));
  const newcomer = rebuilt.roster.find(({ id }) => id.startsWith('rival-'));
  assert.ok(newcomer);
  assert.ok(getTeamAnnualWages(rebuilt) <= rivalWageBudget(london));
  assert.ok(startMatch(bristol, rebuilt, { tipOffOnly: true }).away.team.roster.some(({ id }) => id === newcomer.id));
});
