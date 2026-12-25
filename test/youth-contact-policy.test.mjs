import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const load=name=>vite.ssrLoadModule('/src/game/'+name+'.ts');
const {privatePlayerContactAllowed,adultAtRecordedSeason,requestYouthReview}=await load('youthContactPolicy');
const {gmMessages,startGMContact,replyToGMMessage,recordAppointmentWelcome}=await load('gmCommunications');
const {recurringContacts,recurringMessages,replyToRecurring}=await load('recurringConversations');
const {roomState,holdTalk,discussOffensiveStyle}=await load('dressingRoom');
const {defaultTactics}=await load('tactics');
const {createDefaultRotation}=await load('rotation');
const {teams}=await vite.ssrLoadModule('/src/data/teams.ts');
const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
const base=teams[0],id=base.roster[0].id,department={hires:['staff-nia-okafor','staff-lucia-costa'],lineup:'staff-nia-okafor'};
const teamAt=age=>({...base,roster:base.roster.map((p,i)=>i===0?{...p,age,morale:40}:p)});
const clock={season:2,day:1,clubGamesPlayed:4},history=createEmptyCareerHistory();
const ctx=(team,history= createEmptyCareerHistory())=>({team,history,clock,department,tactics:defaultTactics,rotation:createDefaultRotation(team),market:[]});
const report={season:1,playerId:id,playerName:base.roster[0].name,provider:'Test camp',fee:0,status:'no-show',fatigue:0,moraleChange:0,changes:[]};
const legacy={...history,campResults:[report],gmCommunications:{
 welcome:{clubId:base.id,season:1,staff:[],players:[{id,name:base.roster[0].name,body:'Legacy private welcome'}]},
 outbound:[{id:'legacy-private',clubId:base.id,personId:id,name:base.roster[0].name,role:'PG',topic:'checkin',sentAt:{...clock,season:1},text:'Legacy private message',reply:'Legacy private reply'}],
 recurring:[{id:'recurring:legacy',clubId:base.id,personId:id,name:base.roster[0].name,season:1,game:4,subject:'Legacy private',body:'Legacy private recurring',options:{support:'S',accountability:'A'},kind:'player',topic:'morale'}],
 replies:{},read:[]}};
