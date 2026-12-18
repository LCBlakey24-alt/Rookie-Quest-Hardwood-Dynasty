import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=name=>vite.ssrLoadModule('/src/'+name+'.ts');
const {competitions,leagueKeys,fixturesForLeague,allStockClubs}=await load('data/competitions');
const {startMatch,simulateGame}=await load('game/simulateGame');
const {createSeededRng}=await load('game/rng');
const {courtFrames}=await load('game/courtTape');
const {archiveRecordings,readRecording}=await load('game/replayArchive');
const {startLiveCoaching,tickLiveCoaching,finishLiveCoaching,liveTime,
  selectLiveFive,setLiveFive,validLiveCoaching}=await load('game/liveCoaching');
const {lockRosterContracts}=await load('game/contracts');

const seen=new Set();
for(const key of leagueKeys) test(key+' every club: quick and live opener parity and live reload',t=>{
  const {id,teams}=competitions[key];
  const clubs=new Map(teams.map(team=>[team.id,lockRosterContracts(team)]));
  const schedule=fixturesForLeague(key,1);
  const failures=[];
  let plays=0, overtime=0;
  for(const [i,club] of teams.entries()) {
    seen.add(club.id);
    try {
      const ownSide=i%2===0?'home':'away';
      const f=schedule.find(f=>f[ownSide+'TeamId']===club.id);
      assert.ok(f,'eligible fixture');
      const home=clubs.get(f.homeTeamId),away=clubs.get(f.awayTeamId);
      const options={competitionRulesId:id,collectShotQuality:false,collectSpots:false,collectPlaybook:false,collectImpact:false};
      const seed=1211+i;
      const quick=simulateGame(home,away,{...options,rng:createSeededRng(seed)});
      const match=startMatch(home,away,{...options,tipOffOnly:true});
      const rng=createSeededRng(seed);
      let live=startLiveCoaching(match,ownSide);
      const starters=selectLiveFive(match,live,ownSide);
      assert.equal(starters.length,5);
      assert.ok(starters.every(playerId=>clubs.get(club.id).roster.some(p=>p.id===playerId)));
      const manual=setLiveFive(match,live,starters);
      assert.equal(manual.manualFive.length,5);
      let finished=false;
      for(let tick=0;tick<200;tick++){
        live=tickLiveCoaching(match,live,rng);
        if(tick===0){
          live=JSON.parse(JSON.stringify(live));
          assert.ok(validLiveCoaching(live,match,club.id),'paused live state validates after serialization');
        }
        if(liveTime(live).finished){finished=true;break;}
      }
      assert.ok(finished,'simulated clock finished');
      const result=finishLiveCoaching(match,live);
      const [entry]=archiveRecordings(1,[{...result,fixtureId:f.id}],[]);
      assert.ok(entry,'finished live game is retained at rollover');
      const replay=readRecording(JSON.parse(JSON.stringify(entry.game)))?.liveReplay;
      assert.deepEqual(replay,JSON.parse(JSON.stringify(result.liveReplay)),'archived events match the original live feed');
      const frames=courtFrames(replay.court,replay.lines);
      const last=frames.at(-1);
      assert.ok(last,'restored replay has court coverage');
      assert.equal(last.homeScore,result.homeScore,'recorded home score');
      assert.equal(last.awayScore,result.awayScore,'recorded away score');
      assert.equal(last.period,replay.periods-1,'coverage reaches the final period');
      plays+=frames.length;
      if(result.overtimePeriods?.length) overtime++;
      for(const stat of ['homeScore','awayScore','winnerTeamId','homeBoxScore','awayBoxScore',
        'quarterScores','teamFouls','overtimePeriods']) assert.deepEqual(result?.[stat],quick[stat],stat);
    }catch(error){failures.push(club.id+': '+error.message.slice(0,500));}
  }
  t.diagnostic(JSON.stringify({league:key,passed:teams.length-failures.length,clubs:teams.length,plays,overtime}));
  assert.deepEqual(failures,[]);
});
test('every selectable club has a live opener test',()=>assert.deepEqual([...seen].sort(),allStockClubs.map(t=>t.id).sort()));
