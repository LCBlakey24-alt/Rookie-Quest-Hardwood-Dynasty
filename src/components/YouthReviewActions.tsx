import { YOUTH_CONTACT_NOTICE,youthReviewTopics,type YouthReviewTopic } from '../game/youthContactPolicy';
import type { CareerHistory } from '../types/careerSave';
export function YouthReviewActions({history,playerId,clubId,season,onReview}:{history:CareerHistory;playerId:string;clubId:string;season:number;onReview?:(topic:YouthReviewTopic)=>void}){
 const stored=history.gmCommunications?.youthReviewReferrals;const records=Array.isArray(stored)?stored:[];
 return <section aria-label="Protected youth contact">
   <p>{YOUTH_CONTACT_NOTICE}</p>
   <div className="gm-chat-choices">{(Object.keys(youthReviewTopics) as YouthReviewTopic[]).map(topic=>{
    const filed=records.some(r=>r?.clubId===clubId&&r.playerId===playerId&&r.requestedAt?.season===season&&r.topic===topic);
    return <button type="button" key={topic} disabled={filed||!onReview} onClick={()=>onReview?.(topic)}>{filed?youthReviewTopics[topic]+' requested':'Request '+youthReviewTopics[topic].toLowerCase()}</button>;
   })}</div>
   <p className="gm-phone-muted">Internal referral only. No private message is sent.</p>
 </section>;
}
