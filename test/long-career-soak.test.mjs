import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import { createElement, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { teams } = await mod('data/teams');
const { seasonFixtures } = await mod('data/fixtures');
const { createEmptyCareerHistory } = await mod('types/careerSave');
const { calculateStandings } = await mod('game/calculateStandings');
const { nextPlayoffStage } = await mod('game/seasonProgress');
const { startNextSeason } = await mod('game/seasonTransition');
const { BSBL_RULES } = await mod('game/competitionRules');
const { startBoardEmployment, reviewBoardEmployment, boardJobCandidates, applyBoardJob, acceptBoardJob } = await mod('game/boardEmployment');
const { activeClubBudget } = await mod('game/clubBudgets');
const { previewClubAppointment, transferClubOffice } = await mod('game/clubAppointment');
const { lockRosterContracts, renewPlayerContract } = await mod('game/contracts');
const { availableMarket, prepareProspectMarket, establishMarketBaseline, replacementWageLimit, signFromMarket } = await mod('game/freeAgentMarket');
const { getSigningWageLimit } = await mod('game/freeAgents');
const { projectOffseasonRoster } = await mod('game/contractOffseason');
const { applyRivalRosters } = await mod('game/rivalMarket');
const { runGate, settleGate, gateAmounts, gateWageAllowance } = await mod('game/matchdayFinance');
const { defaultRoutine } = await mod('game/managerRoutine');
const { simulateGame } = await mod('game/simulateGame');
const { createSeededRng } = await mod('game/rng');
const { useSimulationRng } = await mod('game/useSimulationRng');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await mod('game/localSave');
const { packBrowserSave } = await mod('game/savePacking');
const { defaultTactics } = await mod('game/tactics');
const { candidatesForDepartment } = await mod('game/staffDepartment');

const seed = 7229;
const gamesPerClub = 22;
const rules = BSBL_RULES.id;
const ceiling = (team, history) => getSigningWageLimit(team, replacementWageLimit(history, team));

test('a save opened before the first match consumes each simulation draw only once across renders', () => {
  const rolls = [];
  function Probe() {
    const { rng, rngCallsRef } = useSimulationRng(seed, 0);
    const [step, setStep] = useState(0);
    rolls.push(rng());
    assert.equal(rngCallsRef.current, step + 1);
    if (step < 2) setStep(step + 1);
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  const continuous = createSeededRng(seed);
  assert.deepEqual(rolls, [continuous(), continuous(), continuous()]);
});

test('loading and switching long careers matches replaying every saved RNG draw', () => {
  const continuous = createSeededRng(seed);
  let position = 0;
  for (const offset of [0, 1, 61390, 5000123]) {
    while (position < offset) { continuous(); position++; }
    // Compare a resumed stream to an independently stepped stream, across wraparound.
    const restored = createSeededRng(seed, offset);
    const afterWrap = createSeededRng(seed, offset + 2 ** 32);
    const next = continuous();
    position++;
    assert.equal(restored(), next);
    assert.equal(afterWrap(), next);
  }
  const expected = createSeededRng(seed, position)();
  function Probe() {
    const { rng, reset, rngCallsRef } = useSimulationRng(seed, position);
    assert.equal(rng(), expected);
    reset(137, 527);
    assert.equal(rng(), createSeededRng(137, 527)());
    assert.equal(rngCallsRef.current, 528);
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
});

test('budgeted British career: forty real rollovers, yearly match/salary data, dismissal and packed save continuity', { timeout: 35_000 }, (t) => {
  let club = lockRosterContracts(teams.find(({ id }) => id === 'bristol-breakers'));
  let history = establishMarketBaseline({ ...createEmptyCareerHistory(), competitionRulesId: rules, clubBudgetVersion: 1 }, club);
  let routine = defaultRoutine;
  let board = { ...startBoardEmployment(club,1,gamesPerClub,undefined,ceiling(club,history)), protectedFirstSeason:true };
  let dismissals = 0, deals = 0, realGames = 0, generatedRivals = 0, saveBytes = 0, packedBytes = 0;
  let stream = createSeededRng(seed);
  let draws = 0;
  const rng = () => { draws++; return stream(); };
  const play = (map, homeId, awayId, fixtureId, forcedLoss = false, sampled = false) => {
    if (sampled && !forcedLoss) {
      realGames++;
      return { ...simulateGame(map.get(homeId),map.get(awayId),{competitionRulesId:rules,rng,collectShotQuality:false}), fixtureId };
    }
    // This additional soak is for owner/finance/packaging. The existing first-match test
    // runs every game through the engine; use deterministic narrow-margin scores here.
    const homeWins = forcedLoss ? awayId === club.id : rng() < .62;
    return { homeTeamId:homeId, awayTeamId:awayId, homeScore:homeWins?80:76, awayScore:homeWins?76:80,
      winnerTeamId: homeWins?homeId:awayId, fixtureId, matchupLabel:'Soak fixture', summary:'',topPerformers:[] };
  };
  for (let year = 1; year <= 40; year++) {
    const league = applyRivalRosters(teams.map((team) => team.id === club.id ? club : team),history,year,club.id);
    const map = new Map(league.map((team) => [team.id,team]));
    const ids = league.flatMap(team => team.roster.map(({id}) => id));
    assert.equal(new Set(ids).size,ids.length,`duplicate roster identity year ${year}`);
    assert.ok(league.every(team => team.roster.length >= 8),`viable roster year ${year}`);
    assert.equal(board.clubId,club.id);
    assert.equal(board.season,year);
    assert.equal(board.played,0);

    let receipts;
    let samplePlayed = false;
    const regularResults = seasonFixtures.map((g) => {
      const managed = g.homeTeamId === club.id || g.awayTeamId === club.id;
      const forcedLoss = year === 2 && managed; // Prove an authored worst-case warning and eligibility, not AI tuning.
      if (g.homeTeamId === club.id) {
        const receipt = runGate(g,year,club,map.get(g.awayTeamId),18);
        assert.ok(receipt);
        receipts = settleGate(receipts,receipt);
        assert.equal(settleGate(receipts,receipt),receipts);
        assert.ok(gateAmounts(receipt).net > 0);
      }
      const sample = managed && !samplePlayed && !forcedLoss;
      if (sample) samplePlayed = true;
      return play(map,g.homeTeamId,g.awayTeamId,g.id,forcedLoss,sample);
    });
    assert.equal(receipts.length,11);
    history = { ...history, matchdayReceipts:[...(history.matchdayReceipts ?? []), ...receipts] };

    const standings = calculateStandings(league,regularResults);
    const playoffResults = [];
    for(let stage=0;stage<3;stage++) for(const {homeTeamId,awayTeamId,id} of nextPlayoffStage(standings,playoffResults)) {
      playoffResults.push(play(map,homeTeamId,awayTeamId,id,false,homeTeamId===club.id||awayTeamId===club.id));
    }
    assert.deepEqual([regularResults.length,playoffResults.length],[132,7]);
    const final = reviewBoardEmployment(board,club,regularResults,true);
    if (year===2) {
      assert.ok(final.outOfWork,'year 2 poor-score scenario must produce dismissal');
      assert.ok(final.ledger.some(row => row.kind==='Warning'));
    }

    history = prepareProspectMarket(history,club,year+1,seed);
    if (!final.outOfWork) {
      for (const p of [...club.roster].sort((a,b) => b.overall-a.overall).slice(0,4)) club=renewPlayerContract(club,p.id);
      const eligible = availableMarket(history,club,league).filter(entry => entry.intakeSeason === year+1);
      for (const {player} of eligible) {
        if (projectOffseasonRoster(club).shortage===0) break;
        const offer = signFromMarket(club,history,player.id,true);
        if (offer) { club=offer.team; history=offer.history; deals++; }
      }
      assert.equal(projectOffseasonRoster(club).shortage,0,`no senior replacements within budgets year ${year}`);
    }
    const retiringIds = new Set(projectOffseasonRoster(club).retiring.map(({id})=>id));
    const next = startNextSeason({ season:year,history,team:club,routine,standings,regularResults,playoffResults,
      remainingRegularGames:0,matchInProgress:false,talentSeed:seed,clubs:teams,dismissed:Boolean(final.outOfWork) });
    assert.equal(next?.season,year+1);
    club=next.team; routine=next.routine;
    history = { ...next.history, boardReviews:[...(next.history.boardReviews ?? []), { clubId:club.id,
      clubName:club.name, season:year, review:final.review, wins:final.wins, targetWins:final.targetWins,ledger:final.ledger }] };
    assert.equal(history.resultArchive.length,year);
    assert.equal(history.managerRecord.regularSeasonWins+history.managerRecord.regularSeasonLosses,year*22);
    assert.ok(history.rivalRollover.signings >= 0);
    generatedRivals+=history.rivalRollover.signings;
    assert.equal(Object.keys(history.rivalRosters).length,teams.length-1);
    assert.equal(history.matchdayReceipts.length,11);
    assert.ok(gateWageAllowance(history,club.id)>0);
    assert.equal(history.leagueBudgetGrowth[rules],Math.min(10,year*2));
    assert.ok(activeClubBudget(club,history).modelLimit>0);
    assert.ok(candidatesForDepartment(routine.department).some(row=>row.id===`staff-intake-${year+1}-0`));
    assert.ok(availableMarket(history,club).every(({player})=>!retiringIds.has(player.id)));
    board=startBoardEmployment(club,year+1,gamesPerClub,final,ceiling(club,history));
    history={...history,boardEmployment:board};
    if (board.outOfWork) {
      dismissals++;
      const clubs = applyRivalRosters(teams.map(team=>team.id===club.id?club:team),history,year+1,club.id);
      const rescue = boardJobCandidates(board,clubs).find(v=>v.rescue);
      assert.ok(rescue);
      board=applyBoardJob(board,clubs,rescue.clubId);
      const replacement=lockRosterContracts(clubs.find(r=>r.id===rescue.clubId));
      const budget=previewClubAppointment(history,replacement,year+1,gamesPerClub);
      const accepted=acceptBoardJob(board,clubs,replacement.id,year+1,gamesPerClub,budget.backedCeiling);
      assert.equal(accepted.clubId,replacement.id);
      assert.equal(accepted.outOfWork,undefined);
      history=transferClubOffice({...history,boardEmployment:board},club,replacement,accepted);
      assert.deepEqual(history.rivalRosters[club.id].map(({id})=>id),club.roster.map(({id})=>id));
      assert.equal(history.rivalRosters[replacement.id],undefined,'the club now managed is no rival');
      assert.equal(history.managerRecord.seasonsCompleted,year);
      club=replacement; board=accepted; routine=defaultRoutine;
    }
    if (year%10===0) {
      const save=makeLocalSeasonSave([],defaultTactics,[],club.id,'Balanced',null,club,[],[],seed,draws,
        {currentSeason:year+1,careerPhase:'Regular Season',careerHistory:history},routine);
      const exported=encodeLocalSeasonSave(save), packed=packBrowserSave(exported);
      const loaded=decodeLocalSeasonSave(packed);
      assert.ok(loaded,`packed career after season ${year}`);
      assert.deepEqual(decodeLocalSeasonSave(exported),loaded);
      assert.equal(loaded.currentSeason,year+1);
      assert.equal(loaded.rngCalls,draws);
      // Same replay restoration as the app hook; check the next simulation draw agrees.
      const reloaded = createSeededRng(loaded.rngSeed, loaded.rngCalls);
      assert.equal(reloaded(),rng());
      stream=reloaded;
      assert.equal(loaded.careerHistory.boardEmployment.clubId,club.id);
      assert.equal(loaded.careerHistory.boardReviews.length,year);
      assert.deepEqual(loaded.careerHistory.resultArchive.map(row=>row.managedClubId),
        loaded.careerHistory.boardReviews.map(row=>row.clubId), 'archived clubs still match their appointments after reload');
      assert.ok(packed.length<2*1024*1024,`packed career after season ${year}: ${packed.length}`);
      saveBytes=Buffer.byteLength(exported); packedBytes=Buffer.byteLength(packed);
      history=loaded.careerHistory; board=history.boardEmployment; club=loaded.selectedTeamState; routine=loaded.managerRoutine;
    }
  }
  assert.ok(dismissals>=1 && deals>=1 && generatedRivals>=50 && realGames>=39);
  assert.equal(board.season,41);
  t.diagnostic(JSON.stringify({dismissals,deals,generatedRivals,realGames,saveBytes,packedBytes}));
});
