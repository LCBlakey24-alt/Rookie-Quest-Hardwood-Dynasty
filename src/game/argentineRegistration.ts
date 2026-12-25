/** Private, opt-in prototype of the AdC men's 2026/27 registration decision.
 * No calendar, nationality, cohort or registration approval is inferred. */
export const ADC_2026_27_SOURCE='https://webadc.gesdeportiva.es/lfb/noticia/52356/asamblea-general-ordinaria-se-confirmo-el-formato-de-competencia-de-la-temporada-2026-27';
export type ArgentineRegistrationReason='ordinary'|'medical'|'minor'|'own-u21'|'international-only-loan';
export type ArgentineRegistrationKind='replacement'|'own-registration'|'international-loan-out'|'international-loan-return';
export type ArgentineRegistrationProof={
  id:string; playerId:string; clubId:string; sourceClubId:string; sourceLeague:string;
  nationalStatus:'national'|'non-national'; birthYear:number; ownRegistered:boolean;
  kind:ArgentineRegistrationKind; reason:ArgentineRegistrationReason;
  approvedDay:string; authorityRef:string; replacedPlayerId?:string;
  medicalApprovalRef?:string; internationalCompetitionRef?:string;
};
export type ArgentineRegistrationReceipt={proof:ArgentineRegistrationProof; counted:boolean; late:boolean};
export type ArgentineRegistrationSeason={
  version:1; gameSeason:number; competition:'APL'|'Argentine second tier';
  officialSeason:'2026/27'; calendarAuthorityRef:string;
  dayOne:string; generalDeadline:string; regularSeasonEnd:string;
  reservedLateClubs:string[]; approvals:ArgentineRegistrationProof[];
  receipts:ArgentineRegistrationReceipt[];
};
type Decision={ok:true;counted:boolean;late:boolean}|{ok:false;reason:string};
const deny=(reason:string):Decision=>({ok:false,reason});
const date=(v:unknown)=>{
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return undefined;
  const n=Date.parse(v+'T00:00:00Z');
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:undefined;
};
const DAY=86400000;
export function argentineCohort(year:number):'senior'|'senior-u21'|'minor'|'unknown'{
  if(!Number.isInteger(year)||year<1900)return 'unknown';
  if(year===2005||year===2006)return 'senior-u21';
  if(year<=2004)return 'senior';
  if(year>=2007&&year<=2011)return 'minor';
  return 'unknown';
}
function validPolicy(s:ArgentineRegistrationSeason){
  const start=date(s.dayOne),deadline=date(s.generalDeadline),end=date(s.regularSeasonEnd);
  return s.version===1&&s.officialSeason==='2026/27'&&Number.isInteger(s.gameSeason)&&s.gameSeason>0&&
   (s.competition==='APL'||s.competition==='Argentine second tier')&&Boolean(s.calendarAuthorityRef?.trim())&&
   start!==undefined&&deadline!==undefined&&end!==undefined&&start<=deadline&&deadline<end&&
   s.dayOne.startsWith('2026-')&&s.regularSeasonEnd.startsWith('2027-')&&Array.isArray(s.reservedLateClubs)&&
   Array.isArray(s.approvals)&&Array.isArray(s.receipts);
}
export function argentineOfficialDay(s:ArgentineRegistrationSeason,clock:{season:number;day:number}){
  if(!validPolicy(s)||clock.season!==s.gameSeason||!Number.isSafeInteger(clock.day)||clock.day<1||clock.day>370)return undefined;
  return new Date(date(s.dayOne)!+(clock.day-1)*DAY).toISOString().slice(0,10);
}
/** Applies only the published rules. Ambiguous late medical/non-own registrations
 * fail closed; a late national from the same tier requires further clarification. */
