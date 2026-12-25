import { ownerFinanceLetters, ownerLetterBody } from './ownerFinance';
import { recurringMessages, type RecurringContact } from './recurringConversations';
import { pressNotes, type PressNote } from './postgamePress';
import { roomMessages, type RoomState } from './dressingRoom';
import { contractEmail } from './contractNegotiation';
import { tradeEmail } from './clubTrades';
import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { campPersonality, type CampResult } from './developmentCamps';
import { mediaTip, visibleAdultMediaCase } from './gmMedia';
import { departmentMembers, staffDealsEnding, type StaffDepartment } from './staffDepartment';
import { formatMoney } from './contracts';
import { calendarModeFor } from './competitionRules';
import { clockLabel, type CalendarMode } from './managerRoutine';
import { seededDrawKey } from './competitionRules';
import { readManagerProfile, managerBackgrounds } from './managerProfile';
import { socialState, type SocialStory } from './worldSocial';
import { adultAtRecordedSeason, privatePlayerContactAllowed, youthReviewReferrals, type YouthReviewReferral } from './youthContactPolicy';
import { titleCelebrations } from './titleCelebration';

export type Channel = 'Email' | 'Texts';
export type Reply = 'support' | 'accountability';
/** `prep` marks a league that counts prep slots between games instead of weekdays; it only changes how dates read. */
export type GMClock = { season: number; day: number; clubGamesPlayed: number; prep?: boolean };
export type ReplyRecord = { choice: Reply; playerId: string; trustChange: number; moraleChange: number;
  adultContactVerified?: true; sentText?: string; followUp?: { sentAt: GMClock; body: string } };
export function replyState(reply: ReplyRecord, clock: GMClock) {
  const sent = reply.followUp?.sentAt;
  if (!sent) return 'sent';
  const advanced = clock.season > sent.season || (clock.season === sent.season
    && (clock.clubGamesPlayed > sent.clubGamesPlayed ||
      (clock.clubGamesPlayed === sent.clubGamesPlayed && clock.day > sent.day)));
  return advanced ? 'arrived' : 'waiting';
}
export const followUpId = (id: string) => `${id}-follow-up`;
export const contactTopics = { checkin: 'Check in', praise: 'Offer encouragement', standards: 'Discuss expectations' } as const;
export type ContactTopic = keyof typeof contactTopics;
export type OutboundContact = { id:string; clubId:string; personId:string; name:string; role:string; topic:ContactTopic; sentAt:GMClock; text:string; reply:string; contactKind?:'adult-player'|'staff' };
export type GMCommunications = {
  welcome?: { clubId:string; season:number; targetWins?:number; wageBudget?:number; staff:{id:string;name:string;role:string}[]; managerName?:string; players?:{id:string;name:string;body:string;adultContactVerified?:true}[] };
  outbound?: OutboundContact[];
  youthReviewReferrals?: YouthReviewReferral[];
  recurring?: RecurringContact[];
  room?: RoomState;
  press?: { version: 1; notes: PressNote[] };
  read?: string[];
  replies?: Record<string, ReplyRecord>;
  trust?: Record<string, number>;
};
export type GMMessage = {
  id: string; channel: Channel; sender: string; date: string; subject: string; body: string;
  adultContactVerified?:true; meetingLink?: string; transferLink?: string; agentOffer?: number; quiet?: boolean;
  interviewTrust?: number; outboundText?:string; awaitingOutbound?:boolean;
  mediaLink?: true; tradeLink?: true; contractLink?: true; staffLink?:true; playerId?: string; archived?: boolean; options?: Record<Reply, string>;
};

function campEmail(report: CampResult, money: typeof formatMoney, mode: CalendarMode): GMMessage {
  const detail = report.status === 'no-show' ? 'The player did not attend. No attributes changed.'
    : report.changes.map(({ label, before, after }) => before === after ? `${label}: no change (${before}).` : `${label}: ${before} → ${after}.`).join(' ');
  return { id: `camp-email-${report.season}`, channel: 'Email', sender: 'Club Development Office',
    date: clockLabel({ season: report.season + 1, day: 0, clubGamesPlayed: 0 }, mode), subject: `${report.playerName}: offseason camp report`,
    body: `${report.provider}. ${report.fee ? `Fee charged: ${money(report.fee)}.` : 'No extra fee.'} ${detail}` };
}

