import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const load = path => vite.ssrLoadModule('/src/'+path+'.ts');
const { competitions, fixturesForLeague } = await load('data/competitions');
const { nablTeams, createNablSchedule } = await load('data/nabl');
const { collegeTeams } = await load('data/collegeTeams');
const { collegeOverview, collegeScheduleFor } = await load('game/collegeCompetition');
const { calculateStandings } = await load('game/calculateStandings');
const { nablTables, nablPostseason } = await load('game/nablPostseason');
const { europePostseason } = await load('game/europePostseason');
const { iberianPromotion } = await load('game/iberianPromotion');
const { iberianMembership } = await load('game/iberianPyramid');
const { startDraft, advanceDraft, draftComplete } = await load('game/nablDraft');
const { nablLotteryWeights } = await load('game/nablCouncil');
const { startNextSeason } = await load('game/seasonTransition');
const { applyRivalRosters } = await load('game/rivalMarket');
const { getPlayerContract, lockRosterContracts, renewPlayerContract } = await load('game/contracts');
const { availableMarket, establishMarketBaseline, prepareProspectMarket, signFromMarket } = await load('game/freeAgentMarket');
const { projectOffseasonRoster } = await load('game/contractOffseason');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { defaultRoutine } = await load('game/managerRoutine');
const { defaultTactics } = await load('game/tactics');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await load('game/localSave');
const { packBrowserSave } = await load('game/savePacking');
const { createSeededRng } = await load('game/rng');
const { simulateGame } = await load('game/simulateGame');

// Optional extended run with all 290 clubs in every registration check.
// TRANSFER_SOAK=1 GM_SEED=4427 node --test test/global-career-soak.test.mjs
const transfers = process.env.TRANSFER_SOAK === '1'
  ? await (await import('./soak/transfer-window.mjs')).loadTransferChecks(load) : undefined;
const seed = transfers ? Number(process.env.GM_SEED || 4427) : 4427, years = 40;

function runWindow(key, season, team, history, clubs, schedule, totals) {
  const fixtures = schedule.filter(f => f.homeTeamId === team.id || f.awayTeamId === team.id);
  const market = transfers.open(key, season, team, { ...history, talentSeed: seed }, clubs, fixtures);
  if (season > 1) {
    totals.minFreeAgents = Math.min(totals.minFreeAgents ?? Infinity, market.freeAgents);
    totals.minPositions = Math.min(totals.minPositions ?? Infinity, market.positions);
    assert.ok(market.freeAgents > 0, key + ' has no opening market in season ' + season);
  }
  ({ team, history } = market);
  for (let i = 0; i < fixtures.length; i++) history = market.afterGame(team, history);
  const yearly = market.close(team, history);
  for (const [metric, n] of Object.entries(yearly)) totals[metric] = (totals[metric] ?? 0) + n;
  return { team, history };
}
const score = (f, winner) => ({
  fixtureId:f.id, homeTeamId:f.homeTeamId, awayTeamId:f.awayTeamId, winnerTeamId:winner,
  homeScore:f.homeTeamId===winner?96:89, awayScore:f.awayTeamId===winner?96:89,
  matchupLabel:'Soak fixture', summary:'', topPerformers:[], ...(f.neutralVenue?{neutralVenue:true}:{}),
});
const chooseOther = (f,id) => f.homeTeamId===id?f.awayTeamId:f.homeTeamId;
function finishBracket(bracket, pick) {
  const results = [];
  for (let i=0;i<48;i++) {
    const phase = bracket(results);
    if (!phase.next.length) { assert.ok(phase.champion); return results; }
    for (const fixture of phase.next) results.push(score(fixture,pick(fixture)));
  }
  assert.fail('postseason did not finish');
}
function checkRosters(clubs, year) {
  const ids = clubs.flatMap(c => c.roster.map(p => p.id));
  assert.equal(new Set(ids).size,ids.length,`duplicate senior identity in Season ${year}`);
  assert.ok(clubs.every(c => c.roster.length>=8 && c.roster.length<=14),`illegal roster size in Season ${year}`);
}
function reload(year, state) {
  const {team,history,routine} = state;
  const save = makeLocalSeasonSave([],defaultTactics,[],team.id,'Balanced',null,team,[],[],seed,0,
    {currentSeason:year,careerPhase:'Regular Season',careerHistory:history},routine);
  const raw=encodeLocalSeasonSave(save), packed=packBrowserSave(raw);
  const copy=decodeLocalSeasonSave(packed);
  assert.ok(copy,`packed save in Season ${year}`);
  assert.equal(copy.currentSeason,year);
  assert.deepEqual(copy,decodeLocalSeasonSave(raw));
  assert.deepEqual(copy.careerHistory.nablRookieRights,history.nablRookieRights);
  assert.deepEqual(copy.careerHistory.iberianPyramid,history.iberianPyramid);
  return {history:copy.careerHistory,team:copy.selectedTeamState,routine:copy.managerRoutine,bytes:packed.length};
}
function collegeYear(year, history, seen) {
  const departures = (history.nablDraftArchive??[]).flatMap(d=>(d.entryDepartures??[]).map(playerId=>({playerId,season:d.season})));
  const schools=collegeTeams(year,seed,departures), schedule=collegeScheduleFor(schools,year);
  assert.ok(schools.every(s=>s.roster.every(p=>!seen.has(p.id))));
  const box = Array.from({length:10},(_,slot)=>[slot,20,slot<5?12:5,3,2,0]);
  const result = f => ({id:f.id,home:f.homeTeamId,away:f.awayTeamId,stage:f.stage,round:f.round,
    score:[75,70],halves:[[35,35],[40,35]],homeBox:box,awayBox:box});
  const games=schedule.map(result);
  for (let i=0;i<20;i++) {
    const view=collegeOverview(schools,schedule,games);
    if (view.champion) return {season:year,games,reports:[],watch:[]};
    assert.ok(view.next.length);
    games.push(...view.next.map(result));
  }
  assert.fail('college tournament did not finish');
}

