import { useState } from 'react';
import { guardianEligible, guardianLeads, guardianReviewStatus, type GuardianPlan } from '../game/academyGuardians';
import type { BritishAcademyState } from '../game/britishAcademy';
import type { StaffDepartment } from '../game/staffDepartment';
import { skillLabels } from '../game/playerSkills';

type Props = {
  academy: BritishAcademyState;
  department?: StaffDepartment;
  blocked?: boolean;
  onReview: (id: string, plan: GuardianPlan, lead: string) => void;
};

export function AcademyGuardians({ academy, department, blocked, onReview }: Props) {
  const [selectedId, setSelectedId] = useState('');
  const [leadId, setLeadId] = useState('GM');
  const [plan, setPlan] = useState<GuardianPlan>('balanced');
  const minors = academy.prospects.filter(({ player }) => guardianEligible(player)).sort((a, b) => a.player.name.localeCompare(b.player.name));
  const selected = minors.find(({ player }) => player.id === selectedId) ?? minors[0];
  const staff = guardianLeads(department);
  if (!selected) return <section className="panel" aria-label="Parent and guardian reviews">
    <h4>Parent and guardian reviews</h4><p className="muted">No under-18 academy prospects this season. Adult prospects manage their own decisions.</p>
  </section>;
  const status = guardianReviewStatus(academy, selected.player.id);
  const lead = leadId === 'GM' && status.directRemaining > 0 ? 'GM' : staff.find(member => member.id === leadId)?.id ?? staff[0]?.id ?? (status.directRemaining > 0 ? 'GM' : '');
  const pending = minors.filter(({ player }) => !guardianReviewStatus(academy, player.id).reviewed).length;
  return <section className="panel" aria-label="Parent and guardian reviews">
    <div className="panel-header">
      <div className="section-heading"><p className="eyebrow">Academy welfare</p><h4>Parent and guardian reviews</h4></div>
      <span className="chip">{pending} pending · {status.directRemaining} GM slots left</span>
    </div>
    <p className="muted">Meet each fictional under-18 prospect’s guardian once per season. Education, travel, rest and wellbeing stay protected; playing time is never guaranteed.</p>
    <label>Academy player <select aria-label="Academy guardian player" value={selected.player.id} onChange={event => setSelectedId(event.target.value)}>
      {minors.map(({ player }) => <option key={player.id} value={player.id}>{player.name} · Age {player.age}{guardianReviewStatus(academy, player.id).reviewed ? ' · Reviewed' : ''}</option>)}
    </select></label>
    <p><strong>Guardian concern:</strong> {status.concern} · <strong>Family trust:</strong> {status.trust}/100</p>
    {status.reviewed ? <div role="status">
      <p><strong>Review completed this season.</strong> {status.reviewed.plan === 'balanced' ? 'Balanced timetable agreed.' : 'Supervised role-development plan agreed.'} Player morale {status.reviewed.moraleChange >= 0 ? '+' : ''}{status.reviewed.moraleChange}.</p>
      {status.reviewed.developmentSkill && <p>Scheduled skill work: {skillLabels[status.reviewed.developmentSkill]} at next season’s academy review, if still registered.</p>}
    </div> : <>
      <label>Meeting lead <select aria-label="Academy guardian meeting lead" value={lead} disabled={blocked || !lead} onChange={event => setLeadId(event.target.value)}>
        {!lead && <option value="">No lead available</option>}
        <option value="GM" disabled={!status.directRemaining}>General Manager ({status.directRemaining} direct slots left)</option>
        {staff.map(member => <option key={member.id} value={member.id}>{member.name} · {member.role}</option>)}
      </select></label>
      <label>Response <select aria-label="Academy guardian response" value={plan} disabled={blocked} onChange={event => setPlan(event.target.value as GuardianPlan)}>
        <option value="balanced">Agree a balanced wellbeing and education timetable</option>
        <option value="development">Agree supervised position-focused development</option>
      </select></label>
      <p className="muted">Balanced scheduling protects time and wellbeing. A development plan may support one skill at the next academy review if the family is supportive. An unsuitable plan may reduce trust and morale.</p>
      <button type="button" className="option-button" disabled={blocked || !lead} onClick={() => onReview(selected.player.id, plan, lead)}>Hold guardian review</button>
    </>}
  </section>;
}
