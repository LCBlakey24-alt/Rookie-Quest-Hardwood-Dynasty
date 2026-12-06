import { reviewStyles, staffReviewStyle } from '../game/staffTemperament';
import { reportStaffSnapshot, resolveReportLead } from '../game/postgameStaff';
import { useState, type ReactNode } from 'react';
import { StaffRatingsPanel } from './StaffRatingsPanel';
import {
  calculateStaffBudget,
  calculateUsedStaffBudget,
  canHireStaffMember,
  createStaffOpinion,
  getStaffTaskQuality,
  type StaffMember,
} from '../game/staffManagement';
import { departmentMembers, dutyLead, hireStaff, releaseStaff, staffBriefForTeam, candidatesForDepartment } from '../game/staffDepartment';
import type { ManagerRoutine } from '../game/managerRoutine';
import type { Team } from '../types/basketball';

type StaffScreenProps = {
  team: Team;
  routine: ManagerRoutine;
  onChange: (update: (current: ManagerRoutine) => ManagerRoutine) => void;
  children: ReactNode;
};

export function StaffScreen({ team, routine, onChange, children }: StaffScreenProps) {
  const [filter, setFilter] = useState('All departments');
  const [releaseId, setReleaseId] = useState<string | null>(null);
  const staff = departmentMembers(routine.department);
  const staffCandidates = candidatesForDepartment(routine.department);
  const available = staffCandidates.filter(({ id, department }) =>
    !routine.department?.hires.includes(id) && (filter === 'All departments' || filter === department));
  const budget = calculateStaffBudget(team);
  const usedBudget = calculateUsedStaffBudget(staff);
  const budgetRemaining = Math.max(0, budget.annualBudget - usedBudget);
  const staffSlotsRemaining = Math.max(0, budget.maxStaffSlots - staff.length);
  const leadPlayer = [...team.roster].sort((a, b) => b.overall - a.overall)[0];
  const developmentPlayer = [...team.roster].sort((a, b) => b.potential - b.overall - (a.potential - a.overall))[0];
  const staffOpinions = leadPlayer ? staff.slice(0, 3).map((member) => createStaffOpinion(leadPlayer, member)) : [];
  const developmentOpinions = developmentPlayer ? staff.slice(0, 2).map((member) => createStaffOpinion(developmentPlayer, member)) : [];

  return (
    <section className="staff-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Club Staff</p>
          <h3>{team.name} backroom team</h3>
          <p className="muted">Review your staff, delegate practice and lineups, and make the final call.</p>
        </div>
        <div className="staff-market-link"><span className="chip">{staff.length}/{budget.maxStaffSlots} staff slots</span> <a href="#staff-ratings" className="secondary-action">Staff ratings &amp; role fit</a> <a href="#staff-market" className="secondary-action">Browse staff market</a></div>
      </div>

      <section className="roster-summary-grid">
        <SummaryCard label="Staff Budget" value={`£${budget.annualBudget.toLocaleString()}`} helper="Separate hiring allowance" />
        <SummaryCard label="Used Budget" value={`£${usedBudget.toLocaleString()}`} helper={usedBudget > budget.annualBudget ? `£${(usedBudget - budget.annualBudget).toLocaleString()} over allowance` : `£${budgetRemaining.toLocaleString()} remaining`} />
        <SummaryCard label="Open Slots" value={staffSlotsRemaining.toString()} helper="Available staff posts" />
      </section>

      {children}

      <StaffRatingsPanel members={staff} available={staffCandidates.filter(({ id }) => !routine.department?.hires.includes(id))} />

      <article className="panel staff-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Current Staff</p>
            <h3>Backroom team</h3>
          </div>
          <span className="chip">£{usedBudget.toLocaleString()} wage cost</span>
        </div>
        <div className="staff-card-grid">
          {staff.map((member) => {
            const hire = staffCandidates.find(({ id }) => id === member.id);
            const duties = (['training', 'lineup'] as const).filter((duty) => dutyLead(routine.department, duty).member.id === member.id);
            const scout = (member.role === 'Head Scout' || member.role === 'International Scout' || member.role === 'Recruitment Scout')
              && (member.personality === 'Win Now' ? leadPlayer : developmentPlayer);
            const report = staffBriefForTeam(member, team) ?? (scout ? createStaffOpinion(scout, member).summary : undefined);
            return <StaffCard member={member} key={member.id} summary={report} brief={hire?.description}
              duties={[
                ...duties.map((duty) => duty === 'training' ? 'Practice adviser' : 'Lineup adviser'),
                ...(resolveReportLead(routine.department, routine.reportLeadId)?.id === member.id ? ['Post-game report lead'] : []),
              ]}>
              {hire && (releaseId === member.id ? <>
                <p className="muted">Release this hire? Practice or lineup duties return to the starter staff. Recurring match reviews stop if this person writes them.</p>
                <button className="secondary-action" onClick={() => {
                  onChange((current) => ({ ...current, department: releaseStaff(current.department, member.id),
                    ...(current.reportLeadId === member.id ? { reportLeadId: undefined } : {}) }));
                  setReleaseId(null);
                }}>Confirm release {member.name}</button>
                <button className="secondary-action" onClick={() => setReleaseId(null)}>Cancel release</button>
              </> : <button className="secondary-action" onClick={() => setReleaseId(member.id)}>Release {member.name}</button>)}
            </StaffCard>;
          })}
        </div>
      </article>

      <section className="result-grid">
        <article className="panel staff-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Lead Player Debate</p>
              <h3>{leadPlayer?.name ?? 'No player selected'}</h3>
            </div>
            <span className="chip">Staff opinions</span>
          </div>
          <div className="staff-opinion-list">
            {staffOpinions.map((opinion) => (
              <OpinionCard key={`${opinion.staffId}-${opinion.playerId}`} opinion={opinion} />
            ))}
          </div>
        </article>

        <article className="panel staff-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Development Debate</p>
              <h3>{developmentPlayer?.name ?? 'No prospect selected'}</h3>
            </div>
            <span className="chip">Pathway planning</span>
          </div>
          <div className="staff-opinion-list">
            {developmentOpinions.map((opinion) => (
              <OpinionCard key={`${opinion.staffId}-${opinion.playerId}`} opinion={opinion} />
            ))}
          </div>
        </article>
      </section>

      <article id="staff-market" className="panel staff-panel">
        <div className="panel-header">
          <div><p className="eyebrow">Recruitment</p><h3>Staff market</h3></div>
          <label>Department <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            {['All departments', 'Coaching', 'Scouting', 'Performance', 'Front office'].map((name) =>
              <option key={name} value={name}>{name}</option>)}
          </select></label>
        </div>
        <p className="muted">Hire within the staff allowance and available posts. Hire decisions are always yours. New coaches can be assigned above. Eligible medical staff also work in the Medical Room. Staff wages do not yet debit club cash.</p>
        <div className="staff-hire-grid">
          {available.map((candidate) => {
            const allowed = canHireStaffMember(staff, candidate, budget);
            return <div className="staff-hire-card" key={candidate.id}>
              <div><strong>{candidate.name}</strong><span>{candidate.role} · {candidate.personality}</span></div>
              <span>{candidate.description}</span>
              {'formerPlayerId' in candidate && typeof candidate.formerPlayerId === 'string' && <span className="chip">Former player</span>}
              <span className="muted">{candidate.duties.length ? `Assignable: ${candidate.duties.map((duty) => duty === 'training' ? 'Practice' : 'Lineup').join(' / ')}` : 'Advisory only'}</span>
              <span>Match Review {reportStaffSnapshot(candidate).review}/100 · {staffReviewStyle(candidate.id)} · £{candidate.salary.toLocaleString()}/yr</span>
              <details>
                <summary>Review style trade-off</summary>
                <p>{reviewStyles[staffReviewStyle(candidate.id)].strength} {reviewStyles[staffReviewStyle(candidate.id)].tradeoff}</p>
              </details>
              {!allowed.canHire && <span className="warning">{staffSlotsRemaining === 0 ? 'No open staff posts' : 'Over staff allowance'}</span>}
              <button className="secondary-action" disabled={!allowed.canHire} onClick={() =>
                onChange((current) => ({ ...current, department: hireStaff(team, current.department, candidate.id) }))}>
                Hire {candidate.name}
              </button>
            </div>;
          })}
        </div>
        {!available.length && <p className="muted">No available candidates in this department.</p>}
      </article>
    </section>
  );
}

