import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const server = await createServer({ configFile: false, appType:'custom',
  optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false} });
after(()=>server.close());
const mod = name => server.ssrLoadModule('/src/'+name+'.ts');
const { competitions, leagueKeys, allStockClubs, fixturesForLeague, leagueForRules } = await mod('data/competitions');
const { nationalKeys } = await mod('data/nationalFormats');
const { collegeTeams } = await mod('data/collegeTeams');
const { collegeScheduleFor, collegeOverview } = await mod('game/collegeCompetition');
const { startDraft, advanceDraft, draftComplete } = await mod('game/nablDraft');
const { getChampion } = await mod('game/playoffs');
const { nablTables,nablPostseason } = await mod('game/nablPostseason');
const { europePostseason } = await mod('game/europePostseason');
const { iberianPromotion } = await mod('game/iberianPromotion');
const { nationalPostseason } = await mod('game/nationalPostseason');
const { nextPlayoffStage } = await mod('game/seasonProgress');
const { lockRosterContracts, MIN_ROSTER_SIZE, renewPlayerContract,getPlayerContract } = await mod('game/contracts');
const { createEmptyCareerHistory } = await mod('types/careerSave');
const { calculateStandings } = await mod('game/calculateStandings');
const { startNextSeason } = await mod('game/seasonTransition');
const { activeClubBudget, openingClubBudget } = await mod('game/clubBudgets');
const { projectOffseasonRoster } = await mod('game/contractOffseason');
const { establishMarketBaseline } = await mod('game/freeAgentMarket');
const { applyRivalRosters } = await mod('game/rivalMarket');
const { createDefaultRotation } = await mod('game/rotation');
const { createSeededRng } = await mod('game/rng');
const { simulateGame } = await mod('game/simulateGame');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await mod('game/localSave');
const { packBrowserSave } = await mod('game/savePacking');
const { defaultRoutine } = await mod('game/managerRoutine');
const { defaultTactics } = await mod('game/tactics');