test('adult boundary and unknown age fail closed; old underage season remains protected',()=>{
 for(const age of [undefined,null,NaN,17,17.9,0,-1])assert.equal(privatePlayerContactAllowed({age}),false);
 assert.equal(privatePlayerContactAllowed({age:18}),true);
 assert.equal(adultAtRecordedSeason({age:18},2,1),false);assert.equal(adultAtRecordedSeason({age:19},2,1),true);
 for(const age of [16,17,undefined])for(const topic of ['checkin','praise','standards']){
  assert.equal(startGMContact(history,teamAt(age),department,clock,id,topic),null);
 }
 const adult=startGMContact(history,teamAt(18),department,clock,id,'checkin');assert.ok(adult);assert.equal(adult.history.gmCommunications.outbound[0].contactKind,'adult-player');
 const staff=startGMContact(history,teamAt(17),department,clock,'staff-nia-okafor','checkin');assert.ok(staff);
});
test('protected legacy texts, welcome, camp messages and recurring records stay stored but cannot be viewed or replied to',()=>{
 const original=JSON.stringify(legacy);
 for(const age of [17,undefined,18]){
  const team=teamAt(age),messages=gmMessages(legacy,team,clock,{department,due:false});
  assert.equal(messages.some(m=>m.playerId===id&&m.channel==='Texts'),false);
  assert.equal(messages.some(m=>m.body.includes('Legacy private')),false);
  assert.ok(messages.some(m=>m.channel==='Email'&&m.sender==='Club Development Office'));
  const forged={id:'camp-text-1',playerId:id,channel:'Texts',subject:'old',sender:'minor',date:'Season 1',body:'legacy',options:{support:'S',accountability:'A'}};
  assert.equal(replyToGMMessage(legacy,team,forged,'support',clock),null);
  assert.equal(replyToRecurring(ctx(team,legacy),'recurring:legacy','support'),null);
 }
 assert.equal(JSON.stringify(legacy),original);
 const adultMessages=gmMessages(legacy,teamAt(22),clock,{department,due:false});
 assert.ok(adultMessages.some(m=>m.playerId===id&&m.channel==='Texts'));
});
test('new welcome and recurring player messages never originate from protected roster players, adult normal replies remain',()=>{
 const team={...teamAt(17),roster:teamAt(17).roster.map(p=>({...p,age:17}))};
 const initial=recordAppointmentWelcome(history,team,clock.season,department);
 assert.equal(initial.gmCommunications.welcome.players.length,0);
 const next=recurringContacts(ctx(team),false);assert.ok(!next?.recurring?.some(c=>c.kind==='player'));
 const adultTeam=teamAt(18),adult=recordAppointmentWelcome(history,adultTeam,clock.season,department);
 assert.ok(adult.gmCommunications.welcome.players.length>0);
 const rec=recurringContacts(ctx(adultTeam),false);const playerRecord=rec.recurring.find(c=>c.kind==='player');assert.ok(playerRecord);
 const current={...history,gmCommunications:rec};
 assert.ok(replyToRecurring(ctx(adultTeam,current),playerRecord.id,'support'));
 const former={...adultTeam,roster:adultTeam.roster.filter(p=>p.id!==playerRecord.personId)};
 assert.equal(recurringMessages(current,former,clock,department).find(m=>m.id===playerRecord.id).archived,true);
 assert.equal(replyToRecurring(ctx(teamAt(17),current),playerRecord.id,'support'),null);
});
test('supervised referrals are neutral, persistent, duplicate-safe and do not mutate player morale, trust or direct contacts',()=>{
 const t=teamAt(17),before=JSON.stringify(t);
 const updated=requestYouthReview(history,t,clock,id,'wellbeing');assert.ok(updated);
 assert.equal(updated.gmCommunications.youthReviewReferrals.length,1);
 assert.equal(updated.gmCommunications.youthReviewReferrals[0].status,'awaiting supervised review');
 assert.equal(updated.gmCommunications.outbound,undefined);assert.equal(updated.gmCommunications.trust,undefined);
 assert.equal(requestYouthReview(updated,t,clock,id,'wellbeing'),null);
 assert.equal(requestYouthReview(history,teamAt(18),clock,id,'wellbeing'),null);
 assert.equal(requestYouthReview(history,t,clock,id,'anything'),null);
 assert.equal(requestYouthReview(history,t,clock,'unknown-player','development'),null);
 assert.ok(requestYouthReview(history,teamAt(undefined),clock,id,'development'));
 const mail=gmMessages(JSON.parse(JSON.stringify(updated)),t,clock).find(m=>m.id.startsWith('youth-review:'));
 assert.equal(mail.sender,'Club safeguarding office');assert.equal(mail.channel,'Email');assert.equal(mail.playerId,undefined);assert.equal(mail.options,undefined);
 assert.match(mail.body,/No private contact or approval/);assert.equal(JSON.stringify(t),before);
});
test('private one-to-one, style discussions and forged actions are denied for underage players; adult same path works',()=>{
 const t=teamAt(17),r=roomState(history.gmCommunications,t,clock.season);
 assert.equal(holdTalk(t,history,clock.season,4,id,'check-in',r.serial,true),null);
 assert.equal(discussOffensiveStyle(t,history,clock.season,4,id,'Corner Spacer','evidence',r.serial),null);
 const adult=teamAt(18),r2=roomState(history.gmCommunications,adult,clock.season);
 assert.ok(holdTalk(adult,history,clock.season,4,id,'check-in',r2.serial,true));
});
