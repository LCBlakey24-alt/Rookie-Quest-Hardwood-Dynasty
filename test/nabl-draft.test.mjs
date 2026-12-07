import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { nablTeams, createNablSchedule } = await mod('data/nabl');
const { collegeTeams } = await mod('data/collegeTeams');
const { calculateStandings } = await mod('game/calculateStandings');
const { collegeOverview, collegeScheduleFor, simulateCollegeFixture, collegeCandidates } = await mod('game/collegeCompetition');
const { nablTables, nablPostseason } = await mod('game/nablPostseason');
const { startDraft, advanceDraft, draftComplete, draftRookie } = await mod('game/nablDraft');
const { nablLotteryWeights, resolveNablCouncil, tallyCouncil } = await mod('game/nablCouncil');
const { NABL_RULES } = await mod('game/competitionRules');
const { createEmptyCareerHistory } = await mod('types/careerSave');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await mod('game/localSave');
const { startNextSeason } = await mod('game/seasonTransition');
const { defaultRoutine } = await mod('game/managerRoutine');
const { defaultTactics } = await mod('game/tactics');
const { getPlayerContract } = await mod('game/contracts');


const { finishDraftYear } = await mod('game/nablDraftRoster');
const { bookGovernorMeeting, governorEvidence, governorFor, governorOffice, resolveGovernorMeeting, withGovernorOffice } = await mod('game/nablGovernor');

const seed = 72, season = 3;
const score = (f, winnerTeamId = f.homeTeamId) => ({ fixtureId: f.id, homeTeamId: f.homeTeamId,
  awayTeamId: f.awayTeamId, winnerTeamId, homeScore: f.homeTeamId === winnerTeamId ? 105 : 100,
  awayScore: f.awayTeamId === winnerTeamId ? 105 : 100, topPerformers: [] });
const regularResults = createNablSchedule(season).map((f) => score(f, [f.homeTeamId, f.awayTeamId].sort()[0]));
const standings = calculateStandings(nablTeams, regularResults);
const tables = nablTables(standings, regularResults);
const playoffResults = [];
let post = nablPostseason(tables, playoffResults, regularResults);
while (post.next.length) {
  playoffResults.push(...post.next.map((f) => score(f, post.series.find((s) =>
    f.id.startsWith('nabl-post-' + s.id + '-')).home.standing.teamId)));
  post = nablPostseason(tables, playoffResults, regularResults);
}
const college = collegeTeams(season, seed);
const collegeSchedule = collegeScheduleFor(college, season);
const box = Array.from({length: 10}, (_, slot) => [slot, 20, slot < 5 ? 10 : 5, 3, 2, 0]);
const collegeScore = (f) => ({ id: f.id, home: f.homeTeamId, away: f.awayTeamId, stage: f.stage,
  round: f.round, score: [75, 70], halves: [[35, 35], [40, 35]], homeBox: box, awayBox: box });
const collegeGames = collegeSchedule.map(collegeScore);
let overview = collegeOverview(college, collegeSchedule, collegeGames);
while (overview.next.length) {
  collegeGames.push(...overview.next.map(collegeScore));
  overview = collegeOverview(college, collegeSchedule, collegeGames);
}
const context = { season, seed, standings, regularResults, playoffResults, collegeSeason: { season, games: collegeGames, reports: [], watch: [] } };
const baseline = startDraft(context);
const ids = (state, start, end) => state.order.slice(start, end).map((p) => p.teamId);

