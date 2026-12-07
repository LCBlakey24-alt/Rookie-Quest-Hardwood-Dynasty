import { useState } from 'react';
import { calculateStaffBudget, calculateUsedStaffBudget, type StaffRole } from '../game/staffManagement';
import { departmentMembers, type StaffDepartment } from '../game/staffDepartment';
import { staffMarketRows, type StaffMarketFilters, type StaffMarketSort } from '../game/staffMarket';
import { staffRatingLabels, staffRoles, type StaffSkill } from '../game/staffRatings';
import { reviewStyles, staffReviewStyle } from '../game/staffTemperament';
import type { Team } from '../types/basketball';
import '../styles/staff-market.css';

const departments = ['Coaching', 'Scouting', 'Performance', 'Front office'] as const;
const skillOptions = Object.entries(staffRatingLabels) as [StaffSkill, string][];
const skillLabel = (key: StaffSkill, label: string) => key === 'scouting' ? 'Scouting ability' : label;
const money = (value: number) => `£${value.toLocaleString('en-GB')}`;

export function StaffMarket({ team, department, employedElsewhere, onHire }: {
  team: Team; department?: StaffDepartment; employedElsewhere?: ReadonlySet<string>; onHire: (candidateId: string) => void;
}) {
  const [sort, setSort] = useState<StaffMarketSort>('wage');
  const [query, setQuery] = useState('');
  const [area, setArea] = useState<StaffMarketFilters['department']>();
  const [role, setRole] = useState<StaffRole>();
  const [skill, setSkill] = useState<StaffSkill>();
  const [minimum, setMinimum] = useState(70);
  const [hireableOnly, setHireableOnly] = useState(false);
  const [confirmedId, setConfirmedId] = useState<string>();
  const staff = departmentMembers(department);
  const budget = calculateStaffBudget(team);
  const used = calculateUsedStaffBudget(staff);
  const confirmed = staff.find(({ id }) => id === confirmedId);
  const rows = staffMarketRows(team, department, { sort, query, department: area, role, skill, minimum, hireableOnly, employedElsewhere });

  return <section className="panel staff-market" aria-label="Staff Recruitment">
    <header className="panel-header">
      <div><p className="eyebrow">{team.name}</p><h3>Staff Recruitment</h3></div>
      <span className="chip">{staff.length}/{budget.maxStaffSlots} posts filled · {money(Math.max(0, budget.annualBudget - used))} remaining</span>
    </header>
    <p className="muted">Hire for the candidate’s listed job. Annual wages count against the separate staff allowance, not club cash.</p>
    {confirmed && <p role="status">{confirmed.name} joined as {confirmed.role}.</p>}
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
    <p className="muted" aria-live="polite">{rows.length} candidate{rows.length === 1 ? '' : 's'} shown</p>

    {rows.length ? <div className="staff-market-scroll">
      <table className="staff-market-table" aria-label="Available staff candidates">
        <thead><tr>
          <th scope="col">Candidate &amp; duties</th>
          <th scope="col" aria-sort={sort === 'wage' ? 'ascending' : undefined}>Annual wage</th>
          <th scope="col" aria-sort={sort === 'scouting' ? 'descending' : undefined}>Scouting</th>
          <th scope="col" aria-sort={sort === 'scoutFit' ? 'descending' : undefined}>Scout fit</th>
          <th scope="col" aria-sort={sort === 'primaryFit' ? 'descending' : undefined}>Role fit</th>
          {sort in staffRatingLabels && sort !== 'scouting' && <th scope="col" aria-sort="descending">{staffRatingLabels[sort as StaffSkill]}</th>}
          {skill && skill !== 'scouting' && skill !== sort && <th scope="col">{staffRatingLabels[skill]}</th>}
          <th scope="col">Availability</th>
        </tr></thead>
        <tbody>{rows.map(({ candidate, ratings, primaryFit, scoutFit, approval }) => {
          const style = staffReviewStyle(candidate.id);
          return <tr key={candidate.id}>
            <td>
              <strong>{candidate.name}</strong>
              <small>{candidate.role} · {candidate.department}</small>
              <span>{candidate.description}</span>
              <small>{candidate.duties.length ? `Assignable: ${candidate.duties.map((duty) => duty === 'training' ? 'Practice' : 'Lineup').join(' / ')}` : 'Not assignable to practice or lineups'}</small>
              <details><summary>All staff ratings</summary>
                <ul>{skillOptions.map(([key, label]) => <li key={key}>{skillLabel(key, label)}: {ratings[key]}</li>)}</ul>
                <p>{candidate.personality} · {style} review style</p>
                <p>{reviewStyles[style].strength} {reviewStyles[style].tradeoff}</p>
              </details>
            </td>
            <td>{money(candidate.salary)}</td><td>{ratings.scouting}</td><td>{scoutFit}</td><td>{primaryFit}</td>
            {sort in staffRatingLabels && sort !== 'scouting' && <td>{ratings[sort as StaffSkill]}</td>}
            {skill && skill !== 'scouting' && skill !== sort && <td>{ratings[skill]}</td>}
            <td>
              <button type="button" className="secondary-action" aria-label={`Hire ${candidate.name}`} disabled={!approval.canHire}
                onClick={() => { onHire(candidate.id); setConfirmedId(candidate.id); }}>Hire</button>
              {!approval.canHire && <small className="warning">{approval.remainingSlots === 0 ? 'No open staff posts' : 'Over staff allowance'}</small>}
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div> : <p>No available staff match these filters.</p>}
  </section>;
}
