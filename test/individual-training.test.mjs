import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { competitions } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { runTrainingDays, runDatedPrepStep, prepareDatedMatch } = await load('teamTrainingTimeline');
const { setTrainingDay, setIndividualDay, individualTrainingForDay, applyTrainingMonth } = await load('teamTrainingPlan');
const { playerSkills } = await load('playerSkills');
const { detailedSkills } = await load('courtSkills');
const { physicalProfile } = await load('physicalProfile');
const { rimFinishingRatings, chooseRimFinish } = await load('rimFinishing');
const { defaultRoutine } = await load('managerRoutine');
const { gameDateMonth } = await load('monthCalendar');
const baseTeam = competitions.BSBL.teams[0];
const [one,two] = baseTeam.roster;
const first = 19003;
const roster = (change={}) => ({...baseTeam, roster:baseTeam.roster.map(p=>p.id===one.id
  ? {...p, fatigue:15, injury:null, potential:p.overall+12, ...change}
  : {...p, fatigue:15, injury:null})});
const assignment = (id,period='morning',kind='skill') => ({target:{kind,id}, period, intensity:'Light'});
const get = result => result.team.roster.find(p=>p.id===one.id);
const finish = p => {
  const base=playerSkills(p), detail=detailedSkills(p,base);
  return rimFinishingRatings(p,base.finish,detail,physicalProfile(p,detail));
};

test('a player drill replaces only their conflicting team block and builds only the targeted technique', () => {
  const team = roster({teamTraining:{progress:{drivingLayup:.99},gains:{}}});
  const plan = setIndividualDay(setTrainingDay(undefined,first,{morning:{session:'spotShooting',intensity:'Normal'}}),
    first,{[one.id]:assignment('drivingLayup')});
  const result=runTrainingDays({team,plan,days:[first]});
  const after=get(result), before=team.roster[0];
  assert.deepEqual(result.log.map(row=>row.playerId??'Team'),['Team',one.id]);
  assert.deepEqual(result.log[0].excludedPlayerIds,[one.id]);
  assert.equal(after.teamTraining.progress.corner,undefined);
  assert.ok(result.team.roster.find(p=>p.id===two.id).teamTraining.progress.corner>0);
  assert.equal(playerSkills(after).finish,playerSkills(before).finish);
  assert.equal(finish(after).drivingLayup,finish(before).drivingLayup+1);
  assert.equal(finish(after).standingLayup,finish(before).standingLayup);
  const shot = p => {
    const detail = detailedSkills(p,playerSkills(p));
    return chooseRimFinish(finish(p),physicalProfile(p,detail),true,70,.30,.999);
  };
  assert.equal(shot(after).style,'drivingLayup');
  assert.equal(shot(after).rating,shot(before).rating+1);
});

test('a corner-three focus leaves the above-the-break rating unchanged; the broad programme trains both', () => {
  const team=roster({teamTraining:{progress:{corner:.99,above:.99},gains:{}}});
  const run = target => runTrainingDays({team,days:[first],plan:setIndividualDay(undefined,first,{[one.id]:target})});
  const exact=playerSkills(get(run(assignment('corner'))));
  const broad=playerSkills(get(run(assignment('threes','morning','programme'))));
  const baseline=playerSkills(team.roster[0]);
  assert.equal(exact.corner,baseline.corner+1);
  assert.equal(exact.above,baseline.above);
  assert.equal(broad.corner,baseline.corner+1);
  assert.equal(broad.above,baseline.above+1);
});

