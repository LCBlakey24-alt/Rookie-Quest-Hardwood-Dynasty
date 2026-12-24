import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const game = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { activePair, canPair, holdTalk, playerPersonality, playerTrust, pruneRoom, roleTarget, roomState, settleRoom,
  talkCooldown, transferRequested } = await game('dressingRoom');
const { gmMessages } = await game('gmCommunications');
const { establishMarketBaseline, releaseToMarket } = await game('freeAgentMarket');
const { lockRosterContracts } = await game('contracts');
const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await game('localSave');
const { applyRenewal } = await game('renewalTalks');

const bristol = lockRosterContracts(competitions.BSBL.teams.find(t => t.name === 'Bristol Breakers'));
const starter = bristol.roster.find(p => p.role === 'Starter' && playerPersonality(p).priority === 'minutes');
const scott = bristol.roster.find(p => p.name === 'Ruben Scott');
const partner = bristol.roster.find(p => p.role === 'Rotation');
const initial = { team: bristol, season: 1, history: establishMarketBaseline({
  ...createEmptyCareerHistory(), competitionRulesId: competitions.BSBL.id, clubBudgetVersion: 1,
}, bristol) };
const state = s => roomState(s.history.gmCommunications, s.team, s.season);
const row = (s, p) => state(s).players[p.id];
const wantsMove = (s, p) => transferRequested(s.history, s.team, s.season, p.id);
const morale = (s, p) => s.team.roster.find(x => x.id === p.id).morale;

function talk(s, p, kind, teammate, serial = state(s).serial, canPlay = true) {
  const result = holdTalk(s.team, s.history, s.season, state(s).fixtures.length, p.id, kind, serial, canPlay, teammate?.id);
  return result && { ...result, season: s.season };
}

function play(s, game, minutes, injured) {
  const before = injured ? { ...s.team, roster: s.team.roster.map(p => p.id === injured.id
    ? { ...p, injury: { type: 'Knock', severity: 'Knock', gamesRemaining: 1 } } : p) } : s.team;
  // An injured player can be cleared after the game. Only the pre-game roster decides eligibility.
  const box = new Map(before.roster.map(p => [p.id, minutes[p.id] ?? roleTarget(p)]));
  const { team, communications } = settleRoom(before, s.team, s.history.gmCommunications, s.season,
    game, 'game-' + game, box, false);
  return { ...s, team, history: { ...s.history, gmCommunications: communications } };
}

function reload(s) {
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave({ version: 12, selectedTeamId: s.team.id,
    currentSeason: s.season, selectedTeamState: s.team, careerHistory: s.history, tactics: {}, results: [] }));
  return { season: restored.currentSeason, team: restored.selectedTeamState, history: restored.careerHistory };
}

test('identity follows the player and personality changes the response to the same challenge', () => {
  const cautious = bristol.roster.find(p => playerPersonality(p).priority === 'security');
  assert.deepEqual(playerPersonality(starter), playerPersonality({ ...starter, age: 40, name: 'New name', role: 'Depth' }));
  assert.ok(playerTrust(talk(initial, starter, 'challenge').history, starter.id) > 0);
  assert.ok(playerTrust(talk(initial, cautious, 'challenge').history, cautious.id) < 0);
  const prior = { ...initial, history: { ...initial.history, gmCommunications: {
    trust: { [cautious.id]: 29 }, read: ['old-message'] } } };
  const listened = talk(prior, cautious, 'check-in');
  assert.equal(playerTrust(listened.history, cautious.id), 30);
  assert.deepEqual(listened.history.gmCommunications.read, ['old-message']);
  assert.equal(state(listened).events[0].trust, 1);
  assert.equal(playerTrust(prior.history, cautious.id), 29);
  assert.equal(talk(listened, starter, 'pledge', undefined, 0), null, 'stale action on another player');
  assert.equal(talk(listened, cautious, 'check-in'), null);
  assert.equal(talkCooldown(state(listened), cautious.id), 3);
  const later = [1, 2, 3].reduce((s, n) => play(s, n, {}), listened);
  assert.ok(talk(later, cautious, 'check-in'));
});

