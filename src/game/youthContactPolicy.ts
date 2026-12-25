import type { Player,Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import type { GMClock,GMMessage } from './gmCommunications';
import { clockLabel,type CalendarMode } from './managerRoutine';

export const YOUTH_CONTACT_NOTICE='Private player messages and one-to-one contact are unavailable for under-18 players or unverified ages. Use a guardian or designated approved youth-coach review through the club office.';
export const youthReviewTopics={development:'Development review',wellbeing:'Wellbeing review'} as const;
export type YouthReviewTopic=keyof typeof youthReviewTopics;
export type YouthReviewReferral={version:1;id:string;clubId:string;playerId:string;playerName:string;topic:YouthReviewTopic;requestedAt:GMClock;status:'awaiting supervised review'};
export function privatePlayerContactAllowed(player:Pick<Player,'age'>|undefined){
 return !!player&&Number.isInteger(player.age)&&player.age>=18&&player.age<=120;
}
/** Career aging is one year per rolled season. Unknown historical age is not
 * proof; a previously protected thread stays out of the phone when they turn 18. */
export function adultAtRecordedSeason(player:Pick<Player,'age'>|undefined,now:number,then:number){
 return privatePlayerContactAllowed(player)&&Number.isSafeInteger(now)&&Number.isSafeInteger(then)&&then>=1&&now>=then&&player!.age-(now-then)>=18;
}
/** A neutral internal referral only: no contact details, guardian identity,
 * automatic private message, fabricated approval or youth response. */
export function requestYouthReview(history:CareerHistory,team:Team,clock:GMClock,id:string,topic:YouthReviewTopic):CareerHistory|null{
 const player=team.roster.find(p=>p.id===id);
 if(!player||privatePlayerContactAllowed(player)||!Object.hasOwn(youthReviewTopics,topic)||!Number.isSafeInteger(clock.season)||clock.season<1||
  !Number.isSafeInteger(clock.day)||clock.day<0||!Number.isSafeInteger(clock.clubGamesPlayed)||clock.clubGamesPlayed<0)return null;
 const comm=history.gmCommunications??{},records=Array.isArray(comm.youthReviewReferrals)?comm.youthReviewReferrals:[];
 const key='youth-review:'+team.id+':'+clock.season+':'+id+':'+topic;
 if(records.some(r=>r?.id===key))return null;
 const row:YouthReviewReferral={version:1,id:key,clubId:team.id,playerId:id,playerName:player.name,topic,requestedAt:{...clock},status:'awaiting supervised review'};
 return {...history,gmCommunications:{...comm,youthReviewReferrals:[row,...records].slice(0,120)}};
}
export function youthReviewReferrals(history:CareerHistory,team:Team,mode:CalendarMode):GMMessage[]{
 const records=history.gmCommunications?.youthReviewReferrals;
 return (Array.isArray(records)?records:[]).filter(r=>r?.version===1&&r.clubId===team.id&&r.status==='awaiting supervised review'&&
  Object.hasOwn(youthReviewTopics,r.topic)&&typeof r.playerName==='string'&&typeof r.id==='string'&&Number.isSafeInteger(r.requestedAt?.season)&&Number.isSafeInteger(r.requestedAt?.day)&&Number.isSafeInteger(r.requestedAt?.clubGamesPlayed)).map(r=>({
   id:r.id,channel:'Email',sender:'Club safeguarding office',date:clockLabel(r.requestedAt,mode),
   subject:youthReviewTopics[r.topic]+' · '+r.playerName,quiet:true,
   body:'Referral recorded. Arrange a supervised '+(r.topic==='development'?'basketball development':'wellbeing')+' review with a parent/guardian or designated approved youth coach through the club office. No private contact or approval has been made. Status: awaiting supervised review.'
  }));
}
