import assert from 'node:assert/strict';
import { test,after } from 'node:test';
import { createServer } from 'vite';

const server=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>server.close());
const load=name=>server.ssrLoadModule('/src/game/'+name+'.ts');
const {availableTimeouts,openingTimeouts,requestTimeout,resolveTimeout,cancelTimeout,endTimeout,timeoutOpportunity,timeoutReason,validTimeouts}=await load('liveTimeouts');
const {startLiveCoaching,tickLiveCoaching,controlLiveTimeout,liveTime,validLiveCoaching,selectLiveFive,setLiveFive,eligibleLivePlayers,finishLiveCoaching}=await load('liveCoaching');
const {startMatch}=await load('simulateGame');
const {createSeededRng}=await load('rng');
const {BSBL_RULES,NABL_RULES,COLLEGE_RULES}=await load('competitionRules');
const {timeoutStrain}=await load('matchWorkload');
const {teams}=await server.ssrLoadModule('/src/data/teams.ts');
const clone=x=>JSON.parse(JSON.stringify(x));
const clock=(index,remaining,total)=>({index,remaining,total,finished:false});
const grant=(period,remaining,total)=>({period,remaining,total,reason:'opponent basket'});
const opponent={kind:'make',side:'away',playerId:'a',points:2};
const own={...opponent,side:'home'};
const action=(kind,extra={})=>({kind,side:'away',playerId:'a',...extra});
function tapeWith(actions){
  return {version:1,minutes:actions.map((a,i)=>({period:Math.floor(i/10),home:['h'],away:['a'],fromHome:0,fromAway:0,plays:[{index:i,action:a}]}))};
}

test('actual FIBA allowances, no carry across halves, late second-half expiry, separate overtime windows',()=>{
  const first=[grant(0,9,1),grant(1,8,12)];
  assert.equal(availableTimeouts(clock(0,9,1),[]),2);
  assert.equal(availableTimeouts(clock(1,7,13),first),0);
  assert.equal(availableTimeouts(clock(2,9,21),first),3);
  assert.equal(availableTimeouts(clock(3,2,38),first),2);
  const late=[...first,grant(3,2,38)];
  assert.equal(availableTimeouts(clock(3,1,39),late),1);
  assert.equal(availableTimeouts(clock(3,1,39),[...late,grant(3,1,39)]),0);
  const second=[...first,grant(2,8,22),grant(3,2,38),grant(3,1,39)];
  assert.equal(availableTimeouts(clock(4,4,41),second),1);
  const ot=[...second,grant(4,4,41)];
  assert.equal(availableTimeouts(clock(4,3,42),ot),0);
  assert.equal(availableTimeouts(clock(5,4,46),ot),1);
  assert.equal(availableTimeouts({...clock(5,0,50),finished:true},ot),0);
});

test('only proof of a legal final dead ball permits a charge; no mid-minute or own basket grant',()=>{
  assert.equal(timeoutReason(opponent,'home'),'opponent basket');
  assert.equal(timeoutReason(own,'home'),undefined);
  assert.equal(timeoutReason(opponent,'away'),undefined);
  assert.equal(timeoutReason(own,'away'),'opponent basket');
  assert.equal(timeoutReason(action('freeThrows',{points:1,attempts:2}),'home'),undefined);
  assert.equal(timeoutReason(action('freeThrows',{points:1,attempts:2,stoppage:'last-free-throw-made'}),'home'),'last free throw made');
  assert.equal(timeoutReason(action('freeThrows',{points:2,attempts:2}),'home'),'last free throw made');
  assert.equal(timeoutReason(action('freeThrows',{points:0,attempts:2,stoppage:'last-free-throw-made'}),'home'),undefined);
  assert.equal(timeoutReason(action('turnover'),'home'),undefined,'loose-ball turnover is not known to be dead');
  assert.equal(timeoutReason(action('turnover',{stoppage:'whistle'}),'home'),'official whistle');
  const tape=tapeWith([own,action('steal'),opponent]);
  const first=clock(0,9,1),second=clock(0,8,2),third=clock(0,7,3);
  const started=requestTimeout(openingTimeouts(),first,'home',true,tape);
  assert.ok(started.queued&&!started.active);assert.equal(started.grants.length,0);
  assert.equal(resolveTimeout(started,second,'home',tape),started);
  const granted=resolveTimeout(started,third,'home',tape);
  assert.ok(granted.active);assert.equal(granted.grants.length,1);
  assert.equal(validTimeouts(clone(granted),third,'home',tape),true);
  assert.equal(requestTimeout(granted,third,'home',true,tape),granted);
  const ended=endTimeout(granted);
  assert.ok(!ended.active);assert.equal(ended.grants.length,1);
  const repeated=requestTimeout(ended,third,'home',true,tape);
  assert.ok(repeated.queued&&!repeated.active);assert.equal(repeated.grants.length,1);
  assert.deepEqual(cancelTimeout(repeated),ended);
  const noCharge=resolveTimeout(repeated,clock(0,0,10),'home',tape);
  assert.equal(noCharge.grants.length,1);assert.ok(!noCharge.queued);
  const damaged=clone(granted);delete damaged.grants[0].reason;
  assert.equal(validTimeouts(damaged,third,'home',tape),false);
  assert.equal(validTimeouts(granted,clock(0,6,4),'home',tape),false);
});