function campText(report: CampResult, team: Team, mode: CalendarMode): GMMessage {
  const player = team.roster.find(({ id }) => id === report.playerId);
  const protective = campPersonality(player ?? { id: report.playerId }) === 'Protects their time off';
  const missed = report.status === 'no-show';
  // Texts read like texts: short, casual and in the player's own voice.
  const body = missed ? (protective
    ? 'Hey boss, I know I missed camp 😬 should’ve given you a heads up. Really needed the time off tbh. Can we chat before you book the next one?'
    : 'Hey, sorry about camp. Should’ve called you. Can we sort out how we handle it next time?')
    : protective ? 'Camp done ✅ honestly could’ve used a bit more time off though. Can we talk before you plan my next break?'
      : 'Camp’s done 💪 What do you need from me first week back?';
  return { id: `camp-text-${report.season}`, channel: 'Texts', sender: player?.name ?? report.playerName,
    date: clockLabel({ season: report.season + 1, day: 1, clubGamesPlayed: 0 }, mode), subject: missed ? 'About missing camp' : 'Back from camp',
    body, playerId: report.playerId, adultContactVerified:true, archived: !player, options: {
      support: missed ? 'No worries, thanks for letting me know 👍 Let’s talk before we book the next one.' : 'Good stuff. Let’s chat about what you need before we set the next plan.',
      accountability: missed ? 'I get it, but I need a heads up if you can’t make something. OK?' : 'Rest matters, I hear you. But I need you sticking to the plan we agree.',
    } };
}