export function argentineRegistrationDecision(s:ArgentineRegistrationSeason,p:ArgentineRegistrationProof,today:string):Decision{
  if(!validPolicy(s)||date(today)===undefined)return deny('Official registration calendar is not verified.');
  if(!p?.id||!p.clubId||!p.playerId||!p.sourceClubId||!p.sourceLeague||!p.authorityRef?.trim()||
   p.approvedDay!==today||!['national','non-national'].includes(p.nationalStatus)||typeof p.ownRegistered!=='boolean')
   return deny('Registration proof is missing or does not match the official date.');
  if(s.receipts.some(r=>r.proof.id===p.id))return deny('Registration approval already used.');
  const cohort=argentineCohort(p.birthYear);
  if(cohort==='unknown')return deny('Birth cohort has not been verified.');
  if(today<s.dayOne||today>s.regularSeasonEnd)return deny('Outside official regular season.');
  const late=today>s.generalDeadline;
  const international=p.reason==='international-only-loan';
  const validKinds=['replacement','own-registration','international-loan-out','international-loan-return'];
  if(!validKinds.includes(p.kind)||!['ordinary','medical','minor','own-u21','international-only-loan'].includes(p.reason))
    return deny('Unsupported registration purpose.');
  if(international){
    if(!p.internationalCompetitionRef?.trim()||!p.ownRegistered||
      (p.kind!=='international-loan-out'&&p.kind!=='international-loan-return'))
      return deny('International-only temporary loan must be explicitly certified.');
  }else if(p.kind==='international-loan-out'||p.kind==='international-loan-return')return deny('International-only certification is required.');
  if(p.reason==='medical'&&(!p.medicalApprovalRef?.trim()||p.kind!=='replacement'))return deny('Medical replacement approval required.');
  if(p.reason==='minor'&&cohort!=='minor')return deny('Minor exemption requires the verified 2007–2011 cohort.');
  if(p.reason==='own-u21'&&(!p.ownRegistered||cohort!=='senior-u21'||p.kind!=='own-registration'))return deny('Own registered U21 proof is required.');
  if(p.kind==='own-registration'&&p.reason!=='own-u21'&&p.reason!=='minor')return deny('Own registration proof does not establish an exemption.');
  if(p.kind==='replacement'&&(!p.replacedPlayerId||p.replacedPlayerId===p.playerId))return deny('A specific outgoing registration must be verified.');
  if(p.kind==='replacement'&&s.receipts.some(r=>r.proof.clubId===p.clubId&&r.proof.replacedPlayerId===p.replacedPlayerId))
   return deny('Outgoing registration already replaced.');
  const sameTierNational=p.kind==='replacement'&&p.nationalStatus==='national'&&p.sourceLeague===s.competition&&p.sourceClubId!==p.clubId;
  const remaining=(date(s.generalDeadline)!-date(today)!)/DAY;
  const embargo=s.competition==='APL'?30:15;
  if(sameTierNational&&remaining>=0&&remaining<=embargo)return deny('Domestic same-tier national recruitment restriction.');
  if(late&&sameTierNational)return deny('Late same-tier national recruitment requires additional official clarification.');
  if(late&&p.reason==='medical')return deny('Late medical replacement needs additional official clarification.');
  const counted=p.reason==='ordinary';
  const used=s.receipts.filter(r=>r.proof.clubId===p.clubId&&r.counted);
  if(counted&&used.length>=3)return deny('Three counted replacements have been used.');
  if(late&&counted&&(!s.reservedLateClubs.includes(p.clubId)||used.some(r=>r.late)))
   return deny('No unused late replacement reservation.');
  return {ok:true,counted,late};
}
/** Pure immutable commit, executed only within the real transfer settlement. */
export function applyArgentineRegistration(s:ArgentineRegistrationSeason,p:ArgentineRegistrationProof,today:string){
  if(!validPolicy(s))return {decision:deny('Official registration calendar is not verified.'),season:s};
  const approved=s.approvals.filter(a=>a.id===p.id);
  if(approved.length!==1||JSON.stringify(approved[0])!==JSON.stringify(p))return {decision:deny('Unique matching registration approval required.'),season:s};
  const decision=argentineRegistrationDecision(s,p,today);
  if(!decision.ok)return {decision,season:s};
  return {decision,season:{...s,approvals:s.approvals.filter(a=>a.id!==p.id),
   receipts:[...s.receipts,{proof:{...p},counted:decision.counted,late:decision.late}]}};
}
/** The ordinary domestic transfer engine has no international-only competition
 * loan, medical replacement transaction, or youth return evidence. Never let
 * those special approvals silently bypass the ordinary transfer gate. */
export function argentineTransferApproval(s:ArgentineRegistrationSeason,clock:{season:number;day:number},move:{playerId:string;clubId:string;sourceClubId:string;sourceLeague:string;kind:'permanent'|'loan'}):{reason:string}|{proof:ArgentineRegistrationProof;today:string}{
  if(s.competition!=='APL')return {reason:'The verified policy does not match the Argentine Premier League.'};
  const today=argentineOfficialDay(s,clock);
  if(!today)return {reason:'Official Argentine registration calendar missing.'};
  if(move.kind!=='permanent')return {reason:'Verified ordinary permanent replacement is the only integrated Argentine registration path.'};
  const candidates=s.approvals.filter(p=>p.playerId===move.playerId&&p.clubId===move.clubId&&p.sourceClubId===move.sourceClubId&&p.sourceLeague===move.sourceLeague&&
   p.approvedDay===today&&p.kind==='replacement'&&p.reason==='ordinary');
  if(candidates.length!==1)return {reason:'Unique official Argentine replacement approval required.'};
  const proof=candidates[0],decision=argentineRegistrationDecision(s,proof,today);
  return decision.ok?{proof,today}:{reason:decision.reason};
}