test('new BSBL Coach Live only; paused legacy games, quick sim and other rules unchanged',()=>{
  for(const rules of [BSBL_RULES.id,NABL_RULES.id,COLLEGE_RULES.id]){
    const match=startMatch(teams[0],teams[1],{tipOffOnly:true,competitionRulesId:rules});
    assert.equal(startLiveCoaching(match,'home').timeouts,undefined);
    const live=startLiveCoaching(match,'home',true);
    assert.equal(Boolean(live.timeouts),rules===BSBL_RULES.id);
    assert.equal(controlLiveTimeout(match,live,'request',true),live);
  }
});

function recordedOpportunity(){
  for(let seed=1;seed<=20;seed++){
    const match=startMatch(teams[0],teams[1],{tipOffOnly:true,competitionRulesId:BSBL_RULES.id,onCourtFatigue:true});
    const rng=createSeededRng(seed);
    let live=startLiveCoaching(match,'home',true);
    for(let i=0;i<8;i++){
      live=tickLiveCoaching(match,live,rng);
      if(timeoutOpportunity(live.court,liveTime(live),'home'))return {match,live,rng};
    }
  }
  throw Error('Could not find actual recorded opportunity');
}

test('real engine stoppage charges once, freezes the match and gives both sides recovery; save/reload then tactics/eligible subs',()=>{
  const {match,live,rng}=recordedOpportunity(), before=clone(live);
  const queued=controlLiveTimeout(match,live,'request',false);
  assert.ok(queued.timeouts.queued&&!queued.timeouts.active);
  assert.equal(controlLiveTimeout(match,queued,'boundary',false),queued);
  const noRoll=()=>{throw Error('Clock must not roll a possession during timeout')};
  let granted=tickLiveCoaching(match,queued,noRoll);
  assert.ok(granted.timeouts.active);assert.equal(granted.timeouts.grants.length,1);
  assert.deepEqual(granted.periods,before.periods);
  assert.deepEqual(granted.feed,before.feed);
  assert.deepEqual(granted.court,before.court);
  assert.deepEqual(liveTime(granted),liveTime(live));
  for(const side of ['home','away'])for(const [id,n] of Object.entries(before.strain[side]))assert.equal(granted.strain[side][id],timeoutStrain(n));
  assert.equal(tickLiveCoaching(match,granted,noRoll),granted);
  assert.equal(controlLiveTimeout(match,granted,'request',true),granted);
  granted=clone(granted);
  assert.equal(validLiveCoaching(granted,match,match.home.team.id),true);
  const invalid=clone(granted);invalid.timeouts.grants.push(invalid.timeouts.grants[0]);
  assert.equal(validLiveCoaching(invalid,match,match.home.team.id),false);
  const five=selectLiveFive(match,granted,'home');
  const replacement=eligibleLivePlayers(match,granted).find(p=>!five.includes(p.id));
  assert.ok(replacement);
  const sub=setLiveFive(match,granted,[replacement.id,...five.slice(1)]);
  assert.notEqual(sub,granted);
  assert.equal(setLiveFive(match,sub,['NOT-ON-ROSTER',...five.slice(1)]),sub);
  const pace=sub.tactics.pace==='Fast'?'Slow':'Fast';
  const changed={...sub,tactics:{...sub.tactics,pace}};
  const ended=controlLiveTimeout(match,changed,'end',true);
  assert.ok(!ended.timeouts.active);
  assert.deepEqual(ended.strain,granted.strain);
  let next=tickLiveCoaching(match,ended,rng);
  assert.equal(liveTime(next).total,liveTime(live).total+1);
  assert.ok(next.lastMinute.events.some(e=>e.line.includes('Charged timeout completed')));
  assert.ok(next.lastMinute.events.some(e=>e.line.includes('Pace switched to '+pace)));
  assert.equal(next.appliedPlan.tactics.pace,pace);
  assert.ok(next.appliedPlan.five.includes(replacement.id));
  while(!liveTime(next).finished)next=tickLiveCoaching(match,next,rng);
  assert.deepEqual(finishLiveCoaching(match,next).timeoutGrants,ended.timeouts.grants);
});

test('no timeout calls: new ledger does not alter RNG or result',()=>{
  const rules=BSBL_RULES.id;
  const make=()=>startMatch(teams[0],teams[1],{tipOffOnly:true,competitionRulesId:rules,onCourtFatigue:true});
  const a=make(),b=clone(a),rngA=createSeededRng(88),rngB=createSeededRng(88);
  let liveA=startLiveCoaching(a,'home'),liveB=startLiveCoaching(b,'home',true);
  for(let i=0;i<8;i++){liveA=tickLiveCoaching(a,liveA,rngA);liveB=tickLiveCoaching(b,liveB,rngB)}
  const {timeouts,...rest}=liveB;
  assert.deepEqual(rest,liveA);
  assert.equal(timeouts.grants.length,0);
  assert.equal(rngA(),rngB());
});