test('a promise uses the contracted average, pauses for injury and settles once across a save', () => {
  const team = { ...bristol, roster: bristol.roster.map(p => p.id === starter.id
    ? { ...p, contract: { ...p.contract, promisedMinutes: 18 } } : p) };
  assert.equal(talk(initial, starter, 'pledge', undefined, 0, false), null);
  const signed = talk({ ...initial, team }, starter, 'pledge');
  assert.equal(row(signed, starter).pledge.target, 18);
  assert.equal(settleRoom(team, team, signed.history.gmCommunications, 1, 1, '', new Map(), false).communications,
    signed.history.gmCommunications, 'no fixture means no settled review');
  const one = play(signed, 1, { [starter.id]: 15 });
  const two = reload(play(one, 2, { [starter.id]: 0 }, starter));
  assert.deepEqual(row(two, starter).pledge.minutes, [15]);
  assert.deepEqual(row(signed, starter).pledge.minutes, [], 'prior state is immutable');
  const three = play(two, 3, { [starter.id]: 21 });
  assert.equal(talk(three, starter, 'check-in'), null, 'review still pending after three club games');
  const settled = play(three, 4, { [starter.id]: 18 });
  assert.equal(row(settled, starter).pledge, undefined);
  assert.equal(wantsMove(settled, starter), false);
  assert.ok(playerTrust(settled.history, starter.id) > 0);
  assert.ok(morale(settled, starter) > starter.morale);
  const copy = reload(settled);
  const replay = play(copy, 4, { [starter.id]: 0 });
  assert.deepEqual(state(replay), state(copy));
  assert.equal(morale(replay, starter), morale(settled, starter));
  assert.equal(state(replay).events.filter(e => e.kind === 'kept').length, 1);
});

test('a broken promise blocks both renewal paths until the GM restores the role', () => {
  const quick = { kind: 'quick', playerId: scott.id };
  const offer = { kind: 'offer', playerId: scott.id, round: 0,
    terms: { annualWage: 65000, yearsRemaining: 1, promisedMinutes: 8 } };
  assert.ok(applyRenewal(bristol, initial.history, 1, quick));
  assert.ok(applyRenewal(bristol, initial.history, 1, offer));
  const missed = [1, 2, 3].reduce((s, n) => play(s, n, { [scott.id]: 0 }), talk(initial, scott, 'pledge'));
  const unhappy = reload(missed);
  assert.ok(wantsMove(unhappy, scott));
  assert.ok(morale(unhappy, scott) < scott.morale);
  const mail = gmMessages(unhappy.history, unhappy.team, { season: 1, day: 0, clubGamesPlayed: 3 });
  assert.ok(mail.some(m => m.meetingLink === scott.id && m.channel === 'Email'));
  for (const action of [quick, offer]) assert.equal(applyRenewal(unhappy.team, unhappy.history, 1, action), null);
  assert.equal(talk(unhappy, scott, 'check-in'), null);
  const released = releaseToMarket(unhappy.team, unhappy.history, scott.id);
  assert.equal(transferRequested(released.history, bristol, 1, scott.id), false, 'returning player has no old request');
  const newSpell = gmMessages(released.history, bristol, { season: 1, day: 1, clubGamesPlayed: 4 });
  assert.equal(newSpell.some(m => m.meetingLink === scott.id), false, 'past requests cannot reopen a player meeting');
  const secondChance = talk(unhappy, scott, 'pledge');
  assert.ok(wantsMove(secondChance, scott), 'words alone cannot withdraw a request');
  const repaired = [4, 5, 6].reduce((s, n) => play(s, n, { [scott.id]: 15 }), secondChance);
  assert.equal(wantsMove(repaired, scott), false);
  assert.ok(playerTrust(repaired.history, scott.id) > playerTrust(unhappy.history, scott.id));
  assert.ok(applyRenewal(repaired.team, repaired.history, 1, offer));
});

test('a healthy starter left out repeatedly asks to move even without a pledge', () => {
  let s = initial;
  for (let n = 1; n <= 6; n++) s = play(s, n, { [starter.id]: 0 });
  assert.ok(wantsMove(s, starter));
  assert.equal(state(s).events.filter(e => e.playerId === starter.id && e.kind === 'request').length, 1);
  assert.equal(wantsMove(s, partner), false);
});

