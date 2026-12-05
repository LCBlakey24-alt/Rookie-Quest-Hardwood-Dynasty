import type { ReactNode } from 'react';
import {
  calculateStaffBudget,
  calculateUsedStaffBudget,
  createStaffOpinion,
  getStaffTaskQuality,
  starterStaffPool,
  type StaffMember,
} from '../game/staffManagement';
import type { Team } from '../types/basketball';

type StaffScreenProps = {
  team: Team;
  staff?: StaffMember[];
  children: ReactNode;
};

export function StaffScreen({ team, staff = starterStaffPool, children }: StaffScreenProps) {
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
        <span className="chip">{staff.length}/{budget.maxStaffSlots} staff slots</span>
      </div>

      <section className="roster-summary-grid">
        <SummaryCard label="Staff Budget" value={`£${budget.annualBudget.toLocaleString()}`} helper="Indicative board allowance" />
        <SummaryCard label="Used Budget" value={`£${usedBudget.toLocaleString()}`} helper={`£${budgetRemaining.toLocaleString()} remaining`} />
        <SummaryCard label="Open Slots" value={staffSlotsRemaining.toString()} helper="Indicative hiring capacity" />
      </section>

      {children}

      <article className="panel staff-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Current Staff</p>
            <h3>Backroom team</h3>
          </div>
          <span className="chip">£{usedBudget.toLocaleString()} wage cost</span>
        </div>
        <div className="staff-card-grid">
          {staff.map((member) => (
            <StaffCard member={member} key={member.id} />
          ))}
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

      <p className="muted">Hiring, contract decisions and scouting assignments are not automated in this build.</p>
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

function StaffCard({ member }: { member: StaffMember }) {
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
      <div className="staff-skill-strip">
        <SkillPill label="Eval" value={member.evaluation} />
        <SkillPill label="Dev" value={member.development} />
        <SkillPill label="Tact" value={member.tacticalKnowledge} />
        <SkillPill label="Scout" value={member.scouting} />
        <SkillPill label="Medical" value={member.medical} />
        <SkillPill label="Analytics" value={member.analytics} />
        <SkillPill label="Negotiation" value={member.negotiation} />
      </div>
      <span className="muted">Strongest speciality: {bestTask ?? 'Unassigned'}</span>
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
