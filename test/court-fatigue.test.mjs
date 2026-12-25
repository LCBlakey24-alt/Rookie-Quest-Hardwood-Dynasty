import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { matchWorkload, sim, live, engine, condition, rng, rotation, medical, tactics, data, rules } = await Promise.all([
  'matchWorkload','simulateGame','liveCoaching','possessionEngine','playerCondition','rng','rotation','medicalRoom','tactics',
].map(n => vite.ssrLoadModule(`/src/game/${n}.ts`)).concat([
  vite.ssrLoadModule('/src/data/competitions.ts'), vite.ssrLoadModule('/src/game/competitionRules.ts'),
])).then(([matchWorkload, sim, live, engine, condition, rng, rotation, medical, tactics, data, rules]) =>
  ({ matchWorkload, sim, live, engine, condition, rng, rotation, medical, tactics, data, rules }));
const [home, away] = data.competitions.NABL.teams;
const p = home.roster[0];

test('heavy stints erode performance; bench and halftime clear only temporary exertion', () => {
  const tired = {...p, fatigue: 78};
  const work = (player, pace) => Array.from({length: 20}).reduce((load) => matchWorkload.strainAfterMinute(player, load, 1, pace), 0);
  const fast = work(tired, 'Fast');
  assert.ok(fast > work(tired,'Slow'));
  assert.ok(fast > work({...p,fatigue:0}, 'Fast'));
  const benched = Array.from({length: 32}).reduce(load => matchWorkload.strainAfterMinute(tired,load,0,'Fast'),fast);
  assert.ok(matchWorkload.courtRatingLoss(tired, fast) > matchWorkload.courtRatingLoss(tired, benched));
  assert.equal(matchWorkload.courtRatingLoss(tired, benched), matchWorkload.courtRatingLoss(tired, 0));
  assert.ok(matchWorkload.breakStrain(fast,true) < matchWorkload.breakStrain(fast,false));
  assert.equal(tired.fatigue,78);
});

test('real possessions use temporary fatigue: lower shot quality and more turnovers at equal tactics', () => {
  const club = (team) => ({team, rotation: rotation.createDefaultRotation(team), tactics: tactics.defaultTactics});
  const rested = club(home), defence = club(away);
  const exhausted = {...rested, strain:Object.fromEntries(home.roster.map(p=>[p.id,65]))};
  const total = (side) => {
    let chances = 0, attempts = 0, turnovers = 0;
    for(let seed=1;seed<=16;seed++) {
      const game = engine.playPossessionPeriod(side,defence,rng.createSeededRng(seed));
      for(const player of game.homeBoxScore) {
        for (const q of Object.values(player.shooting.quality ?? {})) { chances += q.expectedMakes; attempts += q.coveredAttempts; }
        turnovers += player.shooting.turnovers;
      }
    }
    return { expected:chances/attempts,turnovers };
  };
  const fresh=total(rested), late=total(exhausted);
  assert.ok(late.expected < fresh.expected - .020, JSON.stringify({fresh,late}));
  assert.ok(late.turnovers > fresh.turnovers, JSON.stringify({fresh,late}));
});

test('new match strain survives reload, and a legacy match does not opt in mid-game', () => {
  const setup = { competitionRulesId: rules.NABL_RULES.id, tipOffOnly:true };
  const match = sim.startMatch(home,away,{...setup,onCourtFatigue:true});
  let state = live.startLiveCoaching(match,'home');
  const draw = rng.createSeededRng(909);
  for(let i=0;i<9;i++) state = live.tickLiveCoaching(match,state,draw);
  assert.ok(state.strain.home[p.id]>0);
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(live.validLiveCoaching(restored,match,home.id));
  const next = live.tickLiveCoaching(match,state,rng.createSeededRng(117));
  assert.deepEqual(next, live.tickLiveCoaching(match,restored,rng.createSeededRng(117)));
  assert.equal(live.validLiveCoaching({...restored,strain:{...restored.strain,home:{[p.id]:1000}}},match,home.id),false);
  const old = sim.startMatch(home,away,setup);
  assert.equal(live.tickLiveCoaching(old,live.startLiveCoaching(old,'home'),rng.createSeededRng(10)).strain,undefined);
});