test('draft starts only after completed same-season college and NABL play, with source-stable eligible prospects', () => {
  assert.ok(baseline);
  assert.equal(startDraft({ ...context, playoffResults: playoffResults.slice(0, -1) }), null);
  assert.equal(startDraft({ ...context, collegeSeason: { ...context.collegeSeason, games: collegeGames.slice(-1) } }), null);
  assert.equal(startDraft({ ...context, collegeSeason: { ...context.collegeSeason, season: season - 1 } }), null);
  assert.deepEqual(startDraft(context), baseline);
  const selected = baseline.prospects.find((p) => p.declaredEarly);
  assert.ok(selected);
  const previous = { season: season - 1, selections: [{ ...baseline.order[0], playerId: selected.player.id }] };
  assert.ok(!startDraft({ ...context, previousDrafts: [previous] }).prospects.some((p) => p.player.id === selected.player.id));
  assert.equal(new Set(baseline.prospects.map((p) => p.player.id)).size, baseline.prospects.length);
  const original = new Map(college.flatMap((school) => school.roster.map((player) => [player.id, { school, player }])));
  for (const row of baseline.prospects) {
    if (row.entryPath?.startsWith('international')) {
      assert.equal(row.appearances,0);
      assert.equal(row.classYear,0);
      assert.ok(row.player.age >= 19);
      if (row.entryPath === 'international-auto') assert.equal(row.player.age,22);
      continue;
    }
    const source = original.get(row.player.id);
    assert.equal(row.school, source.school.name);
    assert.equal(row.player.name, source.player.name);
    assert.equal(row.classYear, source.player.classYear);
    assert.ok(row.player.age >= 19);
    assert.ok(row.classYear === 4 || row.declaredEarly);
    assert.equal(row.rebounds / row.appearances, 3);
  }
});

test('all 30 clubs own both picks; 16-team lottery, relegation floor, inverse second round and repeat limits apply', () => {
  const { order } = baseline;
  assert.equal(order.length, 60);
  for (const round of [1, 2]) assert.equal(new Set(order.filter((p) => p.round === round).map((p) => p.teamId)).size, 30);
  const lotteryClubIds = new Set([...tables.East.slice(8), ...tables.West.slice(8)].map((r) => r.teamId));
  for (const r of post.series.filter((row) => row.id.endsWith('-78'))) {
    lotteryClubIds.add((r.winner === r.home ? r.away : r.home).standing.teamId);
  }
  assert.ok(ids(baseline, 16, 30).every((id) => !lotteryClubIds.has(id)));
  assert.ok(ids(baseline, 0, 16).every((id) => lotteryClubIds.has(id)));
  assert.deepEqual(ids(baseline, 30, 46), ids(baseline, 0, 16).reverse());
  assert.deepEqual(ids(baseline, 46, 60), ids(baseline, 16, 30));
  const bottom = [...standings].sort((a,b) => a.winPercentage - b.winPercentage).slice(0, 3);
  assert.ok(bottom.every(({teamId}) => ids(baseline, 0, 12).includes(teamId)));
  const fakeHistory = (age, rows) => ({ season: season - age, selections: rows.map((p) => ({...p, playerId: 'past-' + p.number})) });
  const againOne = startDraft({ ...context, previousDrafts: [fakeHistory(1, order.slice(0, 1))] });
  assert.notEqual(againOne.order[0].teamId, order[0].teamId);
  const againTop = startDraft({ ...context, previousDrafts: [fakeHistory(1, order.slice(0, 5)), fakeHistory(2, order.slice(0, 5))] });
  assert.ok(ids(againTop, 0, 5).every((id) => !ids(baseline, 0, 5).includes(id)));
});


test('prospect totals include actual simulated college box scores rather than a generated draft stat line', () => {
  const clubs = new Map(college.map((school) => [school.id, school]));
  const realGame = simulateCollegeFixture(clubs, collegeSchedule[0], seed, season);
  const games = [...collegeGames];
  games[0] = { ...realGame, score: games[0].score }; // Keep the test tournament seeding stable.
  const draft = startDraft({ ...context, collegeSeason: { ...context.collegeSeason, games } });
  const played = new Set([realGame.home, realGame.away]);
  const expected = new Map(collegeCandidates(college, games).map((row) => [row.player.id, row]));
  const fromSim = draft.prospects.filter((row) => played.has(expected.get(row.player.id)?.school.id));
  assert.ok(fromSim.length);
  for (const row of fromSim) {
    const candidate = expected.get(row.player.id);
    for (const key of ['points', 'rebounds', 'assists', 'appearances']) assert.equal(row[key], candidate[key]);
  }
});