test('North American franchise: forty actual season transitions, sixty picks per draft, portable saves', {timeout:transfers?360_000:150_000}, t => {
  const deals = transfers && {};
  const rules=competitions.NABL.id;
  let team=lockRosterContracts(nablTeams[0]), routine=defaultRoutine;
  let history=establishMarketBaseline({...createEmptyCareerHistory(),competitionRulesId:rules,clubBudgetVersion:1},team);
  const drafted=new Set(), entrants=new Set();
  let bytes=0, signed=0, retirements=0;
  for(let year=1;year<=years;year++) {
    if (transfers) ({team,history}=runWindow('NABL',year,team,history,nablTeams,createNablSchedule(year),deals));
    const clubs=applyRivalRosters(nablTeams.map(c=>c.id===team.id?team:c),history,year,team.id);
    checkRosters(clubs,year);
    const rng=createSeededRng(seed+year);
    let sampled=false;
    const regularResults=createNablSchedule(year).map(f => {
      if (!sampled && [f.homeTeamId,f.awayTeamId].includes(team.id)) {
        sampled=true;
        return {...simulateGame(clubs.find(c=>c.id===f.homeTeamId),clubs.find(c=>c.id===f.awayTeamId),
          {competitionRulesId:rules,rng,collectShotQuality:false}),fixtureId:f.id};
      }
      return score(f,rng()<.55?f.homeTeamId:f.awayTeamId);
    });
    const standings=calculateStandings(clubs,regularResults);
    assert.ok(standings.every(s=>s.played===82));
    const tables=nablTables(standings,regularResults);
    const playoffResults=finishBracket(g=>nablPostseason(tables,g,regularResults),f=>f.homeTeamId);
    const collegeSeason=collegeYear(year,history,entrants);
    const context={season:year,seed,standings,regularResults,playoffResults,collegeSeason,
      previousDrafts:history.nablDraftArchive,lotteryWeights:nablLotteryWeights(history,year)};
    const draft=startDraft(context);
    assert.ok(draft,`draft in Season ${year}`);
    for (const p of draft.prospects) {
      assert.ok(!entrants.has(p.player.id),`repeated eligibility: ${p.player.id}`);
      entrants.add(p.player.id);
    }
    const finished=advanceDraft(draft,'',clubs);
    assert.ok(draftComplete(finished));
    for (const pick of finished.selections) {
      assert.ok(!drafted.has(pick.playerId),`redraft of ${pick.playerId}`);
      drafted.add(pick.playerId);
    }
    for (const p of [...team.roster].sort((a,b)=>b.overall-a.overall)) {
      if (projectOffseasonRoster(team).team.roster.length>=10) break;
      if (getPlayerContract(p,team).yearsRemaining<=1) team=renewPlayerContract(team,p.id);
    }
    const next=startNextSeason({season:year,team,history:{...history,collegeBasketball:collegeSeason,nablDraft:finished},
      routine,standings,regularResults,playoffResults,remainingRegularGames:0,matchInProgress:false,talentSeed:seed,clubs:nablTeams});
    assert.ok(next,`NABL rollover in Season ${year}`);
    ({team,history,routine}=next);
    checkRosters(applyRivalRosters(nablTeams.map(c=>c.id===team.id?team:c),history,year+1,team.id),year+1);
    const activeIds = new Set(applyRivalRosters(nablTeams.map(c=>c.id===team.id?team:c),history,year+1,team.id)
      .flatMap(club=>club.roster.map(player=>player.id)));
    const latest = new Set(finished.selections.map(p=>p.playerId));
    signed += [...latest].filter(id=>activeIds.has(id)).length;
    retirements += next.retiredPlayerNames.length + history.rivalRollover.retired;
    assert.equal(history.nablDraftArchive.length,year);
    assert.equal(history.nablDraftArchive.at(-1).selections.length,60);
    if (year%10===0) ({team,history,routine,bytes}=reload(year+1,{team,history,routine}));
  }
  assert.equal(drafted.size,2400);
  assert.ok(signed>=1200,'at least half of new picks get opening-day roster spots in the fixed soak');
  assert.ok(retirements>0);
  transfers?.checkWorld(team,history,years+1,true);
  t.diagnostic(JSON.stringify({seed,deals,drafted:drafted.size,signed,retirements,bytes,unsignedRights:history.nablRookieRights.length,
    oldestUnsigned:Math.min(...history.nablRookieRights.map(r=>r.season))}));
});