export function recordAppointmentWelcome(history:CareerHistory,team:Team,season:number,department?:StaffDepartment):CareerHistory {
  const existing=history.gmCommunications?.welcome;
  if(existing?.clubId===team.id&&existing.season===season)return history;
  const staff=departmentMembers(department).filter(s=>['Assistant Coach','Head Scout','Physio','Development Coach'].includes(s.role)).slice(0,4).map(s=>({id:s.id,name:s.name,role:s.role}));
  const board=history.boardEmployment;
  // Snapshot the appointment, not a live view of morale or roster membership.
  const profile=readManagerProfile(history.managerProfile);
  const managerName=profile?.name??'the new GM';
  const appointmentId=`appointment:${team.id}:${season}:${board?.appointments?.length??0}`;
  const draw=(label:string)=>seededDrawKey(history.talentSeed??0,`${appointmentId}:${label}`);
  const experience=profile?.experience??0;
  const reputation=(profile?.background==='manager'||profile?.background==='player'?1:0)+Math.min(1,Math.floor(experience/180));
  const reception=Math.max(-2,Math.min(2,Math.round(((board?.confidence??70)-70)/15)+reputation+(draw('supporters')%3)-1));
  const supporters=reception>0?'Excited to see what the new GM builds. The club needs a fresh start.':reception<0?'We have heard big promises before. Show us results on the court.':'A fresh appointment. Let us see how the first few games go.';
  const candidates=[...team.roster].sort((a,b)=>draw(a.id)-draw(b.id)||a.id.localeCompare(b.id)).slice(0,3);
  const players=candidates.filter(privatePlayerContactAllowed).map(p=>({id:p.id,name:p.name,adultContactVerified:true as const,body:p.morale>=65?'Welcome, coach! Looking forward to getting back on court.':p.morale<45?'Welcome, coach. I would like to talk about how I fit into your plans when you have time.':'Welcome to the team, coach. Let us get to work.'}));
  const announcement:SocialStory={
    id:appointmentId,season,kind:'official',clubId:team.id,supporterImpact:reception,
    author:`${team.name} · Official`,title:'New general manager appointed',
    body:`${team.name} welcomes ${managerName} to the club as general manager.${profile?' '+managerBackgrounds[profile.background].label+'.':''} The new GM will oversee the squad and club operations.`,
    reply:{author:`Supporters · ${reception>0?'Positive':reception<0?'Cautious':'Mixed'}`,body:supporters},
  };
  const playerStories:SocialStory[]=candidates.slice(0,2).map(p=>({
    id:`${appointmentId}:player:${p.id}`,season,kind:'social',clubId:team.id,playerIds:[p.id],
    author:p.name,title:'A new chapter at the club',
    body:p.morale>=65?'Ready for the new era. Let us get to work!':p.morale<45?'New management. Hoping we can talk through our plans soon.':'Welcome to our new GM. Looking forward to seeing what changes.',
  }));
  const social=socialState(history);
  const stories=social.stories.some(s=>s.id===appointmentId)?social.stories:[announcement,...playerStories,...social.stories].slice(0,240);
  return {...history,worldSocial:{...social,stories},gmCommunications:{...history.gmCommunications,welcome:{clubId:team.id,season,targetWins:board?.targetWins,wageBudget:board?.wageBudget,staff,managerName:profile?.name,players}}};
}
export function startGMContact(history:CareerHistory,team:Team,department:StaffDepartment|undefined,clock:GMClock,personId:string,topic:ContactTopic){
  if(!Object.hasOwn(contactTopics,topic))return null;
  const player=team.roster.find(p=>p.id===personId),staff=departmentMembers(department).find(s=>s.id===personId);
  if(!player&&!staff||player&&!privatePlayerContactAllowed(player))return null;
  const comm=history.gmCommunications??{},records=Array.isArray(comm.outbound)?comm.outbound:[];
  if(records.some(r=>r.clubId===team.id&&r.personId===personId&&r.sentAt.season===clock.season&&r.sentAt.clubGamesPlayed===clock.clubGamesPlayed))return null;
  const trust=comm.trust?.[personId]??60;
  const support=topic==='praise';
  const low=player?player.morale<45:trust<45;
  const text=topic==='checkin'?'How are things going? Anything you want to raise?':support?'I appreciate your work. Keep it up.':'We need to maintain high standards. Let me know what support you need.';
  const reply=low?(topic==='standards'?'I understand, but I have concerns we need to talk through in person.':'Thanks for reaching out. Things have been difficult lately.'):
    player?(support?'Thanks, coach. That means a lot.':topic==='standards'?'Understood. I will keep working on it.':'Doing okay, thanks. I will let you know if anything changes.'):
    support?'Thank you. The department appreciates the feedback.':topic==='standards'?'Understood. I will review our work and keep you informed.':'All good here. I will let you know if the department needs anything.';
  const change=topic==='checkin'?1:support?2:low?-1:1;
  const record:OutboundContact={id:`gm-out:${team.id}:${clock.season}:${clock.clubGamesPlayed}:${personId}`,clubId:team.id,personId,name:(player??staff)!.name,role:player?.position??staff!.role,topic,sentAt:clock,text,reply,contactKind:player?'adult-player':'staff'};
  const nextTrust=Math.max(0,Math.min(100,trust+change));
  const morale=player?Math.max(1,Math.min(99,player.morale+(support?1:topic==='standards'&&low?-1:0))):undefined;
  return {history:{...history,gmCommunications:{...comm,outbound:[record,...records].slice(0,120),trust:{...comm.trust,[personId]:nextTrust},read:[...new Set([...(comm.read??[]),record.id+':sent'])]}},team:morale===undefined?team:{...team,roster:team.roster.map(p=>p.id===personId?{...p,morale}:p)}};
}
export function gmContactAvailable(history:CareerHistory,teamId:string,clock:GMClock,personId:string){
  return !(history.gmCommunications?.outbound??[]).some(r=>r.clubId===teamId&&r.personId===personId&&r.sentAt.season===clock.season&&r.sentAt.clubGamesPlayed===clock.clubGamesPlayed);
}