test('a partnership needs two qualifying games for both players and cannot pay out twice', () => {
  const paired = talk(initial, starter, 'paired', partner);
  assert.equal(talk(paired, scott, 'paired', partner), null);
  assert.equal(talk(paired, starter, 'paired', starter), null);
  const one = play(paired, 1, { [partner.id]: 4 });
  const two = play(one, 2, { [starter.id]: 5, [partner.id]: 5 });
  const paused = reload(play(two, 3, { [partner.id]: 0 }, partner));
  assert.equal(activePair(state(paused), starter.id).games, 2);
  assert.equal(activePair(state(paused), partner.id).shared, 1);
  const bonded = play(paused, 4, {});
  for (const p of [starter, partner]) {
    assert.equal(activePair(state(bonded), p.id), undefined);
    assert.ok(morale(bonded, p) > p.morale);
    assert.ok(playerTrust(bonded.history, p.id) > 0);
  }
  assert.equal(talk(bonded, partner, 'paired', starter), null);
  const missed = play(paused, 4, { [starter.id]: 4 });
  assert.ok(morale(missed, partner) <= partner.morale);
  assert.ok(playerTrust(missed.history, partner.id) <= 0);
});

test('returning players keep ongoing work across a season while old fixtures and departed partners clear', () => {
  const pair = talk(initial, starter, 'paired', scott);
  const progress = play(talk(pair, starter, 'pledge'), 1, {});
  const returned = reload({ ...progress, season: 2, history: pruneRoom(progress.history, progress.team, 2) });
  assert.deepEqual(row(returned, starter).recent, []);
  assert.deepEqual(row(returned, starter).pledge.minutes, [roleTarget(starter)]);
  assert.equal(activePair(state(returned), scott.id).games, 1);
  const finished = play(play(returned, 1, {}), 2, {});
  assert.equal(row(finished, starter).pledge, undefined);
  assert.equal(activePair(state(finished), scott.id), undefined);

  const reduced = { ...progress.team, roster: progress.team.roster.filter(p => p.id !== starter.id) };
  const pruned = pruneRoom(progress.history, reduced);
  // Restoring a player to the roster must not revive an earlier pledge.
  assert.equal(roomState(pruned.gmCommunications, progress.team, 1).players[starter.id], undefined);
  assert.equal(activePair(roomState(pruned.gmCommunications, progress.team, 1), scott.id), undefined);
  assert.equal(activePair(state(progress), scott.id).games, 1);
});

test('legacy and malformed logs leave unrelated trust and messages intact', () => {
  const old = { trust: { [starter.id]: 5 }, read: ['some-mail'] };
  const fresh = roomState(old, bristol, 1);
  assert.deepEqual(fresh.events, []);
  for (const room of [{ ...fresh, clubId: 'former' }, { ...fresh, version: 2 }, { ...fresh, players: null }]) {
    const restored = roomState({ ...old, room }, bristol, 1);
    assert.deepEqual(restored, fresh);
  }
  const invalid = { ...fresh, players: { [starter.id]: {
    recent: [12], pledge: { target: 28, minutes: [NaN] }, request: 'unknown' } },
    events: [null, {}], pairs: [{ a: starter.id, b: scott.id, games: 2, shared: 4 }] };
  const safe = roomState({ ...old, room: invalid }, bristol, 1);
  assert.equal(safe.players[starter.id].pledge, undefined);
  assert.equal(safe.players[starter.id].request, undefined);
  assert.deepEqual(safe.events, []);
  assert.deepEqual(safe.pairs, []);
  assert.equal(roleTarget({ ...starter, contract: { ...starter.contract, promisedMinutes: -4 } }), roleTarget(starter));
  assert.equal(playerTrust({ gmCommunications: old }, starter.id), 5);
  assert.deepEqual(old.read, ['some-mail']);
});

test('a request made after an offer prevents signing stale terms and departure clears the talk', () => {
  const agreed = applyRenewal(bristol, initial.history, 1, { kind: 'offer', playerId: scott.id, round: 0,
    terms: { annualWage: 80000, yearsRemaining: 1, promisedMinutes: 8 } });
  const confirm = { kind: 'confirm', playerId: scott.id, round: 1 };
  assert.equal(agreed.history.renewalTalk.reply, 'accepted');
  assert.ok(applyRenewal(agreed.team, agreed.history, 1, confirm));
  const active = talk({ ...agreed, season: 1 }, scott, 'pledge');
  const unhappy = [1, 2, 3].reduce((s, n) => play(s, n, { [scott.id]: 0 }), active);
  assert.equal(applyRenewal(unhappy.team, unhappy.history, 1, confirm), null);
  const released = releaseToMarket(unhappy.team, unhappy.history, scott.id);
  assert.equal(released.history.renewalTalk, undefined);
  assert.equal(released.history.gmCommunications.room.players[scott.id], undefined);
  assert.equal(unhappy.history.renewalTalk.reply, 'accepted', 'release must not mutate the prior save');
});

