import { useState } from 'react';
import { presentStaffReview } from '../game/reviewConversation';
import { analyseMatch, buildStaffMatchNotes } from '../game/matchAnalysis';
import { reportStaffSnapshot, savedMatchReviewers } from '../game/postgameStaff';
import { departmentMembers, type StaffDepartment } from '../game/staffDepartment';
import type { SimulatedGameResult } from '../game/simulateGame';

export function StaffMatchReviews({ game, teamId, department, request, openTactics, openStaff }: {
  game: SimulatedGameResult; teamId: string; department?: StaffDepartment; request: (staffIds: string[]) => void;
  openTactics: () => void; openStaff: () => void;
}) {
  const [selection, setSelection] = useState('');
  const authors = savedMatchReviewers(game);
  const available = departmentMembers(department).filter((staff) => !authors.some((entry) => entry.staff.id === staff.id));
  const target = available.find(({ id }) => id === selection) ?? available[0];
  const report = analyseMatch(game, teamId);
  if (!report.managed) return null;
  return (
    <article className="panel match-analysis-panel" aria-labelledby="staff-reviews-title">
      <div>
        <p className="eyebrow">Post-match opinions</p>
        <h3 id="staff-reviews-title">Staff reviews</h3>
        <p className="muted">Staff can disagree or miss things. The box score stays the same.</p>
      </div>
      {authors.length === 0 && <p>No staff review for this match. You can read the numbers yourself or ask someone below.</p>}
      {authors.map(({ staff, source }) => {
        const notes = presentStaffReview(buildStaffMatchNotes(game, report, staff), staff.temperament, !!report.details);
        const next = notes.adjustment;
        return <section className="analysis-staff" key={staff.id} aria-label={`${staff.name}’s review`}>
          <h4>{staff.name} <span className="chip">{source === 'Assigned' ? 'Assigned review' : 'Requested review'}</span>{staff.temperament && <> <span className="chip">{staff.temperament}</span></>}</h4>
          {notes.personalRead && <p>{notes.personalRead}</p>}
          {notes.interpretation && <p>{notes.interpretation}</p>}
          {notes.shotQuality && <p><strong>Opponent shot quality:</strong> {notes.shotQuality}</p>}
          {notes.playbook && <p><strong>Playbook:</strong> {notes.playbook}</p>}
          {next && <div className="analysis-adjustment">
            <h4>{next.title}</h4>
            <p>{next.reason} {next.test}</p>
            {notes.followUp && <p className="muted">{notes.followUp}</p>}
            {next.link && <button className="secondary-action" onClick={openTactics}>Review Tactics</button>}
          </div>}
        </section>;
      })}
      <div className="option-row">
        {target && <label>Ask a staff member <select value={target.id} onChange={(event) => setSelection(event.target.value)}>
          {available.map((staff) => <option key={staff.id} value={staff.id}>{staff.name} · {reportStaffSnapshot(staff).temperament} · Match Review {reportStaffSnapshot(staff).review}</option>)}
        </select></label>}
        {target && <button className="secondary-action" onClick={() => request([target.id])}>Request review</button>}
        {available.length > 1 && <button className="secondary-action" onClick={() => request(available.map(({ id }) => id))}>Ask all remaining staff</button>}
        <button className="secondary-action" onClick={openStaff}>Manage recurring reviews</button>
      </div>
    </article>
  );
}