export function gmMessages(history: CareerHistory, team: Team, clock: GMClock, staffReview?:{department?:StaffDepartment; due:boolean}, money = formatMoney) {
  // Dated as this career's calendar dates things: by weekday in Britain, by prep slot elsewhere.
  const mode = calendarModeFor(history.competitionRulesId);
  const item = visibleAdultMediaCase(history,team,clock);
  const out: GMMessage[] = item ? [mediaTip(item, mode)] : [];
  const welcome=history.gmCommunications?.welcome;
  if(welcome?.clubId===team.id){
    const date=clockLabel({season:welcome.season,day:0,clubGamesPlayed:0},mode);
    out.push({id:`welcome:${team.id}:${welcome.season}`,channel:'Email',sender:`${team.name} Board`,date,subject:`Welcome to ${team.name}`,body:`Welcome to the club${welcome.managerName?', '+welcome.managerName:''}. We look forward to working with you.${welcome.targetWins===undefined?'':` Our target is ${welcome.targetWins} league wins.`}${welcome.wageBudget===undefined?'':` The annual player wage ceiling is ${money(welcome.wageBudget)}.`} Please review the squad and staff responsibilities before your first game.`,quiet:true});
    for(const member of welcome.staff)out.push({id:`welcome:${team.id}:${welcome.season}:${member.id}`,channel:'Texts',sender:member.name,playerId:member.id,date,subject:'Welcome to the club',body:`Welcome aboard. I'm your ${member.role.toLowerCase()}. Let me know how you'd like us to work together.`,quiet:true});
    for(const player of welcome.players??[])if(team.roster.some(p=>p.id===player.id)?adultAtRecordedSeason(team.roster.find(p=>p.id===player.id),clock.season,welcome.season):player.adultContactVerified===true)out.push({id:`welcome:${team.id}:${welcome.season}:player:${player.id}`,channel:'Texts',sender:player.name,playerId:player.id,date,subject:'Welcome, coach',body:player.body,archived:!team.roster.some(p=>p.id===player.id)});

  }
  for(const title of titleCelebrations(history).filter(row=>row.clubId===team.id&&row.season<=clock.season)){
    const date=clockLabel(title.clock,mode);
    out.unshift({id:`${title.id}:board`,channel:'Email',sender:`${title.clubName} Board`,date,
      subject:`Champions! ${title.competitionName}`,body:`Congratulations on winning the ${title.competitionName} in Season ${title.season}. The board thanks you and the squad for earning this championship. The trophy is now in our club cabinet.`});
    for(const coach of title.coaches)out.unshift({id:`${title.id}:coach:${coach.id}`,channel:'Texts',sender:coach.name,date,
      subject:'We did it!',body:`Congratulations, boss! What a season. Winning the ${title.competitionName} is a huge achievement for the whole club.`});
  }
  const outgoing=history.gmCommunications?.outbound??[];
  for(const record of outgoing){
    if(record.clubId!==team.id)continue;
    const rosterPlayer=team.roster.find(p=>p.id===record.personId),isStaff=departmentMembers(staffReview?.department).some(m=>m.id===record.personId);
    if(rosterPlayer?!adultAtRecordedSeason(rosterPlayer,clock.season,record.sentAt.season):!isStaff&&record.contactKind!=='staff'&&record.contactKind!=='adult-player')continue;
    const arrived=replyState({choice:'support',playerId:record.personId,trustChange:0,moraleChange:0,followUp:{sentAt:record.sentAt,body:record.reply}},clock)==='arrived';
    out.unshift({id:record.id+(arrived?':reply':':sent'),channel:'Texts',sender:record.name,playerId:record.personId,date:clockLabel(record.sentAt,mode),subject:contactTopics[record.topic],body:arrived?record.reply:'Waiting for reply',outboundText:record.text,awaitingOutbound:!arrived,quiet:!arrived});
  }

  for (const letter of ownerFinanceLetters(history).filter(row => row.clubId === team.id && row.season < clock.season)) {
    out.unshift({ id: `owner-finance:${team.id}:${letter.season}`, channel: 'Email', sender: `${team.name} Board`,
      date: clockLabel({ season: letter.season + 1, day: 0, clubGamesPlayed: 0 }, mode),
      subject: `Season ${letter.season} financial review and new budget`, body: ownerLetterBody(letter, money) });
  }
  const correspondence = tradeEmail(history, clock);
  if (correspondence) out.unshift(correspondence);
  const contract = contractEmail(history, team, clock, money);
  if (contract) out.unshift(contract);
  const staffDue=staffReview?.due?staffDealsEnding(staffReview.department,clock.season):[];
  for (const member of staffDue) out.unshift({id:`staff-expiry-${team.id}-${clock.season}-${member.id}`,
    channel:'Email',sender:'Club Office',date:`Season ${clock.season} · Contract review`,
    subject:`${member.name}: staff contract ending`,
    body:`${member.name}’s ${member.role} contract ends after Season ${clock.season}. Confirm a renewal before starting next season to retain them.`,
    staffLink:true});
  const records = Array.isArray(history.campResults) ? history.campResults : [];
  for (const report of [...records].reverse()) {
    if (!report || report.season >= clock.season) continue;
    out.push(campEmail(report, money, mode));
    if (report.season + 1 < clock.season || clock.day >= 1 || clock.clubGamesPlayed > 0) {
      const player=team.roster.find(p=>p.id===report.playerId),reply=history.gmCommunications?.replies?.[`camp-text-${report.season}`];
      if(player?adultAtRecordedSeason(player,clock.season,report.season):reply?.playerId===report.playerId&&reply.adultContactVerified===true)
        out.push(campText(report, team, mode));
    }
  }
  // A post-game message is newer than that season's opening camp messages.
  // Keep the most recent game first within each thread.
  for (const note of pressNotes(history).reverse()) {
    const reaction = note.reaction;
    if (!reaction || note.clubId !== team.id || note.season > clock.season || !(team.roster.some(p=>p.id===reaction.playerId)?adultAtRecordedSeason(team.roster.find(p=>p.id===reaction.playerId),clock.season,note.season):reaction.adultContactVerified===true)) continue;
    const i = out.findIndex(m => m.channel === 'Texts' && Number(m.date.match(/^Season (\d+)/)?.[1]) <= note.season);
    out.splice(i < 0 ? out.length : i, 0, { id: note.id, channel: 'Texts', sender: reaction.playerName,
      playerId: reaction.playerId, date: `Season ${note.season} · Game ${note.game}`, subject: `Club TV · ${note.opponent}`,
      body: reaction.message, interviewTrust: reaction.change, archived: !team.roster.some(p => p.id === reaction.playerId) });
  }
  return [...youthReviewReferrals(history,team,mode),...recurringMessages(history, team, clock, staffReview?.department), ...roomMessages(history, team), ...out];
}