test('same-day team and solo loads apply once, surviving reload or batch prep', () => {
  const team = roster();
  const plan = setIndividualDay(setTrainingDay(undefined,first,{morning:{session:'finishing',intensity:'Hard'}}),
    first,{[one.id]:assignment('drivingDunk','afternoon')});
  const dates=Array.from({length:6},(_,i)=>first+i);
  const input = {team,plan,dates,routine:defaultRoutine,manualFocus:'Balanced'};
  const step=runDatedPrepStep(input);
  assert.equal(step.log.length,2);
  assert.ok(get(step).teamTraining.progress.drivingDunk > 0);
  assert.ok(get(step).fatigue > step.team.roster.find(p=>p.id===two.id).fatigue);
  const loaded=JSON.parse(JSON.stringify({...input,...step}));
  assert.deepEqual(prepareDatedMatch(loaded),prepareDatedMatch(input));
});

test('rest, recovery priority, injuries and unknown players prevent stray individual gains', () => {
  const team = roster();
  const plan=setIndividualDay(undefined,first,{[one.id]:assignment('drivingDunk'), noLongerAtClub:assignment('corner')});
  const rest=runTrainingDays({team,days:[first],plan:setTrainingDay(plan,first,{morning:{session:'rest',intensity:'Light'}})});
  assert.match(rest.log.find(row=>row.playerId===one.id).detail,/full rest/);
  assert.equal(get(rest).teamTraining,undefined);
  assert.equal(rest.log.some(row=>row.playerId==='noLongerAtClub'),false);
  const recovery=runTrainingDays({team,days:[first],plan,recoveryFixture:true});
  assert.match(recovery.log[0].detail,/recovery priority/);
  const injured=runTrainingDays({team:roster({injury:{type:'Knee',severity:'Minor',gamesRemaining:2}}),days:[first],plan});
  assert.match(injured.log[0].detail,/sat out: injury/i);
  assert.equal(get(injured).teamTraining,undefined);
});

test('monthly team presets leave valid individual assignments untouched', () => {
  const plan=setIndividualDay(undefined,first,{[one.id]:assignment('perimeter'), gone:assignment('___')});
  const next=applyTrainingMonth(plan,'defence',gameDateMonth(first),()=>true,true);
  assert.deepEqual(individualTrainingForDay(next,first),{[one.id]:assignment('perimeter')});
});

test('adjacent-position practice develops familiarity gradually, is saved, and obeys rest and fixture gates', async () => {
  const {adjacentPositions,positionFamiliarity,secondaryPositions} = await load('positionFamiliarity');
  const team=roster();
  const p=team.roster[0], target=adjacentPositions(p.position)[0];
  const pre=positionFamiliarity(p,target);
  const plan=setIndividualDay(undefined,first,{[one.id]:assignment(target,'morning','position')});
  const out=runTrainingDays({team,plan,days:[first]});
  assert.ok(positionFamiliarity(get(out),target)>pre);
  assert.ok(positionFamiliarity(get(out),target)-pre<3);
  assert.equal(get(out).position,p.position);
  assert.match(out.log[0].detail,/familiarity/);
  const saved=JSON.parse(JSON.stringify(out));
  assert.deepEqual(runTrainingDays({...saved,days:[first],plan}),saved);
  const rest=runTrainingDays({team,days:[first],plan:setTrainingDay(plan,first,{morning:{session:'rest',intensity:'Light'}})});
  assert.equal(get(rest).positionFamiliarity,undefined);
  const injured=runTrainingDays({team:roster({injury:{type:'Knee',severity:'Minor',gamesRemaining:2}}),days:[first],plan});
  assert.equal(get(injured).positionFamiliarity,undefined);
  const recovery=runTrainingDays({team,days:[first],plan,recoveryFixture:true});
  assert.equal(get(recovery).positionFamiliarity,undefined);
  const invalid=['PG','SG','SF','PF','C'].find(x=>x!==p.position&&!adjacentPositions(p.position).includes(x));
  const bad=runTrainingDays({team,days:[first],plan:setIndividualDay(undefined,first,{[one.id]:assignment(invalid,'morning','position')})});
  assert.equal(get(bad).positionFamiliarity,undefined);
  const trained={...p,positionFamiliarity:{[target]:85}};
  assert.ok(secondaryPositions(trained).includes(target));
});
