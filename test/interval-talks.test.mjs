import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const game = name => server.ssrLoadModule('/src/game/' + name + '.ts');
const { startLiveCoaching, tickLiveCoaching, liveTime, setIntervalTalk, validLiveCoaching, finishLiveCoaching } = await game('liveCoaching');
const { intervalReaction, intervalEvidence, intervalSharpness, intervalSettlement, talkOptions } = await game('intervalTalks');
const { playerPersonality, settleRoom, playerTrust } = await game('dressingRoom');
const { startMatch } = await game('simulateGame');
const { createSeededRng } = await game('rng');
const { BSBL_RULES, NABL_RULES, COLLEGE_RULES, quarterLength, regulationPeriods } = await game('competitionRules');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const snapshot = rules => startMatch(teams[0], teams[1], { competitionRulesId: rules, tipOffOnly: true });
const clone = value => JSON.parse(JSON.stringify(value));

test('optional talks only at real regulation/college/overtime breaks, one decision per break, skip is neutral', () => {
  for (const rules of [BSBL_RULES.id, NABL_RULES.id, COLLEGE_RULES.id]) {
    let match = snapshot(rules), live = startLiveCoaching(match,'away'), rng = createSeededRng(19);
    assert.equal(setIntervalTalk(match, live, 0, 'praise'), live);
    for (let p=0;p<regulationPeriods(rules);p++) {
      for (let i=0;i<quarterLength(rules);i++) live=tickLiveCoaching(match,live,rng);
      if (p===regulationPeriods(rules)-1) break;
      const previous=clone(live);
      const chosen=setIntervalTalk(match,live,p,'skip');
      assert.notEqual(chosen,live);
      assert.deepEqual(chosen.periods, previous.periods);
      assert.deepEqual(chosen.feed, previous.feed);
      assert.deepEqual(chosen.intervalTalks.at(-1).reactions,[]);
      assert.equal(setIntervalTalk(match,chosen,p,'stern'),chosen);
      assert.equal(validLiveCoaching(clone(chosen),match,match.away.team.id),true);
      live=chosen;
    }
    if (liveTime(live).finished) assert.equal(setIntervalTalk(match,live,liveTime(live).index,'reassure'),live);
    // Tie the final in a structurally valid synthetic fixture by starting with zero score.
    const periodLength=quarterLength(rules);
    const tie={...startLiveCoaching(match,'away'),periods:Array.from({length:regulationPeriods(rules)},()=>({minutes:periodLength,homeScore:0,awayScore:0,homeBoxScore:[],awayBoxScore:[]}))};
    assert.equal(liveTime(tie).finished,false);
    const chosen=setIntervalTalk(match,tie,regulationPeriods(rules)-1,'focus');
    assert.notEqual(chosen,tie);
    assert.equal(validLiveCoaching(clone(chosen),match,match.away.team.id),true);
    assert.equal(setIntervalTalk(match,chosen,regulationPeriods(rules)-2,'focus'),chosen);
  }
});

test('each stable personality can react differently; context and relationship matter', () => {
  const byName=new Map();
  for(const p of teams.flatMap(team=>team.roster)) byName.set(playerPersonality(p).name,p);
  assert.equal(byName.size,6);
  for(const p of byName.values()) for(const tone of Object.keys(talkOptions)) {
    const r=intervalReaction(p,tone,-10,-20,{minutes:5,shooting:{turnovers:2}});
    assert.ok(r.morale>=-3 && r.morale<=2);
    assert.ok(Math.abs(r.sharpness)<=.024);
    assert.equal(r.trust,Math.sign(r.morale));
  }
  const competitive=byName.get('Competitor'), planner=byName.get('Planner');
  const row={minutes:5};
  assert.ok(intervalReaction(competitive,'challenge',-4,0,row).morale>0);
  assert.ok(intervalReaction(planner,'challenge',-4,0,row).morale<0);
  assert.ok(intervalReaction(competitive,'stern',-10,-20,row).morale < intervalReaction(competitive,'stern',-10,10,row).morale);
  assert.ok(intervalReaction(competitive,'praise',-10,5,row).morale < intervalReaction(competitive,'praise',10,5,row).morale);
  assert.equal(intervalEvidence(20,10,[],[]).recommended,'praise');
  assert.equal(intervalEvidence(10,20,[],[]).recommended,'reassure');
});

