import { staffRoleRank } from '../game/staffWages';
import { useCurrency } from './useCurrency';
import { useLayoutEffect, useRef, useState } from 'react';
import { StaffPortrait } from './StaffPortrait';
import { calculateStaffBudget, calculateUsedStaffBudget, type StaffRole } from '../game/staffManagement';
import { candidatesForDepartment, departmentMembers, type StaffDepartment, type StaffNegotiation, type StaffTerms } from '../game/staffDepartment';
import { staffMarketRows, type StaffMarketFilters, type StaffMarketSort } from '../game/staffMarket';
import { staffRatingLabels, staffRoles, type StaffSkill } from '../game/staffRatings';
import { reviewStyles, staffReviewStyle } from '../game/staffTemperament';
import type { Team } from '../types/basketball';
import { StaffOfferPanel } from './StaffOfferPanel';
import '../styles/staff-market.css';

const departments = ['Coaching', 'Scouting', 'Performance', 'Front office', 'Media'] as const;
const skillOptions = Object.entries(staffRatingLabels) as [StaffSkill, string][];
const skillLabel = (key: StaffSkill, label: string) => key === 'scouting' ? 'Scouting ability' : label;

export function StaffMarket({ team, department, employedElsewhere, season, blocked, initialQuery, onHire,onOffer,onConfirm,onWithdraw }: {
  team: Team; department?: StaffDepartment; employedElsewhere?: ReadonlySet<string>; season?:number; blocked?:boolean; initialQuery?:string;
  onHire: (candidateId: string) => void;
  onOffer?:(id:string,terms:StaffTerms)=>void; onConfirm?:(offer:StaffNegotiation)=>void; onWithdraw?:(id:string)=>void;
}) {
  const { exact: money } = useCurrency();
  const [sort, setSort] = useState<StaffMarketSort>('wage');
  const [query, setQuery] = useState(initialQuery ?? '');
  const [area, setArea] = useState<StaffMarketFilters['department']>();
  const [role, setRole] = useState<StaffRole>();
  const [skill, setSkill] = useState<StaffSkill>();
  const [minimum, setMinimum] = useState(70);
  const [hireableOnly, setHireableOnly] = useState(false);
  const [confirmedId, setConfirmedId] = useState<string>();
  const [editor,setEditor] = useState<string>();
  const market = useRef<HTMLElement>(null);
  const returnTo = useRef<string | undefined>(undefined);
  const offer=department?.offer?.season===season&&!department?.offer?.renewal ? department?.offer : undefined;
  const editId=editor??offer?.candidateId;
  const target=editId&&!department?.hires.includes(editId)&&!employedElsewhere?.has(editId)
    ? candidatesForDepartment(department,season).find(row=>row.id===editId):undefined;
  // Closing an offer hands keyboard and controller focus back to the candidate's
  // own row, instead of dropping it and leaving the GM to find their place again.
  useLayoutEffect(() => {
    if (target || !returnTo.current) return;
    const id = returnTo.current;
    returnTo.current = undefined;
    const origin = [...market.current?.querySelectorAll<HTMLButtonElement>('[data-offer-candidate]') ?? []]
      .find(button => button.dataset.offerCandidate === id && !button.disabled);
    origin?.focus();
    origin?.scrollIntoView?.({ block: 'nearest' });
  }, [target]);
  const staff = departmentMembers(department);
  const budget = calculateStaffBudget(team);
  const used = calculateUsedStaffBudget(staff);
  const confirmed = department?.hires.includes(confirmedId ?? '') ? staff.find(({ id }) => id === confirmedId) : undefined;
  const rows = staffMarketRows(team, department, { sort, query, department: area, role, skill, minimum, hireableOnly, employedElsewhere, season });

  return <section className="panel staff-market" aria-label="Staff Recruitment" ref={market}>
    <header className="panel-header">
      <div><p className="eyebrow">{team.name}</p><h3>Staff Recruitment</h3></div>
      <span className="chip">{staff.length}/{budget.maxStaffSlots} posts filled · {money(Math.max(0, budget.annualBudget - used))} remaining</span>
    </header>
    <p className="muted">Staff wages come from your staff budget. Role fit combines several skills; scouting is one skill.</p>
    {confirmed && <p role="status">{confirmed.name} joined as {confirmed.role}.</p>}
    {target&&onOffer&&onConfirm&&<StaffOfferPanel key={target.id} team={team} department={department} season={season} blocked={Boolean(blocked)} candidate={target}
      offer={offer?.candidateId===target.id?offer:undefined} onSubmit={terms=>onOffer(target.id,terms)}
      onConfirm={deal=>{onConfirm(deal);setConfirmedId(target.id);}} onClose={()=>{
        if(offer?.candidateId===target.id)onWithdraw?.(target.id);
        returnTo.current = target.id;
        setEditor(undefined);
      }} />}
    <div className="staff-market-filters">
      <label>Search staff <input type="search" placeholder="Name or role" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label>Department <select aria-label="Department" value={area ?? ''} onChange={(event) => {
        setArea((event.target.value || undefined) as typeof area);
        setRole(undefined);
      }}>
        <option value="">All departments</option>
        {departments.map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <label>Job role <select aria-label="Job role" value={role ?? ''} onChange={(event) => setRole((event.target.value || undefined) as StaffRole | undefined)}>
        <option value="">All roles</option>
        {staffRoles.filter((item) => item !== 'General Manager').map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <label>Sort by <select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as StaffMarketSort)}>
        <option value="wage">Annual wage: cheapest first</option>
        <option value="scouting">Scouting ability: highest first</option>
        <option value="scoutFit">Recruitment scout role fit: highest first</option>
        <option value="primaryFit">Fit for listed role: highest first</option>
        <option value="name">Name: A to Z</option>
        {skillOptions.filter(([key]) => key !== 'scouting').map(([key, label]) =>
          <option key={key} value={key}>{label}: highest first</option>)}
      </select></label>
      <label>Filter by skill <select aria-label="Filter by skill" value={skill ?? ''} onChange={(event) => setSkill((event.target.value || undefined) as StaffSkill | undefined)}>
        <option value="">Any skill</option>
        {skillOptions.map(([key, label]) => <option key={key} value={key}>{skillLabel(key, label)}</option>)}
      </select></label>
      <label>Minimum rating <input type="number" min={0} max={100} step={1} value={minimum} disabled={!skill}
        onChange={(event) => setMinimum(Math.max(0, Math.min(100, Number(event.target.value) || 0)))} /></label>
      <label className="staff-market-check"><input type="checkbox" checked={hireableOnly} onChange={(event) => setHireableOnly(event.target.checked)} /> Can hire now</label>
    </div>
    <p className="staff-market-count muted" aria-live="polite">{rows.length} candidate{rows.length === 1 ? '' : 's'} shown{season ? ` · Season ${season} recruitment pool` : ''}</p>

    {rows.length ? <div className="staff-market-scroll" tabIndex={0} role="region" aria-label="Scrollable staff recruitment comparisons">
      <table className="staff-market-table" aria-label="Available staff candidates">
        <thead><tr>
          <th scope="col">Candidate &amp; duties</th>
          <th scope="col" aria-sort={sort === 'wage' ? 'ascending' : undefined}>Annual demand</th>
          <th scope="col" aria-sort={sort === 'scouting' ? 'descending' : undefined}>Scouting skill</th>
          <th scope="col" aria-sort={sort === 'scoutFit' ? 'descending' : undefined}>Recruitment scout fit</th>
          <th scope="col" aria-sort={sort === 'primaryFit' ? 'descending' : undefined}>Listed role fit</th>
          {sort in staffRatingLabels && sort !== 'scouting' && <th scope="col" aria-sort="descending">{staffRatingLabels[sort as StaffSkill]}</th>}
          {skill && skill !== 'scouting' && skill !== sort && <th scope="col">{staffRatingLabels[skill]}</th>}
          <th scope="col">Availability</th>
        </tr></thead>
        <tbody>{rows.map(({ candidate, ratings, primaryFit, scoutFit, approval }) => {
          const style = staffReviewStyle(candidate.id);
          return <tr key={candidate.id} className={editId === candidate.id ? 'staff-market-selected' : undefined}>
            <td>
              <span className="staff-candidate-id">
                <StaffPortrait member={candidate} />
                <strong>{candidate.name}</strong>
              </span>
              <small>{candidate.role} · {candidate.department}{candidate.age === undefined ? '' : ` · Age ${candidate.age}`}</small>
              <span>{candidate.description}</span>
              <small>{candidate.duties.length ? `Assignable: ${candidate.duties.map((duty) => duty === 'training' ? 'Practice' : 'Lineup').join(' / ')}` : 'Not assignable to practice or lineups'}</small>
              <details><summary>All staff ratings</summary>
                <ul>{skillOptions.map(([key, label]) => <li key={key}>{skillLabel(key, label)}: {ratings[key]}</li>)}</ul>
                <p>{candidate.personality} · {style} review style</p>
                <p>{reviewStyles[style].strength} {reviewStyles[style].tradeoff}</p>
              </details>
            </td>
            <td>{money(candidate.salary)}</td><td>{ratings.scouting}</td><td>{scoutFit}</td><td>{primaryFit} · {staffRoleRank(candidate).rank}</td>
            {sort in staffRatingLabels && sort !== 'scouting' && <td>{ratings[sort as StaffSkill]}</td>}
            {skill && skill !== 'scouting' && skill !== sort && <td>{ratings[skill]}</td>}
            <td>
              <button type="button" className="secondary-action" aria-label={`Hire ${candidate.name}`} disabled={blocked||!approval.canHire}
                onClick={() => { onHire(candidate.id); setConfirmedId(candidate.id); }}>Hire for 1 season</button>{' '}
              {onOffer&&<button type="button" className="secondary-action" aria-label={`Make offer to ${candidate.name}`} data-offer-candidate={candidate.id}
                disabled={blocked||approval.remainingSlots<1} onClick={()=>setEditor(candidate.id)}>Negotiate offer</button>}
              {!approval.canHire && <small className="warning">{approval.remainingSlots === 0 ? 'No open staff posts' : 'Over staff allowance'}</small>}
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div> : <p>No available staff match these filters.</p>}
  </section>;
}