const seed=120611;
const seen = new Set();
function archiveSave(team, history, routine, season, results, playoffs=[]) {
  const save = makeLocalSeasonSave(results, defaultTactics, playoffs, team.id, 'Balanced',
    createDefaultRotation(team), team, [], [], seed, 0, { currentSeason:season, careerPhase:'Regular Season',careerHistory:history },routine);
  const restored=decodeLocalSeasonSave(packBrowserSave(encodeLocalSeasonSave(save)));
  assert.equal(restored?.selectedTeamId,team.id,'save identity');
  assert.equal(restored.currentSeason,season);
  assert.equal(restored.careerHistory.competitionRulesId,history.competitionRulesId);
  assert.deepEqual(restored.selectedTeamState.roster.map(p=>p.id),team.roster.map(p=>p.id),'save roster identity');
  assert.equal(restored.results.length,results.length,'save fixture count');
  assert.equal(restored.playoffResults.length,playoffs.length);
  assert.deepEqual(activeClubBudget(restored.selectedTeamState,restored.careerHistory),activeClubBudget(team,history),'save budget');
  return restored;
}
function play(f, clubs, rules, rng, detailed=false) {
  const home=clubs.get(f.homeTeamId),away=clubs.get(f.awayTeamId);
  assert.ok(home&&away&&home!==away,'fixture resolves to two clubs');
  const game=simulateGame(home,away,{competitionRulesId:rules,rng,neutralVenue:f.neutralVenue,
    collectShotQuality:false,collectSpots:false,collectPlaybook:false,collectImpact:false});
  assert.equal(game.competitionRulesId,rules);
  assert.notEqual(game.homeScore,game.awayScore);
  assert.equal(game.winnerTeamId,game.homeScore>game.awayScore?home.id:away.id);
  for(const [side,team] of [['home',home],['away',away]]) {
    const rows=game[side+'BoxScore'];
    const ids=new Set(team.roster.map(p=>p.id));
    assert.ok(rows.every(p=>ids.has(p.playerId)),'box score roster ownership');
    assert.equal(rows.reduce((n,p)=>n+p.points,0),game[side+'Score'],'score reconciles');
  }
  return detailed ? {...game,fixtureId:f.id} : {
    fixtureId:f.id,homeTeamId:home.id,awayTeamId:away.id,homeScore:game.homeScore,awayScore:game.awayScore,
    winnerTeamId:game.winnerTeamId,competitionRulesId:game.competitionRulesId,topPerformers:[]
  };
}
function completeBracket(key,rules,standings,regular,clubs,rng) {
  const games=[];
  const tables=key==='NABL'?nablTables(standings,regular):null;
  const bracket=()=>key==='NABL'?nablPostseason(tables,games,regular):key==='IB2'?iberianPromotion(standings,games):
    ['IBL','ECL'].includes(key)?europePostseason(rules,standings,games):nationalKeys.includes(key)?nationalPostseason(key,standings,games):
      {next:nextPlayoffStage(standings,games),champion:getChampion(standings,games)};
  for(let pass=0;pass<50;pass++) {
    const stage=bracket();
    if(!stage.next.length) { assert.ok(stage.champion,key+' champion');return {games,champion:stage.champion.standing.teamId};}
    for(const f of stage.next) games.push(play(f,clubs,rules,rng));
  }
  assert.fail(key+' postseason never finished');
}
function collegeForDraft() {
  const schools=collegeTeams(1,seed), schedule=collegeScheduleFor(schools,1);
  const box=Array.from({length:10},(_,i)=>[i,20,i<5?12:5,3,2,0]);
  const score=f=>({id:f.id,home:f.homeTeamId,away:f.awayTeamId,stage:f.stage,round:f.round,
    score:[75,70],halves:[[35,35],[40,35]],homeBox:box,awayBox:box});
  const games=schedule.map(score);
  for(let round=0;round<20;round++) {
    const state=collegeOverview(schools,schedule,games);
    if(state.champion) return {season:1,games,reports:[],watch:[]};
    assert.ok(state.next.length);
    games.push(...state.next.map(score));
  }
  assert.fail('college tournament never finished');
}

