import { reviewStyles } from '../game/staffTemperament';
import { describeReportSkills, reportStaffSnapshot, resolveReportLead } from '../game/postgameStaff';
import { assignStaff, departmentMembers, dutyLead, dutyOptions } from '../game/staffDepartment';
import type { TrainingFocus } from './TrainingScreen';
import type { RotationPlan, Team } from '../types/basketball';
import {
  advancePreparationDay, describePractice, FOCUS_LABELS, isFocus, overrideLineup, overridePractice, planPractice,
  prepareForMatch, PRACTICE_SLOTS, practiceSlotLabel, recommendLineup, recommendTraining, resolveLineup,
  setDecisionOwners, type CalendarMode, type ManagerRoutine,
} from '../game/managerRoutine';
import { routineWording } from '../game/routineWording';
import { resolveGameRotation } from '../game/rotation';

type Props = {
  team: Team;
  routine: ManagerRoutine;
  rotation: RotationPlan;
  trainingFocus: TrainingFocus;
  preparationDue: boolean;
  clearDays?: number;
  recoveryFixture?: boolean;
  datedPreparedTeam?: Team;
  hasWorkloadPlan?: boolean;
  /** The club's calendar: weekdays in Britain, prep slots elsewhere. */
  mode?: CalendarMode;
  onChange: (update: (current: ManagerRoutine) => ManagerRoutine) => void;
  openTactics: () => void;
};