test('a contender tolerates limited minutes during wins, then asks to move when the run ends', () => {
  const p = bristol.roster.find(x => playerPersonality(x).priority === 'winning' && x.role === 'Starter');
  const line = new Map(bristol.roster.map(x => [x.id, x.id === p.id ? 5 : roleTarget(x)]));
  let comm;
  for (let game = 1; game <= 6; game++) {
    comm = settleRoom(bristol, bristol, comm, 1, game, 'game-' + game, line, true).communications;
  }
  assert.equal(transferRequested({ gmCommunications: comm }, bristol, 1, p.id), false);
  const loss = settleRoom(bristol, bristol, comm, 1, 7, 'game-7', line, false);
  assert.equal(transferRequested({ gmCommunications: loss.communications }, bristol, 1, p.id), true);
});

test('an injured partnership survives a busy season and completed pairs cannot repeat for more rewards', () => {
  // A prolonged injury keeps one pair pending while the rest rotate through partnerships.
  const current = talk(initial, starter, 'paired', partner);
  const others = bristol.roster.filter(p => p.id !== starter.id && p.id !== partner.id);
  const completed = others.flatMap((a, i) => others.slice(i + 1).map(b => ({
    a: a.id, b: b.id, season: 1, games: 3, shared: 2,
  })));
  assert.ok(completed.length > 24);
  const room = state(current);
  const comm = { ...current.history.gmCommunications, room: { ...room, pairs: [...room.pairs, ...completed] } };
  const loaded = reload({ ...current, history: { ...current.history, gmCommunications: comm } });
  assert.equal(activePair(state(loaded), starter.id)?.b, partner.id);
  assert.equal(canPair(state(loaded), others[0], others[1]), false);
  const nextYear = pruneRoom(loaded.history, loaded.team, 2);
  assert.equal(canPair(roomState(nextYear.gmCommunications, loaded.team, 2), others[0], others[1]), true);
});

test('every playable club can open a review and a partnership without changing another player’s trust', () => {
  for (const league of Object.values(competitions)) for (const team of league.teams) {
    const [a, b] = team.roster.filter(p => !p.injury && p.contract?.yearsRemaining !== 0);
    const history = { ...createEmptyCareerHistory(), competitionRulesId: league.id };
    const first = holdTalk(team, history, 1, 0, a.id, 'pledge', 0, true);
    const both = holdTalk(first.team, first.history, 1, 0, a.id, 'paired', 1, true, b.id);
    const minutes = new Map(team.roster.map(p => [p.id, roleTarget(p)]));
    let current = { team: both.team, communications: both.history.gmCommunications };
    for (let n = 1; n <= 3; n++) {
      current = settleRoom(current.team, current.team, current.communications, 1, n, 'fixture-' + n, minutes, true);
    }
    const room = roomState(current.communications, team, 1);
    assert.equal(room.clubId, team.id);
    assert.equal(room.pairs[0].shared, 3, team.name);
    assert.equal(room.players[a.id].pledge, undefined);
    assert.ok(room.events.some(e => e.kind === 'kept' && e.playerId === a.id));
    assert.deepEqual(Object.keys(current.communications.trust).sort(), [a.id, b.id].sort());
    assert.equal(history.gmCommunications, undefined);
  }
});

test('a borrowed player can complain about minutes but cannot request another move during the loan', () => {
  const borrowed = { ...starter, loan: { parentId: 'former', parentName: 'Another club', season: 1 } };
  const setup = { ...initial, team: { ...bristol, roster: bristol.roster.map(p => p.id === starter.id ? borrowed : p) } };
  const withoutMinutes = (s, n) => play(s, n, { [starter.id]: 0 });
  const missed = [1, 2, 3].reduce(withoutMinutes, talk(setup, borrowed, 'pledge'));
  assert.equal(wantsMove(missed, borrowed), false);
  assert.equal(state(missed).events[0].kind, 'missed');
  const benched = [1, 2, 3, 4, 5, 6].reduce(withoutMinutes, setup);
  assert.equal(wantsMove(benched, borrowed), false);
  assert.equal(state(benched).events[0].kind, 'missed');
  assert.match(state(benched).events[0].body, /loan ends/);
  assert.ok(morale(benched, borrowed) < starter.morale);
});
