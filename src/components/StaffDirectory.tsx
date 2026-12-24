import { useMemo, useState } from 'react';
import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';
import type { StaffDepartment } from '../game/staffDepartment';
import { directoryStaffRating, worldStaffDirectory, type StaffDirectoryStatus } from '../game/worldStaffDirectory';
import { staffRatings, staffRatingLabels, type StaffSkill } from '../game/staffRatings';
import { useCurrency } from './useCurrency';
import './staff-directory.css';

export function StaffDirectory({team,department,history,season,onRecruit}:{team:Team;department?:StaffDepartment;history:CareerHistory;season:number;onRecruit:()=>void}) {
 const {exact:money}=useCurrency();
 const [query,setQuery]=useState(''); const [status,setStatus]=useState<StaffDirectoryStatus|'all'>('all');
 const [affordable,setAffordable]=useState(false); const [page,setPage]=useState(0);
 const [sort,setSort]=useState<'name'|'wage'|'fit'|'scouting'|'evaluation'>('name');
 const rows=useMemo(()=>worldStaffDirectory(team,department,history,season),[team,department,history,season]);
 const matching=rows.filter(r=>(status==='all'||r.status===status)&&(!affordable||r.canHire)&&[r.member.name,r.member.role,r.club,r.source].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
   .sort((a,b)=>(sort==='name'?0:sort==='wage'?a.member.salary-b.member.salary:directoryStaffRating(b,sort)-directoryStaffRating(a,sort))||a.member.name.localeCompare(b.member.name));
 const size=10; const pages=Math.max(1,Math.ceil(matching.length/size)); const current=Math.min(page,pages-1);
 return <section className="panel staff-directory" aria-label="All staff directory">
   <header><h3>All staff directory</h3><p>Search current free staff and known club departments. Opening appointments are labelled; untracked rival career moves are not simulated.</p></header>
   <div className="staff-market-filters">
    <label>Search all staff <input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="Name, role or club"/></label>
    <label>Employment <select value={status} onChange={e=>{setStatus(e.target.value as typeof status);setAffordable(false);setPage(0)}}><option value="all">All staff</option><option value="available">Available staff</option><option value="club">Your club</option><option value="elsewhere">Employed elsewhere</option></select></label>
    <label>Sort directory <select value={sort} onChange={e=>{setSort(e.target.value as typeof sort);setPage(0)}}><option value="name">Name</option><option value="wage">Wage: lowest first</option><option value="fit">Role fit: highest first</option><option value="scouting">Scouting: highest first</option><option value="evaluation">Evaluation: highest first</option></select></label>
    <label><input type="checkbox" checked={affordable} onChange={e=>{setAffordable(e.target.checked);if(e.target.checked)setStatus('available');setPage(0)}}/> Can afford and hire now</label>
   </div>
   <p role="status">{matching.length.toLocaleString()} staff · Page {current+1} of {pages}</p>
   <div className="staff-directory-list">{matching.slice(current*size,(current+1)*size).map(r=><details key={r.member.id}>
       <summary><strong>{r.member.name}</strong> · {r.member.role} · {r.club??'Free agent'} · {money(r.member.salary)}/year · Fit {directoryStaffRating(r,'fit')}</summary>
       <p>{r.source}{r.canHire?' · within current allowance':r.status==='available'?' · not currently affordable/eligible':''}</p>
       <div className="staff-directory-ratings">{Object.entries(staffRatings(r.member)).map(([skill,value])=><span key={skill}>{staffRatingLabels[skill as StaffSkill]}: {value}</span>)}</div>
       {r.status==='available'&&<button type="button" className="secondary-action" onClick={onRecruit}>Open staff recruitment</button>}
       {r.status==='elsewhere'&&<p>Currently employed; direct club-to-club staff approaches are planned separately.</p>}
   </details>)}</div>
   <div className="action-row"><button type="button" className="secondary-action" disabled={current===0} onClick={()=>setPage(current-1)}>Previous page</button><button type="button" className="secondary-action" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Next page</button></div>
 </section>;
}
