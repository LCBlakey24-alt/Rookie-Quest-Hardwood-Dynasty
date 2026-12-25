import type { RotationPlan, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import type { GMClock, GMCommunications, GMMessage, Reply, ReplyRecord } from './gmCommunications';
import { playerPersonality, playerTrust, roleTarget, roomState } from './dressingRoom';
import { dutyLead, departmentMembers, type StaffDepartment } from './staffDepartment';
import { coachPlayProfile, findPlayPair, playbookCall } from './playbook';
import { getScoutReport, recruitmentScouts, requestRecruitmentReport, scoutReportArrived, shortlistIds, toggleRecruitmentShortlist, SHORTLIST_LIMIT, type ScoutFocus } from './recruitment';
import { setPlays, type SetPlay, type TacticalSettings } from './tactics';
import { adultAtRecordedSeason,privatePlayerContactAllowed } from './youthContactPolicy';
import { staffReviewStyle } from './staffTemperament';

type Base = {id:string;clubId:string;personId:string;name:string;season:number;game:number;subject:string;body:string;options:Record<Reply,string>};
export type RecurringContact = Base & (
  {kind:'player';topic:'morale'|'form'|'role'|'positive';adultContactVerified?:true} |
  {kind:'coach';play:SetPlay} |
  {kind:'scout';targetId:string;targetName:string;focus:ScoutFocus}
);
const interval=4, expiry=6, samePersonGap=8, maxRecords=24;
const cap=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
function records(comm?:GMCommunications):RecurringContact[] {
  return Array.isArray(comm?.recurring) ? comm.recurring.filter(c=>c&&typeof c.id==='string'&&typeof c.personId==='string'&&Number.isSafeInteger(c.season)&&Number.isSafeInteger(c.game)&&typeof c.clubId==='string'&&typeof c.name==='string'&&typeof c.subject==='string'&&typeof c.body==='string'&&typeof c.options?.support==='string'&&typeof c.options?.accountability==='string'&&['player','coach','scout'].includes(c.kind)).slice(0,maxRecords) : [];
}
const expired=(c:RecurringContact,clock:GMClock)=>c.season!==clock.season||clock.clubGamesPlayed-c.game>=expiry;
function available(comm: GMCommunications|undefined,c:RecurringContact,clock:GMClock){
  return !expired(c,clock)&&!comm?.replies?.[c.id];
}
type Context = { team:Team; department?:StaffDepartment; tactics:TacticalSettings; rotation:RotationPlan; market:FreeAgentEntry[]; history:CareerHistory; clock:GMClock; busy?:boolean };
export function recurringContacts({team,department,tactics,rotation,market,history,clock}:Context,won:boolean):GMCommunications|undefined {
  const comm=history.gmCommunications,old=records(comm),{season,clubGamesPlayed:game}=clock;
  if(game<interval||game%interval!==0||old.some(c=>c.clubId===team.id&&c.season===season&&c.game===game))return comm;
  // One new conversation per four managed fixtures, rotating type; each person gets a longer cooldown.
  const allowed=(id:string)=>!old.some(c=>c.clubId===team.id&&c.personId===id&&(c.season===season&&game-c.game<samePersonGap||available(comm,c,clock)));
  const base=(id:string,name:string,subject:string,body:string,options:Record<Reply,string>):Base=>({id:`recurring:${team.id}:${season}:${game}:${id}`,clubId:team.id,personId:id,name,season,game,subject,body,options});
  const playerContact=():RecurringContact|undefined=>{
    const room=roomState(comm,team,season);
    const ranked=team.roster.filter(p=>privatePlayerContactAllowed(p)&&!p.injury&&allowed(p.id)&&!room.players[p.id]?.pledge&&!room.players[p.id]?.request)
      .map(p=>{
        const recent=room.players[p.id]?.recent??[],avg=recent.length?recent.reduce((s,n)=>s+n,0)/recent.length:undefined;
        const priority=playerPersonality(p).priority;
        const topic:Extract<RecurringContact,{kind:'player'}>['topic']=p.morale<60?'morale':avg!==undefined&&avg<roleTarget(p)*.75&&priority==='minutes'?'role':p.form<60?'form':'positive';
        const score=topic==='morale'?100-p.morale:topic==='role'?28:topic==='form'?100-p.form:10+(p.form-70)/2;
        return {p,topic,score,avg,priority};
      }).sort((a,b)=>b.score-a.score||a.p.id.localeCompare(b.p.id));
    const row=ranked[0];if(!row)return;
    const {p,topic,avg,priority}=row;
    const body=topic==='morale'?'Boss, I’ve not been feeling myself lately. Can we talk about how to get back on track?':
      topic==='role'?`I’ve averaged ${avg!.toFixed(1)} minutes in my recent games. I want to know what I need to do to earn a bigger role.`:
      topic==='form'?'My performances haven’t been where I want them. How do you think I should approach the next game?':
      priority==='winning'?(won?'Good result. I want us to keep that standard up. Anything you want me working on?':'Tough result. What can I do to help us next time?'):
      priority==='security'?'Can we check in on my role for the next few weeks? I want to know what you expect of me.':
      priority==='loyalty'?'Just checking in, boss. How do you think I’m fitting in with the group?':
      'I want to keep improving. Anything you want me focusing on over the next few games?';
    const options={support:'I hear you. Keep working and let’s review how things go.',accountability:'I need you to show me consistency. Earn the opportunity through your performances.'};
    return {...base(p.id,p.name,topic==='role'?'My role':topic==='morale'?'Checking in':topic==='form'?'My recent form':'Looking ahead',body,options),kind:'player',topic,adultContactVerified:true};
  };
  const coachContact=():RecurringContact|undefined=>{
    const member=dutyLead(department,'lineup').member;
    if(!departmentMembers(department).some(s=>s.id===member.id)||!allowed(member.id))return;
    const preferred=coachPlayProfile(department).preferredPlay;
    for(const play of [preferred,...setPlays.filter(p=>p!==preferred)]){
      if(play===tactics.setPlay)continue;
      const pair=findPlayPair(play,team.roster,tactics,rotation,true);if(!pair)continue;
      const style=staffReviewStyle(member.id);
      const intro=style==='Blunt'?'I’d change our featured set.':style==='Reserved'?'One idea worth testing, not a verdict.':'I have a tactical suggestion.';
      return {...base(member.id,member.name,'Tactical proposal',`${intro} ${pair.handler.name} and ${pair.receiver.name} fit ${play}. Shall we make it our featured set for the next fixture? This won’t guarantee results.`,{support:'Yes, make that our featured set.',accountability:'No, keep our current tactical plan.'}),kind:'coach',play};
    }
  };
  const scoutContact=():RecurringContact|undefined=>{
    const scout=recruitmentScouts(department).filter(s=>allowed(s.id)).sort((a,b)=>b.scouting-a.scouting||a.id.localeCompare(b.id))[0];
    if(!scout)return;
    const short=shortlistIds(history);
    const depths=new Map(['PG','SG','SF','PF','C'].map(pos=>[pos,team.roster.filter(p=>p.position===pos).length]));
    const candidates=market.filter(({player:p})=>!team.roster.some(x=>x.id===p.id)&&(short.includes(p.id)||short.length<SHORTLIST_LIMIT))
      .map(({player:p})=>({p,focus:(p.position==='C'||p.position==='PF'?'Defence':p.position==='PG'?'Creation':'Spacing') as ScoutFocus}))
      .filter(({p,focus})=>{const report=getScoutReport(history,p.id,focus);return !report||report.season<season&&scoutReportArrived(report,clock)})
      .sort((a,b)=>Number(short.includes(b.p.id))-Number(short.includes(a.p.id))||(depths.get(a.p.position)??0)-(depths.get(b.p.position)??0)||a.p.id.localeCompare(b.p.id));
    const target=candidates[0];if(!target)return;
    const {p,focus}=target;
    return {...base(scout.id,scout.name,'Scouting proposal',`${p.name} is in the available player pool at ${p.position}. I suggest a ${focus.toLowerCase()} report before we make any decisions. May I shortlist and scout them? I’m not recommending a signing yet.`,{support:'Yes, shortlist them and request the report.',accountability:'No, do not start a report yet.'}),kind:'scout',targetId:p.id,targetName:p.name,focus};
  };
  const ordered=game%(interval*3)===0?[scoutContact,coachContact,playerContact]:game%(interval*3)===interval*2?[coachContact,playerContact,scoutContact]:[playerContact,coachContact,scoutContact];
  for(const make of ordered){const contact=make();if(contact)return {...comm,recurring:[contact,...old].slice(0,maxRecords)};}
  return comm;
}
export function recurringMessages(history:CareerHistory,team:Team,clock:GMClock,department?:StaffDepartment):GMMessage[] {
  const staff=new Set(departmentMembers(department).map(s=>s.id));
  return records(history.gmCommunications).filter(c=>c.clubId===team.id&&c.season<=clock.season&&(c.kind!=='player'||(team.roster.some(p=>p.id===c.personId)?adultAtRecordedSeason(team.roster.find(p=>p.id===c.personId),clock.season,c.season):c.adultContactVerified===true))).map(c=>{
    const present=c.kind==='player'?team.roster.some(p=>p.id===c.personId):staff.has(c.personId);
    return {id:c.id,channel:'Texts',sender:c.name,playerId:c.personId,date:`Season ${c.season} · Game ${c.game}`,subject:c.subject,body:c.body,archived:!present||expired(c,clock),quiet:!present||expired(c,clock),options:c.options};
  });
}
export function replyToRecurring(ctx:Context,messageId:string,choice:Reply){
  const {history,team,department,clock,tactics,market}=ctx,comm=history.gmCommunications;
  const c=records(comm).find(row=>row.id===messageId&&row.clubId===team.id);
  if(!c||!available(comm,c,clock)||!Object.hasOwn(c.options,choice)||ctx.busy)return null;
  let nextHistory=history,nextTeam=team,nextTactics=tactics,trustChange=0,moraleChange=0,body='';
  const support=choice==='support';
  if(c.kind==='player'){
    const p=team.roster.find(p=>p.id===c.personId);if(!p||!adultAtRecordedSeason(p,clock.season,c.season))return null;
    const priority=playerPersonality(p).priority,close=priority==='loyalty'||priority==='security';
    const positive=close===support,old=playerTrust(history,p.id),next=cap(old+(positive?2:close?-2:1),-30,30);
    const mood=cap(p.morale+(positive?2:close?-1:1),1,99);
    trustChange=next-old;moraleChange=mood-p.morale;
    nextTeam={...team,roster:team.roster.map(row=>row.id===p.id?{...row,morale:mood}:row)};
    nextHistory={...history,gmCommunications:{...comm,trust:{...comm?.trust,[p.id]:next}}};
    body=positive?'Thanks, coach. That gives me something I can work with.':'Understood. I was hoping for a different answer, but I’ll keep working.';
  }else{
    const staff=departmentMembers(department).find(s=>s.id===c.personId);if(!staff)return null;
    if(!support)body='Understood. I’ll leave things as they are.';
    else if(c.kind==='coach'){
      const play=playbookCall(c.play);
      if(!play||!findPlayPair(play,team.roster,tactics,ctx.rotation,true))body='The current lineup no longer fits this set. I haven’t changed your tactics.';
      else if(tactics.setPlay===play)body='That is already our featured set. I haven’t changed anything.';
      else{nextTactics={...tactics,setPlay:play};body=`Done. ${play} is now the featured set in your tactical plan for future fixtures.`;}
    }else{
      const target=market.find(({player})=>player.id===c.targetId);
      if(!target)body='They’re no longer in the available player pool. I haven’t started a report.';
      else if(getScoutReport(history,c.targetId,c.focus)?.season===clock.season)body='A current report is already on file or pending. I haven’t requested a duplicate.';
      else if(!recruitmentScouts(department).some(s=>s.id===staff.id))body='I’m not available for scouting now. No report was requested.';
      else{
        const saved=shortlistIds(history);
        const shortlisted=saved.includes(c.targetId)?history:toggleRecruitmentShortlist(history,market,c.targetId);
        const requested=requestRecruitmentReport(shortlisted,{market,playerId:c.targetId,scoutId:staff.id,focus:c.focus,department,season:clock.season,gamesPlayed:clock.clubGamesPlayed,requestedAt:clock});
        if(requested===shortlisted)body='I couldn’t start the report (a report may already be pending or the shortlist is full). No new assignment was made.';
        else{nextHistory=requested;body=`Report requested for ${c.targetName}. I’ll send the findings after the game or preparation clock advances.`;}
      }
    }
  }
  const updated=nextHistory.gmCommunications??{};
  const reply:ReplyRecord={choice,playerId:c.personId,trustChange,moraleChange,sentText:c.options[choice],followUp:{sentAt:clock,body}};
  return {team:nextTeam,tactics:nextTactics,history:{...nextHistory,gmCommunications:{...updated,read:[...new Set([...(updated.read??[]),c.id])].slice(-120),replies:{...updated.replies,[c.id]:reply}}}};
}