test('Iberian career: forty actual season transitions across two divisions without lost teams or careers', {timeout:transfers?360_000:100_000}, t => {
  const deals = transfers && {};
  const originals=[...competitions.IBL.teams,...competitions.IB2.teams];
  let tier='IB2', team=lockRosterContracts(competitions[tier].teams[0]), routine=defaultRoutine;
  let history=establishMarketBaseline({...createEmptyCareerHistory(),competitionRulesId:competitions[tier].id,clubBudgetVersion:1},team);
  let up=0, down=0, bytes=0;
  for(let year=1;year<=years;year++) {
    const member=iberianMembership(history.iberianPyramid,year), rules=competitions[tier].id;
    if (transfers) ({team,history}=runWindow(tier,year,team,history,originals,fixturesForLeague(tier,year,undefined,member[tier]),deals));
    const clubs=applyRivalRosters(originals.map(c=>c.id===team.id?team:c),history,year,team.id);
    checkRosters(clubs,year);
    const byId=new Map(clubs.map(c=>[c.id,c]));
    const rng=createSeededRng(seed+year);
    let sampled=false;
    // Force a couple of table runs in each direction; remaining years use seeded scores.
    const forced=year<=4;
    const regularResults=fixturesForLeague(tier,year,undefined,member[tier]).map(f=>{
      if ([f.homeTeamId,f.awayTeamId].includes(team.id)) {
        if(forced) return score(f,tier==='IB2'?team.id:chooseOther(f,team.id));
        if(!sampled) {
          sampled=true;
          return {...simulateGame(byId.get(f.homeTeamId),byId.get(f.awayTeamId),
            {competitionRulesId:rules,rng,collectShotQuality:false}),fixtureId:f.id};
        }
      }
      return score(f,rng()<.54?f.homeTeamId:f.awayTeamId);
    });
    assert.equal(regularResults.length,306);
    const standings=calculateStandings(member[tier].map(id=>byId.get(id)),regularResults,{drawSeed:seed+':'+year});
    const playoffResults=finishBracket(g=>tier==='IB2'?iberianPromotion(standings,g):europePostseason(rules,standings,g),f=>f.homeTeamId);
    for(const p of [...team.roster].sort((a,b)=>b.overall-a.overall)) {
      if (projectOffseasonRoster(team).team.roster.length>=10) break;
      if (getPlayerContract(p,team).yearsRemaining<=1) team=renewPlayerContract(team,p.id);
    }
    history=prepareProspectMarket(history,team,year+1,seed);
    for(const {player} of availableMarket(history,team,clubs)) {
      if(!projectOffseasonRoster(team).shortage)break;
      const deal=signFromMarket(team,history,player.id,true);
      if(deal)({team,history}=deal);
    }
    const next=startNextSeason({season:year,team,history,routine,standings,regularResults,playoffResults,
      remainingRegularGames:0,matchInProgress:false,talentSeed:seed,clubs:originals});
    assert.ok(next,`Iberian rollover in Season ${year}`);
    const before=team.id;
    ({team,history,routine}=next);
    assert.equal(team.id,before);
    assert.equal(history.resultArchive.at(-1).competitionRulesId,rules);
    const moved=history.iberianLastMovement;
    assert.equal(moved.moves.length,4);
    assert.equal(new Set(moved.moves.map(r=>r.clubId)).size,4);
    if(next.leagueMovement) {
      tier=next.leagueMovement.to;
      if(tier==='IBL')up++;else down++;
    }
    if(forced) assert.ok(next.leagueMovement,`expected forced move in Season ${year}`);
    assert.equal(history.competitionRulesId,competitions[tier].id);
    const nextMembers=history.iberianPyramid;
    assert.deepEqual([nextMembers.IBL.length,nextMembers.IB2.length],[18,18]);
    assert.deepEqual([...nextMembers.IBL,...nextMembers.IB2].sort(), originals.map(c=>c.id).sort());
    assert.ok(nextMembers[tier].includes(team.id));
    if(year%10===0) ({team,history,routine,bytes}=reload(year+1,{team,history,routine}));
  }
  assert.ok(up>=2 && down>=2);
  transfers?.checkWorld(team,history,years+1,true);
  t.diagnostic(JSON.stringify({seed,deals,up,down,bytes}));
});
