// Optional, CPU-intensive. Run from the repository root:
// node test/soak/gm-careers.mjs 5 BSBL NABL IB2 FPL
// TRANSFER_SOAK=1 node test/soak/gm-careers.mjs 3 BSBL NABL IB2 FPL
// GM_SEED=7229 GM_CLUB_ID=ops-07 node test/soak/gm-careers.mjs 5 OPS
// No prefilled scores. Each year starts from the last decoded career, including
// roster moves, archived results, contracts and the simulation RNG stream.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
const load = path => server.ssrLoadModule('/src/' + path + '.ts');
const { competitions, fixturesForLeague, leagueForClub, leagueForRules } = await load('data/competitions');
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
const { isPlayInGame, usesIdentifiedFixtures, quarterLength, regulationPeriods, MAX_POSTSEASON_PASSES } = await load('game/competitionRules');
const { calculateStandings } = await load('game/calculateStandings');
const { defaultRoutine, prepareForMatch, beginNextWeek, resolveLineup, getPreparationEdge } = await load('game/managerRoutine');
const { applyPostGameCondition } = await load('game/playerCondition');
const { applyPostGameDevelopment } = await load('game/playerDevelopment');
const { defaultTactics } = await load('game/tactics');
const { createDefaultRotation } = await load('game/rotation');
const { clubFixtureTurnarounds, scheduledRoundDay } = await load('game/fixtureCalendar');
const { prepareRival, recordRivalWorkload } = await load('game/rivalWorkload');
const { coachPlayProfile } = await load('game/playbook');
const { compactFixtureResult, startMatch, finishMatch } = await load('game/simulateGame');
const { createSeededRng } = await load('game/rng');
const { startNextSeason } = await load('game/seasonTransition');
const { lockRosterContracts, MIN_ROSTER_SIZE, renewPlayerContract, getTeamAnnualWages } = await load('game/contracts');
const { activeClubBudget } = await load('game/clubBudgets');
const { projectOffseasonRoster } = await load('game/contractOffseason');
const { establishMarketBaseline, prepareProspectMarket, availableMarket, signFromMarket } = await load('game/freeAgentMarket');
const { applyRivalRosters } = await load('game/rivalMarket');
const { squadForRound } = await load('game/transferBook');
const { rivalWageBudget } = await load('game/rivalRollover');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await load('game/localSave');
const { packBrowserSave } = await load('game/savePacking');
const transfers = process.env.TRANSFER_SOAK === '1'
  ? await (await import('./transfer-window.mjs')).loadTransferChecks(load) : undefined;

const seed = Number(process.env.GM_SEED?.trim() || 4427);
// The cohort a new career starts with (see App.tsx). GM_FIRST_NAMES=1 runs a career begun before the shared name lists.
const cohort = process.env.GM_FIRST_NAMES === '1' ? undefined : { version: 1, seed, firstSeason: 1, faces: 3, worldBankFrom: 1, namesFrom: 1 };
const generated = /^(intake|rival|caretaker|col|nabl-overseas|brit-academy)-/;
// Counts full names held by more than one person. Nobody a marked career generates may be among them;
// stock players and other leagues' replacements can still repeat each other.
function sharedNames(label, players) {
  const holders = new Map();
  for (const player of players) holders.set(player.name, (holders.get(player.name) ?? new Set()).add(player.id));
  const shared = [...holders].filter(([, ids]) => ids.size > 1);
  if (cohort) for (const [name, ids] of shared) {
    assert.ok(![...ids].some(id => generated.test(id)), label + ': ' + name + ' is held by ' + [...ids].join(' and '));
  }
  return shared.length;
}
const selected = process.env.GM_CLUB_ID?.trim();
const years = Number(process.argv[2] ?? 5);
const keys = process.argv.length > 3 ? process.argv.slice(3)
  : selected ? [leagueForClub(selected)] : ['BSBL', 'NABL', 'IB2', 'FPL'];