test('congestion raises injury exposure for heavy workloads, but recovery prep mitigates it', () => {
  const risk = (days, minutes, slots=0, focus='Balanced') => condition.workloadInjuryRisk(minutes,75,focus,{clearDays:days,recoverySlots:slots});
  assert.ok(risk(0,40)>risk(1,40) && risk(1,40)>risk(4,40));
  assert.equal(risk(0,8),risk(5,8));
  assert.ok(risk(0,40,2,'Conditioning') < risk(0,40));
  assert.ok(risk(0,40,2,'Conditioning') > risk(4,40,2,'Conditioning'));
});

test('actual minutes and calendar decide knee recovery; two planned recovery slots require real rest', () => {
  const caseTeam = {...home, roster:home.roster.map(player=>player.id===p.id?{...player,injury:medical.newKneeCase(.02)}:player)};
  const plan = rotation.createDefaultRotation(home);
  const settle = (days,minutes,recoverySlots=0) => condition.applyPostGameCondition(caseTeam,plan,'Balanced',new Map([[p.id,minutes]]),
    {clearDays:days,recoverySlots});
  const play = (result) => result.team.roster.find(player=>player.id===p.id);
  assert.equal(play(settle(0,0,2)).injury.gamesRemaining,4);
  assert.equal(play(settle(3,0)).injury.gamesRemaining,3);
  assert.equal(play(settle(3,8,2)).injury.gamesRemaining,2);
  assert.equal(play(settle(3,21,2)).injury.gamesRemaining,4);
  assert.equal(settle(3,21,2).changes.find(c=>c.playerId===p.id).minutes,21);
});

test('a 53-minute overtime box score is not capped at 48 in fatigue, injury risk or the report', () => {
  const workload = {clearDays: 0, recoverySlots: 0, regulationMinutes: 48};
  const club = {...home, roster: home.roster.map(player => ({...player, fatigue: 58, injury: null}))};
  const plan = rotation.createDefaultRotation(club);
  const measure = (minutes) => condition.applyPostGameCondition(club,plan,'Balanced',new Map([[p.id,minutes]]),workload)
    .changes.find(row=>row.playerId===p.id);
  assert.equal(measure(53).minutes,53);
  assert.equal(measure(53).fatigueChange,measure(48).fatigueChange+1);
  assert.ok(condition.workloadInjuryRisk(53,66,'Balanced',workload) > condition.workloadInjuryRisk(48,66,'Balanced',workload));
});

test('fatigue display snapshot is the actual pre-minute engine strain, not simulated future exertion',()=>{
 const match=sim.startMatch(home,away,{competitionRulesId:rules.NABL_RULES.id,tipOffOnly:true,onCourtFatigue:true});
 let state=live.startLiveCoaching(match,'home');const draw=rng.createSeededRng(123);
 for(let i=0;i<15;i++){
  const expected={home:live.liveStrainForNextMinute(state,'home'),away:live.liveStrainForNextMinute(state,'away')};
  const next=live.tickLiveCoaching(match,state,draw);assert.deepEqual(next.lastMinute.strainBefore,expected);
  assert.ok(live.validLiveCoaching(JSON.parse(JSON.stringify(next)),match,home.id));
  for(const side of ['home','away'])for(const value of Object.values(next.strain[side]))assert.ok(matchWorkload.remainingMatchEnergy(value)>=0&&matchWorkload.remainingMatchEnergy(value)<=100);
  state=next;
 }
 const old=sim.startMatch(home,away,{competitionRulesId:rules.NABL_RULES.id,tipOffOnly:true});
 assert.equal(live.tickLiveCoaching(old,live.startLiveCoaching(old,'home'),draw).lastMinute.strainBefore,undefined);
});