function SummaryCard({ label, value, helper }: { label: string; value: string; helper: string }) {
  return (
    <article className="panel roster-summary-card">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      <span className="muted">{helper}</span>
    </article>
  );
}

function StaffCard({ member, summary, brief, duties, children }: {
  member: StaffMember; summary?: string; brief?: string; duties: string[]; children?: ReactNode;
}) {
  const style = staffReviewStyle(member.id);
  const bestTask = [...member.assignedTasks].sort((a, b) => getStaffTaskQuality(member, b) - getStaffTaskQuality(member, a))[0];

  return (
    <div className="staff-card">
      <div className="staff-card-header">
        <div>
          <strong>{member.name}</strong>
          <span>{member.role} · {member.personality}</span>
        </div>
        <em>£{member.salary.toLocaleString()}</em>
      </div>
      <details>
        <summary>Review style: {style}</summary>
        <p>{reviewStyles[style].strength} {reviewStyles[style].tradeoff}</p>
      </details>
      <div className="staff-skill-strip">
        <SkillPill label="Review" value={reportStaffSnapshot(member).review} />
        <SkillPill label="Eval" value={member.evaluation} />
        <SkillPill label="Dev" value={member.development} />
        <SkillPill label="Tact" value={member.tacticalKnowledge} />
        <SkillPill label="Scout" value={member.scouting} />
        <SkillPill label="Medical" value={member.medical} />
        <SkillPill label="Analytics" value={member.analytics} />
        <SkillPill label="Negotiation" value={member.negotiation} />
      </div>
      {brief && <p className="muted">{brief}</p>}
      {bestTask && <p className="muted">Strongest speciality: {bestTask}</p>}
      {duties.length > 0 && <p className="muted">Assigned: {duties.join(' · ')}</p>}
      {summary && <p>{summary}</p>}
      {children}

    </div>
  );
}

function SkillPill({ label, value }: { label: string; value: number }) {
  return (
    <span className="staff-skill-pill">
      {label} <strong>{value}</strong>
    </span>
  );
}

function OpinionCard({ opinion }: { opinion: ReturnType<typeof createStaffOpinion> }) {
  return (
    <div className="staff-opinion-card">
      <div className="staff-opinion-header">
        <strong>{opinion.staffName}</strong>
        <span>{opinion.role} · {opinion.confidence}% confidence</span>
      </div>
      <p>{opinion.summary}</p>
      <span className="muted">Action: {opinion.recommendedAction}</span>
      <div className="staff-skill-strip">
        <SkillPill label="CA" value={opinion.perceivedCurrentAbility} />
        <SkillPill label="PA" value={opinion.perceivedPotential} />
      </div>
      {opinion.riskFlags.length > 0 && <span className="warning">Risks: {opinion.riskFlags.join(' · ')}</span>}
    </div>
  );
}
