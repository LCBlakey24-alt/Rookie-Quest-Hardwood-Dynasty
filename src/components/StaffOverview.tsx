import { useState } from 'react';
import { staffRoleRank } from '../game/staffWages';
import { staffOverview } from '../game/staffOverview';
import type { StaffDepartment } from '../game/staffDepartment';
import type { Team } from '../types/basketball';
import { pageWindow } from '../singleScreen';
import { ViewportPages } from './ViewportPages';
import { useCurrency } from './useCurrency';
import './staff-overview.css';

export function StaffOverview({team,department,season,employedElsewhere,pageCapacity,onRecruit,blocked}: {
  team:Team; department?:StaffDepartment; season:number; employedElsewhere?:ReadonlySet<string>;
  pageCapacity:number; onRecruit:(name:string)=>void; blocked?:boolean;
}) {
  const {exact:money}=useCurrency();
  const [tab,setTab]=useState<'Current team'|'Vacant roles'|'Hiring advice'>('Current team');
  const [page,setPage]=useState(0);
  const overview=staffOverview(team,department,season,employedElsewhere);
  const {members,budget,committed,remaining,slots,vacancies,recommendations,adviser}=overview;
  const total=tab==='Current team'?members.length:tab==='Vacant roles'?vacancies.length:recommendations.length;
  const size=pageCapacity>0?pageCapacity:4;
  const range=pageWindow(total,page,size);

  return <section className="panel staff-overview" aria-label="Staff overview">
    <header><h3>{team.name} · Staff overview</h3><p className="muted">Annual wages and shared posts, not reserved slots for each role.</p></header>
    <div className="staff-overview-summary">
      <div><span>Posts filled / limit</span><strong>{members.length}/{budget.maxStaffSlots}</strong></div>
      <div><span>Open posts</span><strong>{slots}</strong></div>
      <div><span>Annual allowance</span><strong>{money(budget.annualBudget)}</strong></div>
      <div><span>Annual commitments</span><strong>{money(committed)}</strong></div>
      <div><span>{remaining<0?'Over allowance':'Available budget'}</span><strong>{money(Math.abs(remaining))}</strong></div>
    </div>
    <nav className="staff-overview-tabs" aria-label="Staff overview sections">
      {(['Current team','Vacant roles','Hiring advice'] as const).map(item=><button key={item} type="button" className={tab===item?'option-button active':'option-button'} aria-pressed={tab===item} onClick={()=>{setTab(item);setPage(0)}}>{item}</button>)}
    </nav>
    <div className="staff-overview-list">
      {tab==='Current team'&&members.slice(range.start,range.end).map(member=><article key={member.id}><strong>{member.name}</strong><span>{member.role} · {staffRoleRank(member).score}/100 {staffRoleRank(member).rank} · {money(member.salary)}/year</span></article>)}
      {tab==='Vacant roles'&&vacancies.slice(range.start,range.end).map(row=><article key={row.role}><strong>{row.role}</strong><span>{row.area} · {row.candidates.length} eligible and affordable at listed wage</span>{row.candidates[0]&&<button type="button" className="secondary-action" disabled={blocked} onClick={()=>onRecruit(row.candidates[0].candidate.name)}>Review candidate</button>}</article>)}
      {tab==='Hiring advice'&&recommendations.slice(range.start,range.end).map(({candidate,primaryFit,uncovered})=><article key={candidate.id}><strong>{candidate.name} · {candidate.role}</strong><span>{money(candidate.salary)}/year · Fit {primaryFit}/100 {staffRoleRank(candidate).rank} · {uncovered?'Uncovered department':'Unfilled role'}</span><button type="button" className="secondary-action" disabled={blocked} onClick={()=>onRecruit(candidate.name)}>Review {candidate.name}</button></article>)}
      {!total&&<p role="status">{tab==='Hiring advice'?'No eligible candidate for a vacant role within the current slots and allowance.':tab==='Vacant roles'?'All supported roles are represented.':'No staff currently employed.'}</p>}
    </div>
    {tab==='Hiring advice'&&<p className="muted staff-overview-note">{adviser?`Budget-based review. Club adviser: ${adviser.name}, ${adviser.role}.`:'Budget-based staffing review.'} Each option is affordable individually at its listed wage, not as a combined package. Terms still need agreement.</p>}
    <ViewportPages label="Overview entries" total={total} page={range.page} size={size} onPage={setPage}/>
  </section>;
}
