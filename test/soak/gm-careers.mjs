// Optional, CPU-intensive. Run from the repository root:
// node test/soak/gm-careers.mjs 5 BSBL NABL IB2 FPL
// No prefilled scores. Each year starts from the last decoded career, including
// roster moves, archived results, contracts and the simulation RNG stream.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
const load = path => server.ssrLoadModule('/src/' + path + '.ts');
const { competitions, fixturesForLeague, leagueForRules } = await load('data/competitions');
const { nationalKeys } = await load('data/nationalFormats');
const { collegeTeams } = await load('data/collegeTeams');
const { collegeScheduleFor, collegeOverview, simulateCollegeFixture } = await load('game/collegeCompetition');
const { startDraft, advanceDraft, draftComplete } = await load('game/nablDraft');
const { nablLotteryWeights } = await load('game/nablCouncil');
const { nablTables, nablPostseason } = await load('game/nablPostseason');
const { europePostseason } = await load('game/europePostseason');
const { iberianPromotion } = await load('game/iberianPromotion');
const { iberianMembership } = await load('game/iberianPyramid');
const { nationalPostseason } = await load('game/nationalPostseason');
const { getChampion } = await load('game/playoffs');
const { nextPlayoffStage, remainingFixtures } = await load('game/seasonProgress');
const { isPlayInGame, usesIdentifiedFixtures, quarterLength } = await load('game/competitionRules');
const { calculateStandings } = await load('game/calculateStandings');
const { defaultRoutine, prepareForMatch, beginNextWeek, resolveLineup, getPreparationEdge } = await load('game/managerRoutine');
const { applyPostGameCondition } = await load('game/playerCondition');
const { applyPostGameDevelopment } = await load('game/playerDevelopment');
const { defaultTactics } = await load('game/tactics');
const { createDefaultRotation } = await load('game/rotation');
const { clubFixtureTurnarounds } = await load('game/fixtureCalendar');
const { compactFixtureResult, simulateGame } = await load('game/simulateGame');
const { createSeededRng } = await load('game/rng');
const { startNextSeason } = await load('game/seasonTransition');
const { lockRosterContracts, MIN_ROSTER_SIZE, renewPlayerContract, getTeamAnnualWages } = await load('game/contracts');
const { activeClubBudget } = await load('game/clubBudgets');
const { projectOffseasonRoster } = await load('game/contractOffseason');
const { establishMarketBaseline, prepareProspectMarket, availableMarket, signFromMarket } = await load('game/freeAgentMarket');
const { applyRivalRosters } = await load('game/rivalMarket');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await load('game/localSave');
const { packBrowserSave } = await load('game/savePacking');

const seed = 4427;
const years = Number(process.argv[2] ?? 5);
const keys = process.argv.length > 3 ? process.argv.slice(3) : ['BSBL', 'NABL', 'IB2', 'FPL'];

function completeCollege(season, history) {
  const previous = history.nablDraftArchive?.flatMap(draft => [...new Set([
    ...draft.selections.map(pick => pick.playerId), ...(draft.entryDepartures ?? []),
  ])].map(playerId => ({ playerId, season: draft.season })));
  const teams = collegeTeams(season, seed, previous);
  const clubs = new Map(teams.map(team => [team.id, team]));
  const schedule = collegeScheduleFor(teams, season);
  const play = fixture => simulateCollegeFixture(clubs, fixture, seed, season);
  const games = schedule.map(play);
  for (let round = 0; round < 20; round++) {
    const stage = collegeOverview(teams, schedule, games);
    if (stage.champion) return { season, games, reports: [], watch: [] };
    assert.ok(stage.next.length);
    games.push(...stage.next.map(play));
  }
  assert.fail('College bracket did not finish');
}

function bracket(key, standings, regular, play) {
  const games = [];
  const tables = key === 'NABL' ? nablTables(standings, regular) : undefined;
  for (let pass = 0; pass < 30; pass++) {
    const stage = tables ? nablPostseason(tables, games, regular)
      : key === 'BSBL' ? { next: nextPlayoffStage(standings, games), champion: getChampion(standings, games) }
      : key === 'IB2' ? iberianPromotion(standings, games)
      : nationalKeys.includes(key) ? nationalPostseason(key, standings, games)
      : europePostseason(competitions[key].id, standings, games);
    if (!stage.next.length) {
      assert.ok(stage.champion);
      return { games, champion: stage.champion.standing.teamId };
    }
    games.push(...stage.next.map(play));
  }
  assert.fail('Pro bracket did not finish within the app’s 30 passes');
}