for (const [index,key] of leagueKeys.entries()) test(key+' every club: real games, career save, offseason, next opener',{timeout:180000},async t=>{
  const {id:rules,teams:stock}=competitions[key];
  const clubs=stock.map(lockRosterContracts), byId=new Map(clubs.map(c=>[c.id,c]));
  const rng=createSeededRng(seed+index), schedule=fixturesForLeague(key,1);
  assert.equal(new Set(schedule.map(f=>f.id)).size,schedule.length);
  const regular=schedule.map(f=>play(f,byId,rules,rng));
  const table=calculateStandings(clubs,regular,{drawSeed:'all-club-careers'});
  const {games:playoffs,champion}=completeBracket(key,rules,table,regular,byId,rng);
  const iberian=key==='IBL'||key==='IB2';
  const world=iberian?[...competitions.IBL.teams,...competitions.IB2.teams]:clubs;
  const failures=[];
  const college=key==='NABL'?collegeForDraft():null;
  const draftBase=college?startDraft({season:1,seed,standings:table,regularResults:regular,playoffResults:playoffs,collegeSeason:college}):null;
  const draft=draftBase?advanceDraft(draftBase,'',clubs):null;
  if(college) assert.ok(draft&&draftComplete(draft)&&draft.selections.length===60);
  let moves=0,offseasonRenewals=0;
  for(const team of clubs) {
    let step='opening roster';
    try {
      assert.ok(!seen.has(team.id));seen.add(team.id);
      assert.ok(team.roster.length>=MIN_ROSTER_SIZE);
      assert.equal(new Set(team.roster.map(p=>p.id)).size,team.roster.length);
      const opening=openingClubBudget(team,rules);
      assert.ok(Object.values(opening).some(x=>typeof x==='number'&&Number.isFinite(x)&&x>0));
      const history=establishMarketBaseline({...createEmptyCareerHistory(),clubBudgetVersion:1,competitionRulesId:rules,talentSeed:seed},team);
      const fixtures=schedule.filter(f=>[f.homeTeamId,f.awayTeamId].includes(team.id));
      assert.ok(fixtures.length>0);
      const row=table.find(r=>r.teamId===team.id);
      assert.equal(row.played,fixtures.length);
      step='first game and save/reload';
      const first=play(fixtures[0],byId,rules,createSeededRng(seed),true);
      const saved=archiveSave(team,history,defaultRoutine,1,[first]);
      assert.equal(saved.results[0].winnerTeamId,first.winnerTeamId);
      assert.equal(saved.results[0].homeScore,first.homeScore);
      assert.equal(saved.results[0].awayScore,first.awayScore);
      step='offseason roster planning and rollover';
      let returning=saved.selectedTeamState;
      for(const p of returning.roster) {
        if(projectOffseasonRoster(returning).team.roster.length>=MIN_ROSTER_SIZE) break;
        if(getPlayerContract(p,returning).yearsRemaining===1) {
          const updated=renewPlayerContract(returning,p.id);
          if(updated!==returning) offseasonRenewals++;
          returning=updated;
        }
      }
      const next=startNextSeason({season:1,history:{...saved.careerHistory,...(draft?{nablDraft:draft,collegeBasketball:college}:{})},team:returning,routine:saved.managerRoutine,
        standings:table,regularResults:regular,playoffResults:playoffs,remainingRegularGames:0,matchInProgress:false,talentSeed:seed,clubs:world});
      assert.ok(next,'next season is available');
      assert.equal(next.season,2);assert.equal(next.team.id,team.id);
      assert.equal(next.history.champions[0].championTeamId,champion);
      assert.equal(next.history.resultArchive[0].regularSeasonResults.length,regular.length);
      const nextKey=leagueForRules(next.history.competitionRulesId);
      if(nextKey!==key) {assert.ok(iberian&&next.leagueMovement);moves++;}
      const membership=iberian?next.history.iberianPyramid?.[nextKey]:undefined;
      const previous=next.history.standingsArchive?.[0]?.standings?.map(r=>r.teamId)??table.map(r=>r.teamId);
      const nextFixture=fixturesForLeague(nextKey,2,previous,membership).find(f=>[f.homeTeamId,f.awayTeamId].includes(team.id));
      assert.ok(nextFixture,'managed club has a next-season fixture');
      step='Season 2 reload and opener';
      const restored=archiveSave(next.team,next.history,next.routine,2,[]);
      const active=applyRivalRosters(world.map(c=>c.id===team.id?restored.selectedTeamState:c),restored.careerHistory,2,team.id);
      const opener=play(nextFixture,new Map(active.map(c=>[c.id,c])),restored.careerHistory.competitionRulesId,createSeededRng(seed+2),true);
      const after=archiveSave(restored.selectedTeamState,restored.careerHistory,restored.managerRoutine,2,[opener]);
      assert.equal(after.results[0].winnerTeamId,opener.winnerTeamId);
      assert.equal(after.results[0].homeScore,opener.homeScore);
      assert.equal(after.results[0].awayScore,opener.awayScore);
      if(draft) assert.equal(after.careerHistory.nablDraftArchive[0].selections.length,60);
      t.diagnostic('PASS '+key+' '+team.id+' regular='+fixtures.length+' next='+nextKey);
    } catch(error) {
      failures.push(team.id+' ['+step+'] '+error.message);
    }
  }
  t.diagnostic(JSON.stringify({league:key,clubs:clubs.length,regular:regular.length,playoff:playoffs.length,passed:clubs.length-failures.length,moves,offseasonRenewals}));
  assert.deepEqual(failures,[]);
});

test('matrix does not silently skip a selectable stock club',()=>{
  assert.deepEqual([...seen].sort(),allStockClubs.map(c=>c.id).sort());
});