export function hasReadGMMessage(history: CareerHistory, id: string) {
  return Array.isArray(history.gmCommunications?.read) && history.gmCommunications.read.includes(id);
}

export function readGMMessage(history: CareerHistory, id: string): CareerHistory {
  if (hasReadGMMessage(history, id)) return history;
  const comm = history.gmCommunications ?? {};
  return { ...history, gmCommunications: { ...comm,
    read: [...(Array.isArray(comm.read) ? comm.read : []), id].slice(-120) } };
}

export function replyToGMMessage(history: CareerHistory, team: Team, message: GMMessage, choice: Reply, clock?: GMClock) {
  if (!message.playerId || message.archived || !message.options || !Object.hasOwn(message.options, choice) || history.gmCommunications?.replies?.[message.id]) return null;
  const player = team.roster.find(({ id }) => id === message.playerId);
  if (!privatePlayerContactAllowed(player)||!player) return null;
  const sourceSeason=Number(message.date.match(/^Season (\d+)/)?.[1]);
  if(clock&&!adultAtRecordedSeason(player,clock.season,sourceSeason))return null;
  if(!clock&&!message.adultContactVerified)return null;
  const nature = campPersonality(player);
  const friendly = choice === 'support';
  const trustDelta = friendly ? nature === 'Protects their time off' ? 4 : 1 : nature === 'Protects their time off' ? -3 : 3;
  const moraleDelta = friendly ? nature === 'Protects their time off' ? 2 : 0 : nature === 'Protects their time off' ? -2 : 1;
  const read = readGMMessage(history, message.id);
  const comm = read.gmCommunications ?? {};
  const prior = comm.trust?.[player.id];
  const trust = Number.isFinite(prior) ? prior! : 0;
  const nextTrust = Math.max(-30, Math.min(30, trust + trustDelta));
  const morale = Math.max(1, Math.min(99, player.morale + moraleDelta));
  const body = friendly
    ? nature === 'Protects their time off' ? 'Thanks boss, means a lot. Let’s talk it through before the next camp 🙏' : 'Appreciate it 👊 catch you after practice'
    : nature === 'Protects their time off' ? 'Fair enough. I’ll give you more notice. Would still like a say in the next plan tho' : 'Got it 👍 I’ll let you know straight away if anything changes';
  const result: ReplyRecord = { choice, playerId: player.id, adultContactVerified:true, trustChange: nextTrust - trust, moraleChange: morale - player.morale,
    sentText: message.options[choice],
    ...(clock ? { followUp: { sentAt: { ...clock }, body } } : {}) };
  return { team: { ...team, roster: team.roster.map((p) => p.id === player.id ? { ...p, morale } : p) },
    history: { ...read, gmCommunications: { ...comm, trust: { ...comm.trust, [player.id]: nextTrust },
      replies: { ...comm.replies, [message.id]: result } } } };
}