test('same seed: skipping equals no talk; positive focus changes actual shot quality with earlier play preserved', () => {
  let influenced=0;
  for(let seed=1;seed<=12;seed++) {
    const match=snapshot(BSBL_RULES.id), rng=createSeededRng(seed);
    let live=startLiveCoaching(match,'home');
    for(let i=0;i<10;i++) live=tickLiveCoaching(match,live,rng);
    const skipped=setIntervalTalk(match,live,0,'skip');
    const chosen=setIntervalTalk(match,live,0,'focus');
    assert.deepEqual(chosen.periods,live.periods);
    const saved=clone(chosen);
    assert.equal(validLiveCoaching(saved,match,match.home.team.id),true);
    const noTalk=tickLiveCoaching(clone(match),clone(live),createSeededRng(seed*123),true);
    const skippedNext=tickLiveCoaching(clone(match),clone(skipped),createSeededRng(seed*123),true);
    const focusNext=tickLiveCoaching(clone(match),saved,createSeededRng(seed*123),true);
    assert.deepEqual(skippedNext.periods,noTalk.periods);
    assert.deepEqual(focusNext.periods[0],live.periods[0]);
    const expected=state=>state.periods[1].homeBoxScore
      .flatMap(row=>Object.values(row.shooting?.quality??{})).reduce((sum,row)=>sum+row.expectedMakes,0);
    if(expected(focusNext)>expected(noTalk)) influenced++;
    const boost=intervalSharpness(chosen.intervalTalks,1,0,10);
    assert.ok(Object.values(boost).some(n=>n>0));
    assert.ok(Object.values(intervalSharpness(chosen.intervalTalks,1,8,10)).every(n=>n===0));
    assert.equal(intervalSharpness(chosen.intervalTalks,2,0,10),undefined);
  }
  assert.ok(influenced>=5,`Actual shot quality improved in ${influenced} of 12 equal-seed minutes`);
});

test('malformed or duplicated saved talk cannot be restored; exact saved decisions survive and last effects settle once', () => {
  const match=snapshot(BSBL_RULES.id), rng=createSeededRng(112);
  let live=startLiveCoaching(match,'home');
  for(let i=0;i<10;i++)live=tickLiveCoaching(match,live,rng);
  live=setIntervalTalk(match,live,0,'focus');
  const saved=clone(live), team=match.home.team;
  const corrupt=clone(saved);corrupt.intervalTalks[0].reactions[0].sharpness=20;
  assert.equal(validLiveCoaching(corrupt,match,team.id),false);
  const duplicate=clone(saved);duplicate.intervalTalks.push(duplicate.intervalTalks[0]);
  assert.equal(validLiveCoaching(duplicate,match,team.id),false);
  const future=clone(saved);future.intervalTalks[0].afterPeriod=1;
  assert.equal(validLiveCoaching(future,match,team.id),false);
  assert.equal(setIntervalTalk(match,saved,0,'stern'),saved);
  while(!liveTime(live).finished)live=tickLiveCoaching(match,live,rng);
  assert.deepEqual(finishLiveCoaching(match,live).intervalTalks,saved.intervalTalks);
  const effects=intervalSettlement([saved.intervalTalks[0],saved.intervalTalks[0],saved.intervalTalks[0]]);
  const minutes=new Map(team.roster.map(p=>[p.id,20]));
  const one=settleRoom(team,team,undefined,1,1,'test-fixture',minutes,true,effects);
  const neutral=settleRoom(team,team,undefined,1,1,'test-fixture',minutes,true);
  const p=team.roster.find(p=>effects[p.id]?.morale>0);
  assert.ok(p);
  assert.ok(one.team.roster.find(row=>row.id===p.id).morale>neutral.team.roster.find(row=>row.id===p.id).morale);
  assert.ok(playerTrust({gmCommunications:one.communications},p.id)<=2);
  const two=settleRoom(team,one.team,clone(one.communications),1,1,'test-fixture',minutes,true,effects);
  assert.deepEqual(two,one);
});

test('all opening clubs can deliver one bounded talk without touching the team sheet',async()=>{
  const {competitions}=await server.ssrLoadModule('/src/data/competitions.ts');
  const clubs=Object.values(competitions).flatMap(c=>c.teams);
  assert.ok(clubs.length>=290);
  for(const club of clubs){
    const match=snapshot(BSBL_RULES.id);
    // Use each actual opening roster in the same synthetic completed period.
    match.home.team=club;
    const before=clone(club);
    const live={...startLiveCoaching(match,'home'),periods:[{minutes:10,homeScore:0,awayScore:0,homeBoxScore:[],awayBoxScore:[]}]};
    const chosen=setIntervalTalk(match,live,0,'challenge');
    assert.ok(chosen.intervalTalks?.length===1,club.id);
    assert.equal(validLiveCoaching(clone(chosen),match,club.id),true,club.id);
    assert.deepEqual(match.home.team,before);
    assert.ok(chosen.intervalTalks[0].reactions.every(r=>Math.abs(r.sharpness)<=.024));
  }
});