test('CPU stops on each human pick, rejects duplicate prospects, resumes cleanly and signs once per pick', () => {
  const teamId = baseline.order[5].teamId;
  const first = advanceDraft(baseline, teamId, nablTeams);
  assert.equal(first.selections.length, 5);
  assert.deepEqual(advanceDraft(baseline, teamId, nablTeams, baseline.prospects[0].player.id), baseline);
  assert.deepEqual(advanceDraft(first, teamId, nablTeams, first.selections[0].playerId), first);
  const available = ({selections}) => baseline.prospects.find((p) => !selections.some((pick) => p.player.id === pick.playerId)).player.id;
  const second = advanceDraft(first, teamId, nablTeams, available(first));
  const pickNumber = baseline.order.find((p) => p.round === 2 && p.teamId === teamId).number;
  assert.equal(second.selections.length, pickNumber - 1);
  assert.equal(draftComplete(second), false);
  const done = advanceDraft(JSON.parse(JSON.stringify(second)), teamId, nablTeams, available(second));
  assert.ok(draftComplete(done));
  assert.equal(new Set(done.selections.map((p) => p.playerId)).size, 60);
  assert.deepEqual(done, advanceDraft(second, teamId, nablTeams, available(second)));
  assert.equal(draftRookie(done, {...done.selections[0], teamId: 'wrong-club'}), undefined);
  for (const pick of done.selections) {
    const signing = draftRookie(done, pick);
    assert.equal(signing.id, pick.playerId);
    const draftYearAge = done.prospects.find((p) => p.player.id === pick.playerId).player.age;
    assert.equal(signing.age, draftYearAge);
    assert.equal(draftRookie({ ...done, entryRules: undefined }, pick).age, draftYearAge + 1);
    assert.equal(signing.contract.yearsRemaining, pick.round === 1 ? 2 : 1);
    assert.ok(signing.contract.annualWage > 0);
  }
});

const managed = nablTeams[0];
const rosterTeam = { ...managed, roster: managed.roster.map(player => ({
  ...player, contract: { ...getPlayerContract(player, managed), yearsRemaining: 2, status: 'Secure' },
})) };
const noDecision = { ...createEmptyCareerHistory(), competitionRulesId: NABL_RULES.id };
const councilInput = { season: season - 1, clubId: managed.id, standings, seasonComplete: true, advice: 'Support' };
const outcomeFor = (seed, input = councilInput) => resolveNablCouncil(noDecision, { ...input, seed });
const hasPassed = (seed, input) => tallyCouncil(outcomeFor(seed, input).nablCouncil[0]).passed;
const passing = Array.from({length:100}, (_,i) => i+1).find(i => hasPassed(i));
const failing = Array.from({length:100}, (_,i) => i+1).find(i => !hasPassed(i));

test('governors vote once per completed season, and advice influences only one vote', () => {
  assert.ok(passing && failing, 'A vote must not always pass');
  assert.equal(outcomeFor(passing, { ...councilInput, seasonComplete: false }), noDecision);
  assert.equal(outcomeFor(passing, { ...councilInput, standings: standings.slice(1) }), noDecision);
  const approved = outcomeFor(passing);
  const previous = approved.nablCouncil[0];
  assert.equal(previous.votes.length, 30);
  assert.equal(new Set(previous.votes.map(v => v.clubId)).size, 30);
  assert.equal(previous.effectiveSeason, season);
  assert.deepEqual(outcomeFor(passing), approved);
  assert.equal(resolveNablCouncil(approved, {...councilInput, seed: failing, advice: 'Oppose'}), approved);
  const independent = Array.from({length:50}, (_,i)=>outcomeFor(i+1).nablCouncil[0])
    .some(d => d.votes.find(v => v.clubId === managed.id).support === false);
  assert.ok(independent, 'The club’s owner can vote against the GM');
  for (const w of [passing, failing]) {
    const supported = outcomeFor(w).nablCouncil[0], opposed = outcomeFor(w, {...councilInput, advice:'Oppose'}).nablCouncil[0];
    assert.deepEqual(supported.votes.filter(r=>r.clubId!==managed.id), opposed.votes.filter(r=>r.clubId!==managed.id));
  }
});

