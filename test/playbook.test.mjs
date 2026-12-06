import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());

const { coachPlayProfile, findPlayPair, playbookCall, playExecutionEdge, playHandlerWeight, playShooterWeight, playZoneWeight } =
  await server.ssrLoadModule('/src/game/playbook.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { createDefaultRotation } = await server.ssrLoadModule('/src/game/rotation.ts');
const { defaultTactics, setPlays } = await server.ssrLoadModule('/src/game/tactics.ts');
const { playPossessionPeriod } = await server.ssrLoadModule("/src/game/possessionEngine.ts");
const { createSeededRng } = await server.ssrLoadModule("/src/game/rng.ts");
const { simulateGame } = await server.ssrLoadModule("/src/game/simulateGame.ts");

test('all plays target only their intended roles and shot areas; default has identical one-multipliers', () => {
  for (const zone of ['rim', 'paint', 'mid', 'corner', 'above']) assert.equal(playZoneWeight(undefined, zone), 1);
  for (const role of ['Lead Creator', 'Roll Big', 'Corner Spacer', 'Automatic']) {
    assert.equal(playHandlerWeight(undefined, role), 1);
    assert.equal(playShooterWeight(undefined, role, 'SG'), 1);
  }
  assert.ok(setPlays.every((play) => playHandlerWeight(play, 'Lead Creator') > 1 && playHandlerWeight(play, 'Roll Big') === 1));
  assert.ok(playShooterWeight('Corner Kickout', 'Corner Spacer', 'SF') > playShooterWeight('Corner Kickout', 'Roll Big', 'C'));
  assert.ok(playShooterWeight('High Pick-and-Roll', 'Roll Big', 'PF') > playShooterWeight('High Pick-and-Roll', 'Corner Spacer', 'SG'));
  assert.ok(playShooterWeight('Early Outlet', 'Automatic', 'SG') > playShooterWeight('Early Outlet', 'Automatic', 'C'));
  assert.ok(playZoneWeight('Corner Kickout', 'corner') > playZoneWeight('Corner Kickout', 'above'));
  assert.ok(playZoneWeight('High Pick-and-Roll', 'rim') > playZoneWeight('High Pick-and-Roll', 'corner'));
  assert.ok(playZoneWeight('Early Outlet', 'above') > playZoneWeight('Early Outlet', 'mid'));
  assert.equal(playbookCall('Unrecognised'), undefined);
  assert.equal(playbookCall('No set play'), undefined);
  assert.equal(playbookCall(undefined), undefined);
  assert.ok(setPlays.every((play) => playbookCall(play) === play));
});

test('the assigned lineup coach and complementary player roles affect only the intended assisted look', () => {
  const mara = coachPlayProfile();
  const nia = coachPlayProfile({ hires: ['staff-nia-okafor'], lineup: 'staff-nia-okafor' });
  const izzy = coachPlayProfile({ hires: ['staff-izzy-hughes'], lineup: 'staff-izzy-hughes' });
  assert.deepEqual([mara.preferredPlay, nia.preferredPlay, izzy.preferredPlay], ['High Pick-and-Roll', 'Corner Kickout', 'Early Outlet']);
  assert.equal(coachPlayProfile({ hires: ['staff-nia-okafor'], training: 'staff-nia-okafor' }).name, mara.name);
  assert.equal(coachPlayProfile({ hires: [], lineup: 'staff-nia-okafor' }).name, mara.name);
  const edge = (coach, handler = 'Lead Creator', shooter = 'Corner Spacer', zone = 'corner', distinct = true) =>
    playExecutionEdge('Corner Kickout', coach, handler, shooter, 'SG', zone, distinct);
  assert.ok(edge(nia) > 0 && edge(nia) <= .025);
  assert.ok(edge({ ...nia, knowledge: 500 }) <= .025);
  assert.ok(edge({ ...nia, knowledge: 60 }) < edge(nia));
  assert.equal(edge(mara), 0);
  assert.equal(edge(nia, 'Automatic'), 0);
  assert.equal(edge(nia, 'Lead Creator', 'Roll Big'), 0);
  assert.equal(edge(nia, 'Lead Creator', 'Corner Spacer', 'above'), 0);
  assert.equal(edge(nia, 'Lead Creator', 'Corner Spacer', 'corner', false), 0);
});

test('planned lineup fit uses current role choices, minutes and availability', () => {
  const bristol = teams.find((team) => team.id === 'bristol-breakers');
  const [guard, wing] = bristol.roster;
  const tactics = { ...defaultTactics, playerRoles: Object.fromEntries(bristol.roster.map(({ id }) => [id, 'Roll Big'])) };
  tactics.playerRoles[guard.id] = 'Lead Creator';
  tactics.playerRoles[wing.id] = 'Corner Spacer';
  const opening = createDefaultRotation(bristol);
  const pair = findPlayPair('Corner Kickout', bristol.roster, tactics, opening);
  assert.deepEqual([pair.handler.id, pair.receiver.id], [guard.id, wing.id]);
  const benched = opening.map((entry) => entry.playerId === wing.id ? { ...entry, minutes: 0 } : entry);
  assert.equal(findPlayPair('Corner Kickout', bristol.roster, tactics, benched), undefined);
  const injured = bristol.roster.map((player) => player.id === wing.id ? { ...player, injury: { severity: 'Minor' } } : player);
  assert.equal(findPlayPair('Corner Kickout', injured, tactics, opening), undefined);
});

test('selected plays shift actual attempts across seeded games', () => {
  const bristol = teams.find((team) => team.id === 'bristol-breakers');
  const glasgow = teams.find((team) => team.id === 'glasgow-giants');
  function share(setPlay, zone) {
    let target = 0;
    let attempts = 0;
    for (let seed = 1; seed <= 32; seed++) {
      const result = simulateGame(bristol, glasgow, {
        rng: createSeededRng(seed), enablePlaybook: true,
        homeTactics: { ...defaultTactics, ...(setPlay ? { setPlay } : {}) },
      });
      for (const { shooting } of result.homeBoxScore) {
        target += shooting.zones[zone][1];
        attempts += Object.values(shooting.zones).reduce((total, [, count]) => total + count, 0);
      }
    }
    return target / attempts;
  }
  assert.ok(share('Corner Kickout', 'corner') > share(undefined, 'corner') + .08);
  assert.ok(share('High Pick-and-Roll', 'rim') > share(undefined, 'rim') + .08);
});

test('matching coach and on-court pair raises the engine-reported quality of the same corner shot', () => {
  const bristol = teams.find((team) => team.id === 'bristol-breakers');
  const glasgow = teams.find((team) => team.id === 'glasgow-giants');
  const [handler, shooter] = bristol.roster;
  const home = {
    team: { ...bristol, roster: [handler, shooter] },
    rotation: [{ playerId: handler.id, minutes: 1 }, { playerId: shooter.id, minutes: 1 }],
    tactics: { ...defaultTactics, setPlay: 'Corner Kickout', playerRoles: { [handler.id]: 'Lead Creator', [shooter.id]: 'Corner Spacer' } },
  };
  const away = {
    team: glasgow, rotation: createDefaultRotation(glasgow), tactics: defaultTactics,
  };
  const shots = (playCoach) => {
    const rolls = [0, 0, 0, .99, .99, .6, .99, .5, .05, .01];
    const result = playPossessionPeriod({ ...home, preparation: { attack: 0, defence: 0, playCoach } }, away,
      () => rolls.shift() ?? .51, false, 5, true, { possessionsPerSide: 1, observe() {} });
    return result.homeBoxScore.find((player) => player.playerId === shooter.id).shooting.quality?.corner;
  };
  const matching = shots(coachPlayProfile({ hires: ['staff-nia-okafor'], lineup: 'staff-nia-okafor' }));
  const other = shots(coachPlayProfile());
  assert.equal(matching.coveredAttempts, 1);
  assert.equal(other.coveredAttempts, 1);
  assert.ok(matching.expectedMakes > other.expectedMakes + .01);
  assert.ok(matching.expectedMakes - other.expectedMakes <= .025);
});
