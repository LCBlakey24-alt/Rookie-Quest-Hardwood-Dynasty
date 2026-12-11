import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { openingArena, arenaCapacity, bookArenaNight, closeArenaNight, facilities, facilityKeys, events, installFacility } = await load('game/arenaOperations');
const { competitions, leagueKeys, fixturesForLeague } = await load('data/competitions');
const { runGate, normaliseGateReceipt } = await load('game/matchdayFinance');
const { headshotCount, bankAppearance, studioRecipe } = await load('game/careerPortraits');
const { rosterBankAppearance } = await load('data/worldPortraitBank');
const club = competitions.BSBL.teams[0], opponent = competitions.BSBL.teams[1];
const fixture = { id:'game-1', round:1, homeTeamId:club.id, awayTeamId:opponent.id };

test('all 60 installations are illustrated and direct purchases cost exactly as much as staged installations', () => {
  for (const key of facilityKeys) {
    const start = {...openingArena(), balance:1_000_000};
    let arena = start;
    assert.equal(facilities[key].tiers.length,10);
    for (let level=1;level<=10;level++) {
      assert.ok(existsSync('public/art/arena-interior/'+key+'-'+level+'.webp'));
      arena = installFacility(arena,key,level);
      assert.deepEqual(arena,installFacility(start,key,level));
    }
    assert.equal(installFacility(arena,key,7),arena);
    assert.equal(installFacility(start,key,11),start);
    const poor = {...start,balance:0};
    assert.equal(installFacility(poor,key,2),poor);
  }
});
test('events charge once, settle only at home, can lose money, and replay identically', () => {
  const start=openingArena();
  for (const event of Object.keys(events)) {
    assert.ok(existsSync('public/art/arena-interior/event-'+event+'.webp'));
    const booked=bookArenaNight(start,fixture,1,club,event);
    assert.equal(booked.balance,start.balance-events[event].cost);
    assert.equal(bookArenaNight(booked,fixture,1,club,event),booked);
    assert.equal(closeArenaNight(booked,{...fixture,neutralVenue:true},1,club,'BSBL',1),booked);
    assert.equal(closeArenaNight(booked,fixture,1,opponent,'BSBL',1),booked);
    const amounts=[];
    for(let seed=0;seed<50;seed++){
      const result=closeArenaNight(booked,fixture,1,club,'BSBL',seed,1800);
      assert.deepEqual(closeArenaNight(structuredClone(booked),fixture,1,club,'BSBL',seed,1800),result);
      assert.equal(result.last.attendance,1800);
      assert.equal(result.balance,booked.balance+result.last.operations+result.last.returns);
      assert.equal(closeArenaNight(result,fixture,1,club,'BSBL',seed),result);
      assert.equal(bookArenaNight(result,fixture,1,club,event),result);
      assert.ok(bookArenaNight(result,{...fixture,id:'game-2'},1,club,event).booking);
      amounts.push(result.last.returns);
    }
    assert.ok(Math.min(...amounts)<events[event].cost && Math.max(...amounts)>events[event].cost);
  }
});
test('all leagues use capacity upgrades, and British receipts agree with arena attendance and capacity', () => {
  for(const key of leagueKeys) {
    const home=competitions[key].teams[0];
    const game=fixturesForLeague(key,1).find(f=>f.homeTeamId===home.id&&!f.neutralVenue);
    const arena=installFacility(openingArena(),'seating',2);
    const capacity=arenaCapacity(home,key,2);
    assert.ok(capacity>arenaCapacity(home,key,1));
    const receipt=key==='BSBL'? runGate(game,1,home,competitions.BSBL.teams.find(t=>t.id===game.awayTeamId),18,2) : undefined;
    if(receipt) assert.equal(normaliseGateReceipt(receipt).seats,capacity);
    const first=closeArenaNight(arena,game,1,home,key,2,receipt?.attendance);
    assert.equal(first.last.seats,capacity);
    const next=closeArenaNight(first,game,2,home,key,2);
    assert.equal(next.levels.seating,2);
    assert.equal(next.settled.length,1);
    assert.ok(next.balance>first.balance);
  }
});
test('portrait bank gives every slot a unique anatomy tuple and recovers the same face by number', () => {
  const seen=new Uint8Array(24*4*4*4*9*9*9);
  for(let i=6;i<headshotCount;i++){
    const r=studioRecipe(bankAppearance(i));
    const donors = ((r.plate*4 + r.eyes)*4 + r.nose)*4 + r.mouth;
    const key = [r.jaw,r.cheeks,r.forehead].reduce((n,value) => n*9 + (value+1)*4,donors);
    if(seen[key]) assert.fail('Repeated recipe for '+i);
    seen[key]=1;
  }
  assert.deepEqual(studioRecipe(bankAppearance(999999)),studioRecipe(bankAppearance(999999)));
  for(const i of [0,5,-1,1000000,4.4]) assert.equal(bankAppearance(i),undefined);
});

test('the world roster allocates a distinct bank number to every stock player', () => {
  const ids = leagueKeys.flatMap(key => competitions[key].teams.flatMap(t => t.roster.map(p => p.id)));
  assert.equal(new Set(ids.map(id => rosterBankAppearance(id).seed)).size,new Set(ids).size);
});