test('only a successful previous-season ballot changes the order of the actual draft', () => {
  const active = nablLotteryWeights(outcomeFor(passing), season);
  assert.equal(active, 'equal-weight-trial');
  assert.equal(nablLotteryWeights(outcomeFor(passing), season - 1), 'standard');
  assert.equal(nablLotteryWeights(outcomeFor(passing), season + 1), 'standard');
  assert.equal(nablLotteryWeights(outcomeFor(failing), season), 'standard');
  const trial = startDraft({...context, lotteryWeights:active});
  assert.equal(trial.lotteryWeights, 'equal-weight-trial');
  assert.notDeepEqual(ids(trial,0,16), ids(baseline,0,16));
  assert.deepEqual([...ids(trial,0,16)].sort(), [...ids(baseline,0,16)].sort());
  assert.deepEqual(ids(trial,16,30),ids(baseline,16,30));
  assert.deepEqual(ids(trial,30,46),ids(trial,0,16).reverse());
  const archive = finishDraftYear({...noDecision,nablDraft:advanceDraft(trial,'',nablTeams)},season);
  assert.equal(archive.nablDraftArchive[0].lotteryWeights,'equal-weight-trial');
});

const rolloverInput = { season, history: noDecision, team: rosterTeam, routine: defaultRoutine, standings, regularResults,
  playoffResults, remainingRegularGames: 0, matchInProgress: false, clubs:nablTeams, talentSeed: seed };
const snapshot = history => makeLocalSeasonSave(regularResults, defaultTactics, playoffResults, rosterTeam.id, 'Balanced',
  null, rosterTeam, [], [], seed, 0, {currentSeason:season, careerPhase:'Offseason', careerHistory:history}, defaultRoutine);

test('skipping the meeting settles a neutral ballot on rollover; a saved explicit recommendation is not overwritten', () => {
  const automatic = startNextSeason(rolloverInput);
  assert.ok(automatic);
  assert.equal(automatic.history.nablCouncil[0].advice,'No recommendation');
  const voted = outcomeFor(passing,{ ...councilInput, season });
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave(snapshot(voted)));
  const explicit = startNextSeason({ ...rolloverInput, history:restored.careerHistory });
  assert.deepEqual(explicit.history.nablCouncil,voted.nablCouncil);
  assert.equal(explicit.season,season+1);
});

if (process.env.HARDWOOD_COUNCIL_FIXTURE) {
  const passAtOffseason = Array.from({length:100},(_,i)=>i+1).find(i=>hasPassed(i,{ ...councilInput,season }));
  writeFileSync(process.env.HARDWOOD_COUNCIL_FIXTURE,JSON.stringify({ ...snapshot(noDecision), rngSeed:passAtOffseason }));
}

if (process.env.HARDWOOD_GOVERNOR_BALLOT_FIXTURE) {
  const prep={season,fixtureId:regularResults[0].fixtureId,day:1,date:21100};
  const booked=bookGovernorMeeting(governorOffice(noDecision,managed.id),prep,[prep]);
  const brief={stance:'Support',priority:governorFor(managed.id).priority};
  const prepared=resolveGovernorMeeting(booked,managed.id,prep,'Attend',brief,governorEvidence(rosterTeam,standings));
  assert.ok(prepared.last.strength>0);
  writeFileSync(process.env.HARDWOOD_GOVERNOR_BALLOT_FIXTURE,JSON.stringify(snapshot(withGovernorOffice(noDecision,managed.id,prepared))));
}