export function StaffControlPanel({ team, routine, rotation, trainingFocus, preparationDue, clearDays, recoveryFixture, datedPreparedTeam, hasWorkloadPlan, mode, onChange, openTactics }: Props) {
  const wording = routineWording(mode);
  const trainingLead = dutyLead(routine.department, 'training').member;
  const lineupLead = dutyLead(routine.department, 'lineup').member;
  const reportLead = resolveReportLead(routine.department, routine.reportLeadId);
  const trainer = trainingLead.name.split(' ')[0];
  const coach = lineupLead.name.split(' ')[0];
  let forecastTeam = team;
  let sandbox = routine;
  const forecasts = new Map<string, TrainingFocus>();
  for (const { day, slot } of PRACTICE_SLOTS) {
    if (datedPreparedTeam || routine.day > day) continue;
    // Project each intervening day; recommendations can change as players recover.
    const forecast = forecastUntil(forecastTeam, sandbox, trainingFocus, day, clearDays, recoveryFixture);
    forecastTeam = forecast.team;
    sandbox = forecast.routine;
    forecasts.set(slot, recommendTraining(forecastTeam, routine.department));
  }
  const prepared = preparationDue && !datedPreparedTeam ? prepareForMatch(team, routine, trainingFocus, clearDays, recoveryFixture) : null;
  const preparedTeam = datedPreparedTeam ?? prepared?.team ?? team;
  const staffLineup = recommendLineup(preparedTeam, routine.department, clearDays);
  const managerLineup = resolveGameRotation(preparedTeam, rotation);
  const matchLineup = resolveLineup(preparedTeam, rotation, routine, clearDays);
  const staffPicking = routine.lineup === 'staff' && !routine.overrides?.lineup;
  const byPlayer = (plan: RotationPlan) => new Map(plan.map((entry) => [entry.playerId, entry]));
  const staffEntries = byPlayer(staffLineup);
  const managerEntries = byPlayer(managerLineup);

  return (
    <article className="panel staff-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Manager control</p>
          <h3>Staff responsibilities</h3>
          <p className="muted">Take charge, follow staff advice, or let staff act automatically. Your saved rotation stays yours.</p>
        </div>
      </div>
      <div className="option-row staff-leads">
        <label>{wording.practiceLead} <select value={routine.training}
          onChange={(event) => {
            const training = event.target.value === 'staff' ? 'staff' : 'manager';
            onChange((current) => setDecisionOwners(current, { training }));
          }}>
          <option value="manager">Manager · advice only</option>
          <option value="staff">{trainingLead.name} · automatic</option>
        </select></label>
        <label>{wording.lineupLead} <select value={routine.lineup}
          onChange={(event) => {
            const lineup = event.target.value === 'staff' ? 'staff' : 'manager';
            onChange((current) => setDecisionOwners(current, { lineup }));
          }}>
          <option value="manager">Manager · advice only</option>
          <option value="staff">{lineupLead.name} · automatic</option>
        </select></label>
      </div>
      <div className="staff-practice-grid">
        {(['training', 'lineup'] as const).map((duty) => {
          const options = dutyOptions(routine.department, duty);
          const specialist = duty === 'training' ? trainingLead : lineupLead;
          return <label key={duty}>{duty === 'training' ? 'Practice adviser' : 'Lineup adviser'}
            <select value={specialist.id} onChange={(event) => {
              const id = event.target.value;
              onChange((current) => ({ ...current, department: assignStaff(current.department, duty, id) }));
            }}>
              {options.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.role}</option>)}
            </select>
          </label>;
        })}
      </div>
      <div className="staff-card staff-report-assignment">
        <label>Post-game report lead <select value={reportLead?.id ?? ''}
          onChange={(event) => {
            const id = event.target.value;
            onChange((current) => ({ ...current, reportLeadId: id || null }));
          }}>
          <option value="">No staff lead · box score only</option>
          {departmentMembers(routine.department).map((member) => (
            <option key={member.id} value={member.id}>{member.name} · {reportStaffSnapshot(member).temperament} · Match Review {reportStaffSnapshot(member).review}</option>
          ))}
        </select></label>
        <p className="muted">{reportLead
          ? `Match Review ${reportLead.review}. ${describeReportSkills(reportLead)}. Data Analysis ${reportLead.analysis} · Game Planning ${reportLead.planning} · Communication ${reportLead.communication}.`
          : 'No recurring review. You can still ask any employed staff member for a one-off opinion in Results.'}</p>
        {reportLead?.temperament && <p className="muted"><strong>{reportLead.temperament}:</strong> {reviewStyles[reportLead.temperament].strength} {reviewStyles[reportLead.temperament].tradeoff}</p>}
      </div>
      {!preparationDue ? <p className="muted">{wording.carryForward}</p> : <>
        {recoveryFixture && !datedPreparedTeam && <p>Recovery fixture: unfinished practice slots are set to Recovery. Regular staff choices still apply to later fixtures.</p>}
        {datedPreparedTeam ? <p>Preparation and tip-off fatigue follow the dated team training calendar.</p> : <section aria-label="Practice decisions" className="staff-panel">
          <h4>Practice decisions</h4>
          <div className="staff-practice-grid">
            {PRACTICE_SLOTS.map(({ slot, day }) => {
              const label = practiceSlotLabel(slot, mode);
              const done = routine.completed.find((entry) => entry.slot === slot);
              if (routine.day > day) return <div className="staff-card" key={slot}>
                <strong>{label} complete</strong>
                <p className="muted">{done ? describePractice(done) : 'No details in this older save.'}</p>
              </div>;
              const delegated = routine.training === 'staff';
              const choice = delegated ? routine.overrides?.practice?.[slot] : routine.planned[slot];
              const forecast = forecasts.get(slot) ?? 'Balanced';
              return <div className="staff-card" key={slot}>
                <strong>{label}</strong>
                <p className="muted">{trainer}’s recommendation: {FOCUS_LABELS[forecast]}</p>
                <label>{delegated ? `${label} one-off choice` : `${label} recurring choice`}
                  <select value={choice ?? ''} disabled={recoveryFixture} onChange={(event) => {
                    const value = event.target.value;
                    const focus = isFocus(value) ? value : null;
                    onChange((current) => delegated ? overridePractice(current, slot, focus) : planPractice(current, slot, focus));
                  }}>
                    <option value="">{delegated ? `Let ${trainer} decide` : wording.defaultChoice(FOCUS_LABELS[trainingFocus])}</option>
                    {(Object.keys(FOCUS_LABELS) as TrainingFocus[]).map((focus) =>
                      <option value={focus} key={focus}>{FOCUS_LABELS[focus]}</option>)}
                  </select>
                </label>
              </div>;
            })}
          </div>
        </section>}
        <section aria-label="Lineup comparison" className="staff-panel">
          <h4>Next game lineup</h4>
          <p className="muted" aria-live="polite">
            {staffPicking ? `${coach}’s rotation is scheduled. Staff consider availability and condition.`
              : routine.overrides?.lineup ? `Your rotation is scheduled for this game only. ${coach} takes over again next game.`
              : `Your rotation is scheduled. ${coach}’s plan is shown for comparison.`}
          </p>
          <div className="option-row">
            {routine.lineup === 'staff' && <button className="secondary-action"
              onClick={() => onChange((current) => overrideLineup(current, !current.overrides?.lineup))}>
              {routine.overrides?.lineup ? `Let ${coach} pick this game` : 'Use my rotation for this game'}
            </button>}
            <button className="secondary-action" onClick={openTactics}>Edit my rotation</button>
          </div>
          {hasWorkloadPlan && <p className="muted">The minutes below are before the fixture’s rest and minute caps.</p>}
          <div className="staff-comparison-wrap">
            <table className="staff-comparison">
              <caption>Projected fatigue and regulation minutes at tip-off. Higher fatigue means more tired. ★ starts. Staff plans can change if the squad changes.</caption>
              <thead><tr><th scope="col">Player</th><th scope="col">Fatigue / 99</th><th scope="col">My plan</th><th scope="col">{coach}’s plan</th><th scope="col">Scheduled</th></tr></thead>
              <tbody>{matchLineup.map((entry) => {
                const player = preparedTeam.roster.find(({ id }) => id === entry.playerId);
                const cell = (row?: typeof entry) => row ? `${row.minutes}${row.isStarter ? ' ★' : ''}` : '—';
                return <tr key={entry.playerId}>
                  <th scope="row">{player?.name ?? entry.playerId}{player?.injury && <small> · Injured</small>}</th>
                  <td>{player ? (player.fatigue ?? 0) : '—'}</td><td>{cell(managerEntries.get(entry.playerId))}</td><td>{cell(staffEntries.get(entry.playerId))}</td><td>{cell(entry)}</td>
                </tr>;
              })}</tbody>
              <tfoot><tr><th scope="row">Total minutes</th><td>—</td>{[managerLineup, staffLineup, matchLineup].map((plan, index) =>
                <td key={index}>{plan.reduce((sum, entry) => sum + entry.minutes, 0)}</td>)}</tr></tfoot>
            </table>
          </div>
        </section>
      </>}
    </article>
  );
}

function forecastUntil(team: Team, routine: ManagerRoutine, trainingFocus: TrainingFocus, day: number, clearDays?: number, recoveryFixture?: boolean) {
  let forecast = { team, routine };
  while (forecast.routine.day < day) {
    forecast = advancePreparationDay(forecast.team, forecast.routine, trainingFocus, clearDays, recoveryFixture);
  }
  return forecast;
}
