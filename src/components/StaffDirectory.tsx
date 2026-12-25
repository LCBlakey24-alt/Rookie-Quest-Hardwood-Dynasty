import { useEffect,useMemo,useRef,useState } from 'react';
import { pageWindow } from '../singleScreen';
import { ViewportPages } from './ViewportPages';
import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';
import type { StaffDepartment } from '../game/staffDepartment';
import { directoryStaffRating, worldStaffDirectory, type StaffDirectoryStatus, type StaffDirectoryRow } from '../game/worldStaffDirectory';
import { staffRatings, staffRatingLabels, type StaffSkill } from '../game/staffRatings';
import { staffRoleRank } from '../game/staffWages';
import { useCurrency } from './useCurrency';
import './staff-directory.css';

export function StaffDirectory({team,department,history,season,onRecruit,pageCapacity=0}:{team:Team;department?:StaffDepartment;history:CareerHistory;season:number;onRecruit:()=>void;pageCapacity?:number}) {
 const {exact:money}=useCurrency();
 const [query,setQuery]=useState(''); const [status,setStatus]=useState<StaffDirectoryStatus|'all'>('all');
 const [affordable,setAffordable]=useState(false); const [page,setPage]=useState(0);
 const [profileId,setProfileId]=useState<string>();
 const dialog=useRef<HTMLDialogElement>(null);
 const origin=useRef<HTMLElement|null>(null);
 const bounded=pageCapacity>0;
 const [sort,setSort]=useState<'name'|'wage'|'fit'|'scouting'|'evaluation'>('name');
 const rows=useMemo(()=>worldStaffDirectory(team,department,history,season),[team,department,history,season]);
 const matching=rows.filter(r=>(status==='all'||r.status===status)&&(!affordable||r.canHire)&&[r.member.name,r.member.role,r.club,r.source].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
   .sort((a,b)=>(sort==='name'?0:sort==='wage'?a.member.salary-b.member.salary:directoryStaffRating(b,sort)-directoryStaffRating(a,sort))||a.member.name.localeCompare(b.member.name));
 const size=bounded?pageCapacity*2:10;
 const range=pageWindow(matching.length,page,size);
 const profile=rows.find(row=>row.member.id===profileId);
 useEffect(()=>{if(profileId && dialog.current&&!dialog.current.open)dialog.current.showModal()},[profileId]);
 function openProfile(row:StaffDirectoryRow,control:HTMLElement){origin.current=control;setProfileId(row.member.id)}
 function closeProfile(){setProfileId(undefined);requestAnimationFrame(()=>origin.current?.focus({preventScroll:true}))}
 const summary=(row:StaffDirectoryRow)=><><strong>{row.member.name}</strong><span>{row.member.role} · {row.club??'Free agent'} · {money(row.member.salary)}/year · Fit {directoryStaffRating(row,'fit')} · {staffRoleRank(row.member).rank}</span></>;
 const details=(row:StaffDirectoryRow)=><>
   <p>{row.source}{row.canHire?' · within current allowance':row.status==='available'?' · not currently affordable/eligible':''}</p>
   <div className="staff-directory-ratings">{Object.entries(staffRatings(row.member)).map(([skill,value])=><span key={skill}>{staffRatingLabels[skill as StaffSkill]}: <b>{value}</b></span>)}</div>
   {row.status==='available'&&<button type="button" className="secondary-action" onClick={onRecruit}>Open staff recruitment</button>}
   {row.status==='elsewhere'&&<p>Currently employed; direct club-to-club staff approaches are planned separately.</p>}
 </>;
 return <section className="panel staff-directory" data-paged={bounded || undefined} aria-label="All staff directory">
   <header><h3>All staff directory</h3><p>Search current free staff and known club departments. Opening appointments are labelled; untracked rival career moves are not simulated.</p></header>
   <div className="staff-market-filters">
    <label>Search all staff <input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="Name, role or club"/></label>
    <label>Employment <select value={status} onChange={e=>{setStatus(e.target.value as typeof status);setAffordable(false);setPage(0)}}><option value="all">All staff</option><option value="available">Available staff</option><option value="club">Your club</option><option value="elsewhere">Employed elsewhere</option></select></label>
    <label>Sort directory <select value={sort} onChange={e=>{setSort(e.target.value as typeof sort);setPage(0)}}><option value="name">Name</option><option value="wage">Wage: lowest first</option><option value="fit">Role fit: highest first</option><option value="scouting">Scouting: highest first</option><option value="evaluation">Evaluation: highest first</option></select></label>
    <label><input type="checkbox" checked={affordable} onChange={e=>{setAffordable(e.target.checked);if(e.target.checked)setStatus('available');setPage(0)}}/> Can afford and hire now</label>
   </div>
   <p role="status">{matching.length.toLocaleString()} staff match</p>
   <div className="staff-directory-list">{matching.slice(range.start,range.end).map(row=>bounded?
     <button type="button" key={row.member.id} className="staff-directory-row secondary-action" data-staff-profile={row.member.id} onClick={event=>openProfile(row,event.currentTarget)}>{summary(row)}</button>:
     <details key={row.member.id}><summary>{summary(row)}</summary>{details(row)}</details>)}</div>
   {!matching.length&&<p>No staff match these filters.</p>}
   <ViewportPages label="Staff members" total={matching.length} page={range.page} size={size} onPage={setPage}/>
   {profile&&<dialog className="staff-directory-profile" ref={dialog} aria-label="Staff profile" onCancel={event=>{event.preventDefault();closeProfile()}}>
     <button type="button" className="secondary-action" data-controller-back onClick={closeProfile} autoFocus>Back to staff directory</button>
     <h3>{profile.member.name}</h3>
     <p>{profile.member.role} · {profile.club??'Free agent'} · {money(profile.member.salary)}/year · Fit {directoryStaffRating(profile,'fit')} · {staffRoleRank(profile.member).rank}</p>
     {details(profile)}
   </dialog>}
 </section>;
}
