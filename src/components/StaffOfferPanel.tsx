import { useCurrency } from './useCurrency';
import { WageInput } from './WageInput';
import { useEffect, useRef, useState } from 'react';
import { StaffPortrait } from './StaffPortrait';
import { hiringRoles, type HiringRole, type StaffCandidate, type StaffDepartment, type StaffNegotiation, type StaffTerms } from '../game/staffDepartment';
import { staffOpeningDemand,staffRoleRank } from '../game/staffWages';
import { staffOfferApproval } from '../game/staffOffers';
import { roleFit, roleInterest } from '../game/staffRatings';
import type { Team } from '../types/basketball';

const contractYears = (n:number)=>n===1?'1 season':`${n} seasons`;

export function StaffOfferPanel({ team, department, candidate, offer, season, renewal, blocked, onSubmit,onConfirm,onClose }: {
  team:Team; department?:StaffDepartment; candidate:StaffCandidate; offer?:StaffNegotiation; season?:number; renewal?:true; blocked:boolean;
  onSubmit:(terms:StaffTerms)=>void; onConfirm:(offer:StaffNegotiation)=>void; onClose:()=>void;
}) {
  const { exact: money } = useCurrency();
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>heading.current?.focus(),[]);
  const [role,setRole]=useState<HiringRole>(offer?.terms.role??candidate.role as HiringRole);
  const [salary,setSalary]=useState(offer?.terms.salary??(season===undefined?candidate.salary:renewal?Math.max(candidate.salary,staffOpeningDemand(candidate,team)):staffOpeningDemand(candidate,team)));
  const [length,setLength]=useState(offer?.terms.years??1);
  const terms={role,salary,years:length};
  const approval=staffOfferApproval(team,department,candidate,terms,season,renewal);
  const replyTerms=offer?.reply==='Counter'?offer.counter:offer?.reply==='Accepted'?offer.terms:undefined;
  const replyApproval=replyTerms && staffOfferApproval(team,department,candidate,replyTerms,season,renewal);
  const interest=roleInterest(candidate,role);
  return <article className="panel staff-offer" aria-label="Staff contract offer">
    <h4 ref={heading} tabIndex={-1} className="staff-offer-heading">
      <StaffPortrait member={candidate} team={renewal ? team : undefined} />
      {renewal?'Renew contract:':'Offer a contract:'} {candidate.name}</h4>
    <p>{renewal?'Current job:':'Listed job:'} {candidate.role} · {money(renewal||season===undefined?candidate.salary:staffOpeningDemand(candidate,team))} a year.{season && ` The term starts in Season ${season}.`}</p>
    <div className="staff-market-filters">
      <label>Offered job <select aria-label="Offered job" value={role} onChange={e=>setRole(e.target.value as HiringRole)}>
        {hiringRoles.map(item=><option key={item}>{item}</option>)}</select></label>
      <WageInput label="Offered annual wage" minimum={10000} maximum={250000} step={1}
        value={salary} onChange={setSalary} />
      <label>Contract term <select aria-label="Contract term" value={length} onChange={e=>setLength(Number(e.target.value))}>
        {[1,2,3].map(item=><option value={item} key={item}>{contractYears(item)}</option>)}</select></label>
    </div>
    <p><strong>{roleFit(candidate,role).score}/100 fit · {staffRoleRank(candidate,role).rank}</strong> · {interest.level}. {interest.reason}</p>
    {season!==undefined&&<p className="muted">Indicative opening demand for this job: {money(staffOpeningDemand(candidate,team,role))}/year before term and role-change negotiations. Your offered terms remain your choice.</p>}
    {!approval.ok && <p className="warning">{approval.reason}</p>}
    <div className="action-row">
      <button type="button" className="primary-action" disabled={blocked||!approval.ok} onClick={()=>onSubmit(terms)}>Submit staff offer</button>
      <button type="button" className="secondary-action" disabled={blocked} onClick={onClose}>{offer?'Withdraw staff offer':'Close offer'}</button>
    </div>
    {offer&&<div className="assistant-note" role="status">
      <strong>{candidate.name}: {offer.reply}</strong>
      <span>{offer.reason}</span>
      {replyTerms&&<>
        <span>{replyTerms.role} · {money(replyTerms.salary)}/year · {contractYears(replyTerms.years)}</span>
        {replyApproval&&!replyApproval.ok&&<span className="warning">{replyApproval.reason}</span>}
        <button type="button" className="secondary-action" disabled={blocked||!replyApproval?.ok} onClick={()=>onConfirm(offer)}>
          {renewal?(offer.reply==='Counter'?'Accept counteroffer and renew':'Confirm renewal'):(offer.reply==='Counter'?'Accept counteroffer and hire':'Confirm staff hire')}
        </button>
      </>}
    </div>}
  </article>;
}