function completeCollege(season, history) {
  const previous = history.nablDraftArchive?.flatMap(draft => [...new Set([
    ...draft.selections.map(pick => pick.playerId), ...(draft.entryDepartures ?? []),
  ])].map(playerId => ({ playerId, season: draft.season })));
  const teams = collegeTeams(season, seed, previous, history.portraitCohort);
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
  for (let pass = 0; pass < MAX_POSTSEASON_PASSES; pass++) {
    const stage = tables ? nablPostseason(tables, games, regular)
      : key === 'BSBL' ? { next: nextPlayoffStage(standings, games), champion: getChampion(standings, games) }
      : key === 'IB2' ? iberianPromotion(standings, games)
      : nationalKeys.includes(key) ? nationalPostseason(key, standings, games)
      : europePostseason(competitions[key].id, standings, games);
    if (!stage.next.length) {
      assert.ok(stage.champion);
      return { games, champion: stage.champion.standing.teamId, postseasonPasses: pass + 1 };
    }
    games.push(...stage.next.map(play));
  }
  assert.fail('Pro bracket did not finish within the app’s ' + MAX_POSTSEASON_PASSES + ' passes');
}

function run(start) {
  const stock = competitions[start].teams;
  const defaultId = { BSBL: 'bristol-breakers', NABL: 'nabl-orl' }[start] ?? stock[0].id;
  const opening = stock.find(c => c.id === (selected || defaultId));
  assert.ok(opening, 'Unknown starting club in ' + start + ': ' + (selected || defaultId));
  let team = lockRosterContracts(opening);
  const id = team.id;
  const managed = game => game.homeTeamId === id || game.awayTeamId === id;
  let history = establishMarketBaseline({ ...createEmptyCareerHistory(), clubBudgetVersion: 1,
    competitionRulesId: competitions[start].id, talentSeed: seed, ...(cohort && { portraitCohort: cohort }) }, team);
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
    assert.deepEqual(restored.careerHistory.rivalWorkload, history.rivalWorkload);
    if (transfers) assert.deepEqual(restored.careerHistory.transferMarket, JSON.parse(exported).careerHistory.transferMarket);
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
    const members = iberian ? iberianMembership(history.iberianPyramid, season)[key] : undefined;
    const prior = history.standingsArchive.at(-1)?.standings.map(row => row.teamId);
    const schedule = fixturesForLeague(key, season, prior, members);
    const market = transfers?.open(key, season, team, history, world, schedule.filter(managed));
    if (market) ({ team, history } = market);
    const rosters = () => applyRivalRosters(world.map(c => c.id === id ? team : c), history, season, id);
    let clubs = rosters();
    const byId = new Map(clubs.map(c => [c.id, c]));
    const ids = clubs.flatMap(c => c.roster.map(p => p.id));
    assert.equal(new Set(ids).size, ids.length, 'Duplicate player registration');
    assert.ok(clubs.every(c => c.roster.length >= MIN_ROSTER_SIZE && c.roster.length <= 14));
    let active = members ? members.map(mid => byId.get(mid)) : clubs;
    assert.ok(active.some(c => c.id === id));
    assert.equal(new Set(schedule.map(f => f.id)).size, schedule.length);
    const rest = clubFixtureTurnarounds(key, season, schedule.filter(managed));
    const dates = new Map(schedule.map(f => [f.id, scheduledRoundDay(key, season, f.round)]));
    const regulationMinutes = regulationPeriods(rules) * quarterLength(rules);
    const workload = history.workloadPlans?.season === season ? history.workloadPlans : undefined;
    let rivalWorkload = history.rivalWorkload;
    const appearances = new Set();
    function play(fixture) {
      const own = managed(fixture);
      const side = fixture.homeTeamId === id ? 'home' : 'away';
      const clearDays = rest.get(fixture.id);
      if (own) ({ team, routine } = prepareForMatch(team, routine, 'Balanced', clearDays));
      // Match the delegated Quick Sim path. The schedule supplies dates only for regular games.
      const day = dates.get(fixture.id);
      const prepare = clubId => clubId === id
        ? { team, rotation: resolveLineup(team, createDefaultRotation(team), routine, clearDays) }
        : prepareRival(squadForRound(byId.get(clubId), history, season, day === undefined ? undefined : fixture.round),
          rivalWorkload, season, day, { injuries: true });
      const home = prepare(fixture.homeTeamId), away = prepare(fixture.awayTeamId);
      const match = startMatch(home.team, away.team, {
        homeRotation: home.rotation, awayRotation: away.rotation,
        rng, competitionRulesId: rules, neutralVenue: fixture.neutralVenue, onCourtFatigue: true,
        collectShotQuality: own, collectSpots: own, enablePlaybook: own, collectImpact: own, collectPlaybook: own,
        ...(own && {
          [side + 'Workload']: workload?.limits?.[fixture.id] ?? {},
          [side + 'Preparation']: { ...getPreparationEdge(routine.completed), playCoach: coachPlayProfile(routine.department) },
        }),
      });
      const game = finishMatch(match, rng);
      assert.notEqual(game.homeScore, game.awayScore);
      for (const end of ['home', 'away']) {
        const box = game[end + 'BoxScore'];
        const club = match[end].team;
        assert.equal(box.reduce((n, p) => n + p.points, 0), game[end + 'Score']);
        assert.ok(box.every(p => p.teamId === club.id));
        if (market && day !== undefined) for (const player of box.filter(p => p.minutes > 0)) {
          const key = fixture.round + ':' + player.playerId;
          assert.ok(!appearances.has(key), 'Player appeared twice in round ' + key);
          appearances.add(key);
        }
        if (day !== undefined && club.id !== id && box.length) {
          rivalWorkload = recordRivalWorkload(rivalWorkload, season, day, club, box,
            { injuries: true, roster: byId.get(club.id).roster });
        }
      }
      if (own) {
        const box = new Map(game[side + 'BoxScore'].map(p => [p.playerId, p]));
        const minutes = new Map(team.roster.map(p => [p.id, box.get(p.id)?.minutes ?? 0]));
        const played = match[side].rotation.map(row => ({ ...row,
          minutes: Math.min(regulationMinutes, minutes.get(row.playerId) ?? 0),
          isStarter: box.get(row.playerId)?.isStarter ?? false,
        }));
        team = applyPostGameCondition(lockRosterContracts(team), played, routine.completed.at(-1)?.focus ?? 'Balanced',
          minutes, { clearDays, regulationMinutes, recoverySlots: routine.completed.filter(s => s.focus === 'Conditioning').length },
          game[side + 'BoxScore']).team;
        team = applyPostGameDevelopment(team, played).team;
        routine = beginNextWeek(routine);
        if (market && day !== undefined) {
          const previous = history.rivalRosters;
          history = market.afterGame(team, { ...history, rivalWorkload }, day);
          if (previous !== history.rivalRosters) {
            clubs = rosters();
            for (const club of clubs) byId.set(club.id, club);
            active = members ? members.map(mid => byId.get(mid)) : clubs;
          }
        }
      }
      return usesIdentifiedFixtures(rules) ? { ...(own ? game : compactFixtureResult(game)), fixtureId: fixture.id } : game;
    }
    const regular = schedule.map(play);
    const standings = calculateStandings(active, regular, key === 'NABL' ? undefined : { drawSeed: seed + ':' + season });
    const { games, champion, postseasonPasses } = bracket(key, standings, regular, play);
    assert.equal(Object.keys(rivalWorkload.clubs).length, active.length - 1);
    history = { ...history, rivalWorkload };
    const deals = market?.close(team, history);
    const names = {};
    const collegeSeason = key === 'NABL' ? completeCollege(season, history) : undefined;
    if (collegeSeason) {
      const draft = startDraft({ season, seed, standings, regularResults: regular, playoffResults: games, collegeSeason,
        previousDrafts: history.nablDraftArchive, lotteryWeights: nablLotteryWeights(history, season), portraits: history.portraitCohort });
      assert.ok(draft);
      names.board = sharedNames('Season ' + season + ' draft board', [...draft.prospects.map(prospect => prospect.player),
        ...clubs.flatMap(club => club.roster), ...availableMarket(history, team).map(entry => entry.player)]);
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
    transfers?.checkWorld(team, history, next.season, true);
    const opening = applyRivalRosters(world.map(c => c.id === id ? team : c), history, next.season, id);
    const registered = opening.flatMap(c => c.roster.map(p => p.id));
    assert.equal(new Set(registered).size, registered.length, 'Duplicate opening registration after reload');
    assert.ok(availableMarket(history, team).every(({ player }) => !registered.includes(player.id)));
    names.world = sharedNames('Season ' + next.season + ' opening', [...opening.flatMap(c => c.roster),
      ...availableMarket(history, team).map(entry => entry.player), ...(history.nablRookieRights ?? []).map(right => right.player)]);
    const opponents = opening.filter(c => c.id !== id);
    const rosterSizes = opponents.map(c => c.roster.length);
    const payroll = {
      clubs: opponents.length, smallest: Math.min(...rosterSizes), largest: Math.max(...rosterSizes),
      players: rosterSizes.reduce((n, size) => n + size, 0),
      firstRoundSigned: 0, picksSigned: 0, rightsHeld: 0,
    };
    if (collegeSeason) {
      const held = new Map(history.nablRookieRights.map(r => [r.player.id, r.teamId]));
      const current = history.nablDraftArchive.at(-1).selections;
      for (const { playerId, teamId, round } of current.filter(p => p.teamId !== id)) {
        const joined = opponents.find(c => c.id === teamId).roster.some(p => p.id === playerId);
        assert.equal(Number(joined) + Number(held.get(playerId) === teamId), 1, 'Lost or duplicated draft rights');
        if (joined) {
          payroll.picksSigned++;
          if (round === 1) payroll.firstRoundSigned++;
        } else payroll.rightsHeld++;
      }
      assert.ok([...held.keys()].every(pid => !registered.includes(pid)), 'Registered rookie still held as an unsigned right');
    }
    for (const club of opponents) {
      const stock = world.find(c => c.id === club.id);
      assert.ok(getTeamAnnualWages(club) <= rivalWageBudget(stock, history), club.id + ' exceeds wage budget');
      assert.equal(new Set(club.roster.map(p => p.position)).size, 5, club.id + ' needs positional cover');
      assert.ok(club.roster.length >= MIN_ROSTER_SIZE && club.roster.length <= 14);
    }
    const rivals = history.rivalRollover;
    assert.equal(rivals.marketSignings + rivals.coverSignings, rivals.signings);
    assert.ok(rivals.developed > 0, 'Rival appearances should produce development');
    if (market && history.rivalWorkload) {
      assert.equal(history.rivalWorkload.season, next.season);
      assert.deepEqual(history.rivalWorkload.clubs, {});
      assert.ok(Object.keys(history.rivalWorkload.injuries).length, 'Only returning injuries should carry over');
    } else assert.equal(history.rivalWorkload, undefined, 'Rival workload should reset on rollover');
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
    const standing = table.find(row => row.teamId === id);
    console.log(JSON.stringify({ seed, key, season, id, wins: standing.wins, losses: standing.losses,
      champion, regular: regular.length, playoffs: games.length, postseasonPasses, rivals, payroll, deals, sharedNames: names,
      college: collegeSeason?.games.length ?? 0, next: leagueForRules(history.competitionRulesId), packedChars: size }));
  }
}

try {
  assert.ok(Number.isInteger(years) && years > 0);
  assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'GM_SEED must be an unsigned 32-bit integer');
  assert.ok(!selected || keys.length === 1, 'Specify one starting league when using GM_CLUB_ID');
  for (const key of keys) {
    assert.ok(Object.hasOwn(competitions, key), 'Unknown starting league: ' + key);
    run(key);
  }
} finally {
  await server.close();
}
