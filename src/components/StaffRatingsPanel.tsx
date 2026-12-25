import { staffRoleRank } from '../game/staffWages';
import { useCurrency } from './useCurrency';
import { useState } from 'react';
import { roleFit, roleInterest, staffRatingGroups, staffRatingLabels, staffRatings, staffRoles, type StaffSkill } from '../game/staffRatings';
import type { StaffMember, StaffRole } from '../game/staffManagement';

export function StaffRatingsPanel({ members, available }: { members: StaffMember[]; available: StaffMember[] }) {
  const { exact: money } = useCurrency();
  const everyone = [...members, ...available];
  const [personId, setPersonId] = useState(everyone[0]?.id);
  const [targetRole, setTargetRole] = useState<StaffRole>('Recruitment Scout');
  const [sort, setSort] = useState<'fit' | 'wage'>('fit');
  const member = everyone.find(({ id }) => id === personId) ?? everyone[0];
  if (!member) return null;
  const ratings = staffRatings(member);
  const target = roleFit(member, targetRole);
  const main = roleFit(member, member.role);
  const interest = roleInterest(member, targetRole);
  const compare = available
    .map((candidate) => ({ candidate, fit: roleFit(candidate, targetRole).score, interest: roleInterest(candidate, targetRole) }))
    .sort((a, b) => (sort === 'fit' ? b.fit - a.fit || a.candidate.salary - b.candidate.salary
      : a.candidate.salary - b.candidate.salary || b.fit - a.fit) || a.candidate.name.localeCompare(b.candidate.name));

  return (
    <article id="staff-ratings" className="panel staff-panel staff-ratings-panel">
      <div className="panel-header">
        <div><p className="eyebrow">Staff profiles</p><h3>Ratings &amp; role fit</h3></div>
      </div>
      <p className="muted">Everyone uses the same skill sheet. Each job weights those skills differently. Interest is an estimate, not an offer or a promise.</p>
      <div className="staff-practice-grid">
        <label>Staff profile <select value={member.id} onChange={(event) => setPersonId(event.target.value)}>
          <optgroup label="At your club">{members.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</optgroup>
          <optgroup label="On the market">{available.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</optgroup>
        </select></label>
        <label>Compare for role <select value={targetRole} onChange={(event) => setTargetRole(event.target.value as StaffRole)}>
          {staffRoles.map((role) => <option key={role} value={role}>{role}</option>)}
        </select></label>
      </div>
      <div className="staff-practice-grid">
        <div className="staff-card staff-rating-card" aria-live="polite">
          <h4>{member.name}</h4>
          <p className="muted">{member.role} · {member.personality} · {money(member.salary)}/yr</p>
          <dl className="staff-rating-list">
            <div><dt>Primary role fit</dt><dd>{main.score}/100 · {staffRoleRank(member).rank}</dd></div>
            <div><dt>{targetRole} fit</dt><dd>{target.score}/100 · {staffRoleRank(member,targetRole).rank}</dd></div>
            <div><dt>Interest in this role</dt><dd>{interest.level}</dd></div>
            <div><dt>Career flexibility</dt><dd>{interest.flexibility}/100</dd></div>
          </dl>
          <p className="muted">{interest.reason}</p>
        </div>
        <div className="staff-card staff-rating-card">
          <h4>What matters for {targetRole}</h4>
          <dl className="staff-rating-list">
            {target.factors.map(({ skill, weight, rating }) => <div key={skill}>
              <dt>{staffRatingLabels[skill]} <small className="muted">({weight}% of fit)</small></dt><dd>{rating}</dd>
            </div>)}
          </dl>
        </div>
      </div>
      <div className="staff-card-grid">
        {staffRatingGroups.map(({ name, skills }) => <div className="staff-card staff-rating-card" key={name}>
          <h4>{name}</h4>
          <dl className="staff-rating-list">
            {Object.entries(skills).map(([skill, label]) => <div key={skill}>
              <dt>{label}</dt><dd>{ratings[skill as StaffSkill]}</dd>
            </div>)}
          </dl>
        </div>)}
      </div>
      <details className="staff-card">
        <summary>Fit for all {staffRoles.length} roles</summary>
        <dl className="staff-rating-list">
          {staffRoles.map((role) => ({ role, rating: roleFit(member, role).score })).sort((a, b) => b.rating - a.rating)
            .map(({ role, rating }) => <div key={role}><dt>{role}{role === member.role ? ' (primary job)' : ''}</dt><dd>{rating}/100</dd></div>)}
        </dl>
      </details>
      <details className="staff-card">
        <summary>Compare the market for {targetRole}</summary>
        <p className="muted">The annual listing is for their current profession. A different job could cost more or be declined. Negotiate the proposed role through Staff Recruitment.</p>
        <label>Sort by <select value={sort} onChange={(event) => setSort(event.target.value === 'wage' ? 'wage' : 'fit')}>
          <option value="fit">Best fit</option><option value="wage">Lowest listed wage</option>
        </select></label>
        <div className="staff-comparison-wrap">
          <table className="staff-comparison">
            <caption>Available staff across all departments</caption>
            <thead><tr><th scope="col">Candidate</th><th scope="col">Primary job</th><th scope="col">Role fit</th><th scope="col">Listed wage</th><th scope="col">Interest</th></tr></thead>
            <tbody>{compare.map(({ candidate, fit, interest: chance }) => <tr key={candidate.id}>
              <th scope="row"><button className="secondary-action" onClick={() => setPersonId(candidate.id)} aria-pressed={member.id === candidate.id}>{candidate.name}</button></th>
              <td>{candidate.role}</td><td>{fit}/100</td><td>{money(candidate.salary)}/yr</td><td>{chance.level}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </article>
  );
}
