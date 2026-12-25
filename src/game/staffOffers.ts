import { candidatesForDepartment, departmentMembers, employedStaffCandidates, expireStaffContracts, normaliseDepartment, staffTermsValid,
  type StaffCandidate, type StaffDepartment, type StaffNegotiation, type StaffTerms } from './staffDepartment';
import { calculateStaffBudget, canHireStaffMember } from './staffManagement';
import { staffOpeningDemand } from './staffWages';
import { roleFit, roleInterest, staffRatings, staffRoleProfiles } from './staffRatings';
import type { Team } from '../types/basketball';

export function offerLike(candidate:StaffCandidate,terms:StaffTerms,market?:{team:Team;renewal?:true}) {
  const fit=roleFit(candidate,terms.role).score;
  const interest=roleInterest(candidate,terms.role);
  const sameRole=candidate.role===terms.role;
  const sameArea=candidate.department===staffRoleProfiles[terms.role].department;
  const conservative=candidate.personality==='Conservative';
  const ratings=staffRatings(candidate);
  const qualification=terms.role==='Physio'?ratings.medical>=70
    : terms.role.includes('Scout')?ratings.scouting>=64 : fit>=60;
  const openness=interest.flexibility+(sameArea?12:-12)+Math.round((fit-65)*1.25);
  if (!sameRole&&(!qualification||openness<33)) return {reply:'Declined' as const,
    reason:!qualification?'I don’t have the specialist skills for that job.':'I want to keep working in my current profession.'};
  const minYears=!sameRole&&!sameArea&&conservative?2:1;
  const years=Math.max(terms.years,minYears);
  const wageFor=(length:number)=>{
    const move=!sameRole&& !sameArea ? 900+Math.max(0,50-interest.flexibility)*80 : !sameRole ? 400 : 0;
    const fitCredit=!sameRole&&fit>=78 ? 1250 : 0;
    const security=length>=2?(conservative?1000:350):0;
    const winNow=length===3&&candidate.personality==='Win Now'?1000:0;
    const quoted=market?staffOpeningDemand(candidate,market.team,terms.role):candidate.salary;
    const starting=market?.renewal?Math.max(quoted,Math.ceil(candidate.salary*.94/250)*250):quoted;
    const floor=starting+move-fitCredit-security+winNow;
    return Math.min(250000,Math.max(10000,sameRole&&length===1?starting:Math.ceil(floor/250)*250));
  };
  if (terms.years>=minYears&&terms.salary>=wageFor(terms.years)) return {reply:'Accepted' as const,
    reason:sameRole?'I’m happy with your terms.':'I’m ready to take on the new role.'};
  if (terms.salary<wageFor(years)*.68) return {reply:'Declined' as const,reason:'The wage is too far below what I would accept.'};
  return {reply:'Counter' as const,counter:{role:terms.role,salary:Math.max(terms.salary,wageFor(years)),years},
    reason:terms.years<minYears?'I’d need at least two seasons guaranteed to switch departments.':'I’m interested, but I’d need a higher annual wage.'};
}

type Context = { team:Team; department?:StaffDepartment; season:number; employedElsewhere?:ReadonlySet<string>; renewal?:true };
function candidateAtMarket(ctx:Context,id:string) {
  return ctx.employedElsewhere?.has(id)||ctx.department?.hires.includes(id) ? undefined :
    candidatesForDepartment(ctx.department,ctx.season).find(row=>row.id===id);
}
export function staffRenewalCandidate(department:StaffDepartment|undefined,id:string,startSeason:number) {
  if (department?.contracts?.[id]?.endsAfter!==startSeason-1 || department?.renewals?.[id]) return undefined;
  const source=candidatesForDepartment(department,startSeason).find(row=>row.id===id);
  if (source && 'age' in source && typeof source.age==='number' && source.age>=66) return undefined;
  return employedStaffCandidates(department).find(row=>row.id===id);
}
function targetFor(ctx:Context,id:string) {
  if (ctx.employedElsewhere?.has(id)) return undefined;
  return ctx.renewal ? staffRenewalCandidate(ctx.department,id,ctx.season) : candidateAtMarket(ctx,id);
}
export function staffOfferApproval(team:Team,department:StaffDepartment|undefined,candidate:StaffCandidate,terms:StaffTerms,
    startSeason?:number,renewal?:true) {
  if (!staffTermsValid(terms)) return { ok:false, reason:'Enter a valid wage and a one- to three-season term.' };
  if (typeof candidate.age === 'number' && candidate.age + terms.years > 67)
    return { ok:false, reason:'This term would extend beyond the staff member’s retirement.' };
  const budget=calculateStaffBudget(team);
  const proposal={...candidate,salary:terms.salary};
  const approvals=Array.from({length:startSeason===undefined?1:terms.years},(_,offset)=>{
    const projected=startSeason===undefined?department:expireStaffContracts(department,startSeason+offset).department;
    return canHireStaffMember(departmentMembers(projected).filter(member=>!renewal||member.id!==candidate.id),proposal,budget);
  });
  const approval=approvals.find(row=>!row.canHire)??approvals[0];
  const active=renewal?approval:canHireStaffMember(departmentMembers(department),proposal,budget);
  return {ok:approval.canHire&&active.canHire,reason:approval.canHire&&active.canHire?'Within the annual staff allowance.':
    Math.min(approval.remainingSlots,active.remainingSlots)<1?'No staff posts are open.':'This wage exceeds the staff allowance.'};
}

export function submitStaffOffer(ctx:Context,candidateId:string,terms:StaffTerms):StaffDepartment|undefined {
  const candidate=targetFor(ctx,candidateId);
  if (!candidate||!staffTermsValid(terms)||!Number.isSafeInteger(ctx.season)||ctx.season<1||ctx.season+terms.years>7000||
    !staffOfferApproval(ctx.team,ctx.department,candidate,terms,ctx.season,ctx.renewal).ok) return undefined;
  const offer:StaffNegotiation={candidateId,season:ctx.season,terms,...offerLike(candidate,terms,ctx),wageModel:'role-demand-v1',...(ctx.renewal?{renewal:true}:{})};
  return normaliseDepartment({...ctx.department,hires:ctx.department?.hires??[],offer});
}

export function confirmStaffOffer(ctx:Context, expected:StaffNegotiation):StaffDepartment|undefined {
  const offer=ctx.department?.offer;
  if (!offer||offer!==expected||offer.season!==ctx.season||offer.renewal!==ctx.renewal||offer.reply==='Declined') return undefined;
  const terms=offer.reply==='Counter'?offer.counter:offer.terms;
  const target=targetFor(ctx,offer.candidateId);
  if (!target||!staffTermsValid(terms)||!staffOfferApproval(ctx.team,ctx.department,target,terms,ctx.season,ctx.renewal).ok||
    offerLike(target,terms,offer.wageModel?ctx:undefined).reply!=='Accepted') return undefined;
  const contract={role:terms.role,salary:terms.salary,startsIn:ctx.season,endsAfter:ctx.season+terms.years-1};
  return ctx.renewal
    ? normaliseDepartment({...ctx.department,hires:ctx.department?.hires??[],offer:undefined,
      renewals:{...ctx.department?.renewals,[target.id]:contract}})
    : normaliseDepartment({...ctx.department,hires:[...(ctx.department?.hires??[]),target.id],offer:undefined,
      contracts:{...ctx.department?.contracts,[target.id]:contract}});
}