function run(start) {
  const stock = competitions[start].teams;
  let team = lockRosterContracts(stock.find(c => ['Orlando Comets', 'Bristol Breakers'].includes(c.name)) ?? stock[0]);
  const id = team.id;
  const managed = game => game.homeTeamId === id || game.awayTeamId === id;
  let history = establishMarketBaseline({ ...createEmptyCareerHistory(), clubBudgetVersion: 1,
    competitionRulesId: competitions[start].id, talentSeed: seed }, team);
  let routine = { ...defaultRoutine, lineup: 'staff', training: 'staff' };
  let calls = 0, random = createSeededRng(seed);
  const rng = () => { calls++; return random(); };
  let wins = 0, losses = 0, titles = 0, playInWins = 0, playInLosses = 0, playoffWins = 0, playoffLosses = 0;
  function checkpoint(season, results = [], playoffs = []) {
    const save = makeLocalSeasonSave(results, defaultTactics, playoffs, id, 'Balanced', createDefaultRotation(team),
      team, [], [], seed, calls, { currentSeason: season, careerPhase: results.length ? 'Offseason' : 'Regular Season',
        careerHistory: history }, routine);
    const exported = encodeLocalSeasonSave(save);
    assert.ok(Buffer.byteLength(exported) <= 32 * 1024 * 1024, 'Export exceeds the file import limit');
    const packed = packBrowserSave(exported);
    const restored = decodeLocalSeasonSave(packed);
    assert.equal(restored?.currentSeason, season);
    assert.equal(restored.selectedTeamId, id);
    assert.equal(restored.rngCalls, calls);
    assert.equal(restored.results.length, results.length);
    assert.equal(restored.playoffResults.length, playoffs.length);
    assert.deepEqual(activeClubBudget(restored.selectedTeamState, restored.careerHistory), activeClubBudget(team, history));
    assert.deepEqual(restored.selectedTeamState.roster.map(p => p.id), team.roster.map(p => p.id));
    assert.equal(getTeamAnnualWages(restored.selectedTeamState), getTeamAnnualWages(team));
    ({ selectedTeamState: team, careerHistory: history, managerRoutine: routine } = restored);
    random = createSeededRng(restored.rngSeed, restored.rngCalls);
    return { regularResults: restored.results, playoffResults: restored.playoffResults, size: packed.length };
  }

  for (let season = 1; season <= years; season++) {
    const rules = history.competitionRulesId;
    const key = leagueForRules(rules);
    const iberian = ['IBL', 'IB2'].includes(key);
    const world = iberian ? [...competitions.IBL.teams, ...competitions.IB2.teams] : competitions[key].teams;
    const clubs = applyRivalRosters(world.map(c => c.id === id ? team : c), history, season, id);
    const byId = new Map(clubs.map(c => [c.id, c]));
    const ids = clubs.flatMap(c => c.roster.map(p => p.id));
    assert.equal(new Set(ids).size, ids.length, 'Duplicate player registration');
    assert.ok(clubs.every(c => c.roster.length >= MIN_ROSTER_SIZE && c.roster.length <= 14));
    const members = iberian ? iberianMembership(history.iberianPyramid, season)[key] : undefined;
    const active = members ? members.map(mid => byId.get(mid)) : clubs;
    assert.ok(active.some(c => c.id === id));
    const prior = history.standingsArchive.at(-1)?.standings.map(row => row.teamId);
    const schedule = fixturesForLeague(key, season, prior, members);
    assert.equal(new Set(schedule.map(f => f.id)).size, schedule.length);
    const rest = clubFixtureTurnarounds(key, season, schedule.filter(managed));
    function play(fixture) {
      const own = managed(fixture);
      const side = fixture.homeTeamId === id ? 'home' : 'away';
      const clearDays = rest.get(fixture.id);
      if (own) ({ team, routine } = prepareForMatch(team, routine, 'Balanced', clearDays));
      const rotation = own && resolveLineup(team, createDefaultRotation(team), routine, clearDays);
      const club = cid => cid === id ? team : byId.get(cid);
      const game = simulateGame(club(fixture.homeTeamId), club(fixture.awayTeamId), {
        rng, competitionRulesId: rules, neutralVenue: fixture.neutralVenue, onCourtFatigue: true,
        collectShotQuality: own, collectSpots: own, enablePlaybook: own, collectImpact: own, collectPlaybook: own,
        ...(own && { [side + 'Rotation']: rotation, [side + 'Preparation']: getPreparationEdge(routine.completed) }),
      });
      assert.notEqual(game.homeScore, game.awayScore);
      for (const end of ['home', 'away']) {
        const box = game[end + 'BoxScore'];
        assert.equal(box.reduce((n, p) => n + p.points, 0), game[end + 'Score']);
        assert.ok(box.every(p => p.teamId === game[end + 'TeamId']));
      }
      if (own) {
        const minutes = new Map(game[side + 'BoxScore'].map(p => [p.playerId, p.minutes]));
        const played = rotation.map(row => ({ ...row, minutes: minutes.get(row.playerId) ?? 0 }));
        team = applyPostGameCondition(lockRosterContracts(team), played, routine.completed.at(-1)?.focus ?? 'Balanced',
          minutes, { clearDays, recoverySlots: routine.completed.filter(s => s.focus === 'Conditioning').length,
            regulationMinutes: 4 * quarterLength(rules) }).team;
        team = applyPostGameDevelopment(team, played).team;
        routine = beginNextWeek(routine);
      }
      return usesIdentifiedFixtures(rules) ? { ...(own ? game : compactFixtureResult(game)), fixtureId: fixture.id } : game;
    }
    const regular = schedule.map(play);
    const standings = calculateStandings(active, regular, key === 'NABL' ? undefined : { drawSeed: seed + ':' + season });
    const { games, champion } = bracket(key, standings, regular, play);
    const collegeSeason = key === 'NABL' ? completeCollege(season, history) : undefined;
    if (collegeSeason) {
      const draft = startDraft({ season, seed, standings, regularResults: regular, playoffResults: games, collegeSeason,
        previousDrafts: history.nablDraftArchive, lotteryWeights: nablLotteryWeights(history, season) });
      assert.ok(draft);
      history = { ...history, nablDraft: advanceDraft(draft, '', active), collegeBasketball: collegeSeason };
      assert.ok(draftComplete(history.nablDraft));
    }
    const { regularResults, playoffResults, size } = checkpoint(season, regular, games);
    assert.deepEqual(remainingFixtures(schedule, regularResults), []);
    const table = calculateStandings(active, regularResults, key === 'NABL' ? undefined : { drawSeed: seed + ':' + season });
    assert.deepEqual(table, standings);
    // Renew in rating order or shop for a legal replacement. Never create extra players for the test.
    for (const p of [...team.roster].sort((a, b) => b.overall - a.overall)) {
      if (projectOffseasonRoster(team).team.roster.length >= 10) break;
      team = renewPlayerContract(team, p.id);
    }
    history = prepareProspectMarket(history, team, season + 1, seed);
    for (const entry of availableMarket(history, team, clubs)) {
      if (projectOffseasonRoster(team).team.roster.length >= 10) break;
      const signed = signFromMarket(team, history, entry.player.id, true);
      if (signed) ({ team, history } = signed);
    }
    const next = startNextSeason({ season, history, team, routine, standings: table, regularResults, playoffResults,
      remainingRegularGames: 0, matchInProgress: false, talentSeed: seed, clubs: world });
    assert.ok(next, key + ' rollover in Season ' + season);
    ({ team, routine, history } = next);
    checkpoint(next.season);
    wins += regular.filter(g => g.winnerTeamId === id).length;
    losses += regular.filter(g => managed(g) && g.winnerTeamId !== id).length;
    for (const game of playoffResults.filter(managed)) {
      if (isPlayInGame(game)) {
        if (game.winnerTeamId === id) playInWins++;
        else playInLosses++;
      } else if (game.winnerTeamId === id) playoffWins++;
      else playoffLosses++;
    }
    if (champion === id) titles++;
    const record = history.managerRecord;
    assert.equal(record.regularSeasonWins, wins);
    assert.equal(record.regularSeasonLosses, losses);
    assert.equal(record.playInWins ?? 0, playInWins);
    assert.equal(record.playInLosses ?? 0, playInLosses);
    assert.equal(record.playoffWins, playoffWins);
    assert.equal(record.playoffLosses, playoffLosses);
    assert.equal(record.championships, titles);
    assert.equal(history.champions.length, season);
    assert.equal(history.champions.at(-1).championTeamId, champion);
    assert.equal(history.resultArchive.length, season);
    const archived = history.resultArchive.at(-1);
    assert.equal(archived.managedClubId, id);
    assert.equal(archived.competitionRulesId, rules);
    assert.equal(archived.regularSeasonResults.length, schedule.length);
    const points = regular.filter(managed).reduce((n, game) => n + (game.homeTeamId === id ? game.homeScore : game.awayScore), 0);
    assert.equal(archived.managedClubPlayers.league.reduce((n, p) => n + p.points, 0), points);
    assert.equal(archived.playInResults?.length ?? 0, playoffResults.filter(isPlayInGame).length);
    assert.equal(archived.playoffResults.length + (archived.playInResults?.length ?? 0), playoffResults.length);
    if (collegeSeason) {
      assert.equal(history.nablDraftArchive.length, season);
      const picks = history.nablDraftArchive.flatMap(d => d.selections.map(p => p.playerId));
      assert.equal(new Set(picks).size, 60 * season);
    }
    console.log(JSON.stringify({ key, season, id, champion, regular: regular.length, playoffs: games.length,
      college: collegeSeason?.games.length ?? 0, next: leagueForRules(history.competitionRulesId), packedChars: size }));
  }
}

try {
  assert.ok(Number.isInteger(years) && years > 0);
  for (const key of keys) run(key);
} finally {
  await server.close();
}
