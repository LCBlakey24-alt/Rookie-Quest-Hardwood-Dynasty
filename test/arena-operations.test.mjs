import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { openingArena, arenaCapacity, bookArenaNight, closeArenaNight, facilities, facilityKeys, ordinaryEvents: events, installFacility } = await load('game/arenaOperations');
const { competitions, leagueKeys, fixturesForLeague } = await load('data/competitions');
const { runGate, normaliseGateReceipt } = await load('game/matchdayFinance');
const { worldHeadshotCount, worldAppearance, studioRecipe } = await load('game/careerPortraits');
const { rosterBankAppearance } = await load('data/worldPortraitBank');
const club = competitions.BSBL.teams[0], opponent = competitions.BSBL.teams[1];
const fixture = { id:'game-1', round:1, homeTeamId:club.id, awayTeamId:opponent.id };

test('all 60 installations are illustrated; ordinary fittings retain direct prices and cameras require a board contract', () => {
  for (const key of facilityKeys) {
    const start = {...openingArena(), site:{grade:4,extraSeats:0}, balance:1_000_000};
    let arena = start;
    assert.equal(facilities[key].tiers.length,10);
    for (let level=1;level<=10;level++) {
      assert.ok(existsSync('public/art/arena-interior/'+key+'-'+level+'.webp'));
      if(key==='cameras'){assert.equal(installFacility(arena,key,level),arena,'cameras must use the approved project');continue;}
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
  const start={...openingArena(),site:{grade:2,extraSeats:0}};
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
  const seen=new Uint8Array(46*4*4*4*9*9*9);
  for(let i=0;i<worldHeadshotCount;i++){
    const r=studioRecipe(worldAppearance(i));
    const donors = ((r.plate*4 + r.eyes)*4 + r.nose)*4 + r.mouth;
    const key = [r.jaw,r.cheeks,r.forehead].reduce((n,value) => n*9 + (value+1)*4,donors);
    if(seen[key]) assert.fail('Repeated recipe for '+i);
    seen[key]=1;
  }
  assert.deepEqual(studioRecipe(worldAppearance(999999)),studioRecipe(worldAppearance(999999)));
  for(const i of [-1,worldHeadshotCount,4.4]) assert.throws(() => worldAppearance(i),RangeError);
});

test('the world roster allocates a distinct bank number to every stock player', () => {
  const ids = leagueKeys.flatMap(key => competitions[key].teams.flatMap(t => t.roster.map(p => p.id)));
  for (const league of leagueKeys) {
    for (const team of competitions[league].teams) {
      const plates = team.roster.map(p => studioRecipe(rosterBankAppearance(p.id)).plate);
      assert.equal(new Set(plates).size,plates.length,team.name);
    }
  }
  assert.equal(new Set(ids.map(id => rosterBankAppearance(id).seed)).size,new Set(ids).size);
});

const { venueAt, changeVenueProject, venueClasses, arenaTerms, validSite } = await load('game/arenaDevelopment');
test('a hall project needs discussion, funding, a board decision, a signed contract and its full build time', () => {
  const hall=venueAt(openingArena(),{...club,reputation:65},'BSBL',2000);
  assert.equal(hall.site.grade,0);
  assert.equal(bookArenaNight(hall,fixture,1,club,'concert'),hall);
  assert.equal(installFacility(hall,'court',4),hall);
  assert.equal(changeVenueProject(hall,'sign',2000,100),hall);
  const meeting=changeVenueProject(hall,'discuss',2000,70);
  const declined=venueAt(changeVenueProject(meeting,'submit',2000,0),club,'BSBL',2014);
  assert.equal(declined.site.project.decision,'confidence');
  const unfunded=venueAt(changeVenueProject({...meeting,balance:1},'submit',2000,90),club,'BSBL',2014);
  assert.equal(unfunded.site.project.decision,'funds');
  const review=changeVenueProject(meeting,'submit',2000,70,'standard');
  assert.equal(review.balance,hall.balance);
  assert.equal(venueAt(review,club,'BSBL',2006).site.project.stage,'review');
  assert.equal(venueAt(review,club,'BSBL',2013).site.project.stage,'planning');
  const unsafe = changeVenueProject(meeting,'submit',2000,90,'standard',false);
  assert.equal(venueAt(unsafe,club,'BSBL',2014).site.project.stage,'declined');
  assert.equal(venueAt(unsafe,club,'BSBL',2014).site.project.decision,'access');
  const approved=venueAt(review,club,'BSBL',2014);
  assert.equal(approved.site.project.stage,'approved');
  const signed=changeVenueProject(approved,'sign',2015,70);
  const terms=arenaTerms(1,'standard');
  assert.equal(signed.balance,hall.balance-terms.cost);
  assert.equal(changeVenueProject(signed,'sign',2015,70),signed);
  assert.equal(installFacility(signed,'lighting',4),signed);
  const handover=signed.site.project.deadline;
  assert.equal(handover,2015+terms.days);
  assert.equal(venueAt(signed,club,'BSBL',handover-1).site.grade,0);
  const open=venueAt(JSON.parse(JSON.stringify(signed)),club,'BSBL',handover);
  assert.equal(open.site.grade,1);
  assert.equal(open.site.extraSeats,650);
  assert.equal(venueAt(open,club,'BSBL',handover+400).site.extraSeats,650);
  assert.equal(installFacility(open,'lighting',4).levels.lighting,4);
  for(const a of [hall,meeting,declined,unfunded,review,approved,signed,open]) assert.ok(validSite(a.site));
  for(const key of facilityKeys) {
    const legacy=openingArena(); legacy.levels[key]=10;
    assert.equal(venueClasses[venueAt(legacy,club,'IB2',2000).site.grade].cap,10);
  }
});
