import { useState } from 'react';
import type { Player } from '../types/basketball';
import type { PlayerTrainingAssignment } from '../game/individualTrainingTargets';
import { PlayerTrainingDay } from './PlayerTrainingDay';
import { fixtureDate, fixtureIsoDate } from '../game/fixtureCalendar';
import { TRAINING_PERIODS, TEAM_TRAINING_PRESETS, type TeamTrainingMonth, type TrainingPeriod, type TrainingPresetId, type TrainingBlock, type TrainingLogEntry } from '../game/teamTrainingPlan';
import { teamTrainingIntensities, teamTrainingSessions } from '../game/teamTrainingEffects';
import type { CalendarMode } from '../game/managerRoutine';
import { routineWording } from '../game/routineWording';
import '../styles/full-month-calendar.css';
import '../styles/team-training-calendar.css';

const timeLabels: Record<TrainingPeriod, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type TeamTrainingCalendarProps = {
  calendar: TeamTrainingMonth;
  coachName: string;
  coaches?: (session: TrainingBlock['session']) => readonly { id: string; name: string; role: string }[];
  reports: readonly (Omit<TrainingLogEntry, 'load'> & { load?: number })[];
  players?: readonly Player[];
  onAssignPlayer?: (day: number, player: string, assignment?: PlayerTrainingAssignment) => void;
  onNavigate: (delta: -1 | 1) => void;
  onCurrent: () => void;
  onEdit: (day: number, period: TrainingPeriod, block?: TrainingBlock) => void;
  onClear: (day: number) => void;
  onApplyPreset: (preset: TrainingPresetId, repeat?: boolean) => void;
  repeatingPreset?: TrainingPresetId;
  onStopRepeat?: () => void;
  onAdvanceOffseason?: () => void;
  initialDay?: number;
  offseason?: boolean;
  enabled: boolean;
  busy?: boolean;
  onUseWeekly: () => void;
  /** The club's calendar: weekdays in Britain, prep slots elsewhere. */
  mode?: CalendarMode;
};

const presets = Object.keys(TEAM_TRAINING_PRESETS) as TrainingPresetId[];
const sessions = Object.keys(teamTrainingSessions) as TrainingBlock['session'][];
const groups = ['Offence', 'Defence', 'Physical', 'Recovery', 'Rest'] as const;

export function TeamTrainingCalendar({
  calendar, coachName, coaches, reports, onNavigate, onCurrent, onEdit, onClear,
  onApplyPreset, repeatingPreset, onStopRepeat, onAdvanceOffseason,
  initialDay, offseason, enabled, busy, onUseWeekly, mode, players, onAssignPlayer,
}: TeamTrainingCalendarProps) {
  const wording = routineWording(mode);
  const [dayOverride, setDay] = useState<number | undefined>(initialDay);
  const [preset, setPreset] = useState<TrainingPresetId>('balanced');
  const [view, setView] = useState<'team'|'player'>('team');
  const [repeat, setRepeat] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [clearDay, setClearDay] = useState<number>();
  const selected = calendar.days.find((cell) => cell.inMonth && cell.day === dayOverride)
    ?? calendar.days.find((cell) => cell.inMonth && cell.today)
    ?? calendar.days.find((cell) => cell.inMonth && !cell.locked)
    ?? calendar.days.find((cell) => cell.inMonth);
  const editableMonth = !busy && calendar.days.some((cell) => cell.inMonth && !cell.locked && !cell.match);
  const locked = Boolean(selected?.locked || busy);
  const reportsNewest = reports.filter(report => !report.playerId).sort((a, b) => b.day - a.day || TRAINING_PERIODS.indexOf(b.period) - TRAINING_PERIODS.indexOf(a.period));
  const navigate = (delta: -1 | 1) => { setDay(undefined); setFeedback(''); setClearDay(undefined); onNavigate(delta); };

  return <section className="panel team-training" aria-label="Team training calendar">
    <header className="panel-header">
      <div><h3>Monthly training calendar</h3></div>
      <span className="chip">Training lead: {coachName}</span>
      {enabled && <button type="button" className="secondary-action" disabled={busy} onClick={onUseWeekly}>{wording.useRoutine}</button>}
    </header>
    {!enabled && <p className="muted">{wording.routineSelected}</p>}
    {onAssignPlayer && <nav className="option-row" aria-label="Training options">
      <button type="button" className="secondary-action" aria-pressed={view === 'team'} onClick={() => setView('team')}>Team training</button>
      <button type="button" className="secondary-action" aria-pressed={view === 'player'} onClick={() => setView('player')}>Player training</button>
    </nav>}
    {view === 'team' && <div className="team-training-presets" aria-label="Monthly training presets">
      <label>Monthly preset <select aria-label="Monthly preset" value={preset} onChange={(event) => setPreset(event.target.value as TrainingPresetId)}>
        {presets.map((id) => <option value={id} key={id}>{TEAM_TRAINING_PRESETS[id].label}</option>)}
      </select></label>
      {onStopRepeat && <label className="team-training-repeat"><input type="checkbox" checked={repeat} disabled={!editableMonth}
        onChange={(event) => setRepeat(event.target.checked)} /> Repeat in following months</label>}
      <button type="button" className="secondary-action" disabled={!editableMonth} onClick={() => {
        onApplyPreset(preset, repeat);
        setFeedback(`Preset updated for ${calendar.label}.`);
      }}>Apply preset to this month</button>
      {repeatingPreset && onStopRepeat && <button type="button" className="secondary-action" disabled={busy}
        onClick={() => { onStopRepeat(); setRepeat(false); setFeedback('Automatic repeating stopped.'); }}>Stop repeating {TEAM_TRAINING_PRESETS[repeatingPreset].label}</button>}
      <p className="muted team-training-description">{TEAM_TRAINING_PRESETS[preset].description}{' '}
        Applying replaces editable dates in this month and skips match days. Automatic repeats fill dates without a saved plan.</p>
    </div>}
    <div className="panel-header full-month-toolbar">
      <button type="button" className="secondary-action" disabled={!calendar.canPrevious} onClick={() => navigate(-1)}>Previous month</button>
      <h4 aria-live="polite">{calendar.label}</h4>
      <button type="button" className="secondary-action" disabled={!calendar.canNext} onClick={() => navigate(1)}>Next month</button>
      <button type="button" className="secondary-action" onClick={() => { setDay(calendar.days.find((cell) => cell.today)?.day); setFeedback(''); setClearDay(undefined); onCurrent(); }}>Today</button>
      {offseason && onAdvanceOffseason && <button type="button" className="secondary-action" disabled={busy} onClick={onAdvanceOffseason}>Advance offseason training week</button>}
    </div>
    <div className="full-month-grid" aria-label="Training dates">
      {weekdays.map((day) => <abbr className="full-month-weekday" key={day} title={day}>{day.slice(0, 3)}</abbr>)}
      {calendar.days.map((cell) => {
        if (!cell.inMonth) return <span className="full-month-void" aria-hidden="true" key={cell.day} />;
        const count = cell.match ? 0 : TRAINING_PERIODS.filter((period) => cell.plan[period]).length;
        const individuals = view === 'player' && !cell.match
          ? (players ?? []).filter(p => cell.individuals?.[p.id]).length : 0;
        const details = cell.outside ? 'No team training'
          : view === 'player' ? cell.match ?? (individuals ? individuals + ' assigned' : 'No assignments')
          : cell.match ?? (count ? `${count} session${count === 1 ? '' : 's'}` : enabled ? 'Rest' : wording.routineCell);
        return <button type="button" className="full-month-cell" key={cell.day} data-selected={cell.day === selected?.day}
          data-fixture={Boolean(cell.match)} data-sessions={count > 0} data-outside={cell.outside ? true : undefined}
          aria-pressed={cell.day === selected?.day} aria-current={cell.today ? 'date' : undefined}
          aria-label={`${fixtureDate(cell.day, true)} · ${details}`}
          onClick={() => { setDay(cell.day); setFeedback(''); setClearDay(undefined); }}>
          <time dateTime={fixtureIsoDate(cell.day)}>{cell.number}</time><span>{cell.outside ? '—' : details}</span>
        </button>;
      })}
    </div>
    {selected && view === 'player' && onAssignPlayer && <PlayerTrainingDay date={selected} players={players ?? []}
      busy={busy} reports={reports.map(report => ({ ...report, load: report.load ?? 0 }))} onAssign={onAssignPlayer} />}
    {view === 'team' && selected && <section className="team-training-editor" aria-label="Selected training day">
      <h4>{fixtureDate(selected.day, true)}</h4>
      {!selected.match && !locked && <p className="muted">Full rest replaces the day’s other sessions. Guided recovery is limited to one slot per day.</p>}
      {selected.match ? <p>Match day: {selected.match}. No training sessions can be scheduled.</p> : <>
        <div className="team-training-slots">
          {TRAINING_PERIODS.map((period) => {
            const block = selected.plan[period];
            const choices = block && block.session !== 'rest' ? coaches?.(block.session) : undefined;
            return <div className="team-training-slot" key={period}>
              <label>{timeLabels[period]} session <select aria-label={timeLabels[period] + ' session'} value={block?.session ?? ''} disabled={locked}
                onChange={(event) => {
                  const session = sessions.find((id) => id === event.target.value);
                  onEdit(selected.day, period, session ? { session, intensity: block?.intensity ?? 'Normal',
                    ...(block?.coachId && session === block.session ? { coachId: block.coachId } : {}),
                  } : undefined);
                  setFeedback('Training day updated.');
                }}>
                <option value="">No session</option>
                {groups.map((group) => <optgroup label={group} key={group}>
                  {sessions.filter((id) => teamTrainingSessions[id].group === group)
                    .map((id) => <option value={id} key={id}>{teamTrainingSessions[id].label}</option>)}
                </optgroup>)}
              </select></label>
              {block && <label>{timeLabels[period]} intensity <select aria-label={timeLabels[period] + ' intensity'} value={block.intensity} disabled={locked}
                onChange={(event) => {
                  onEdit(selected.day, period, { ...block, intensity: event.target.value as TrainingBlock['intensity'] });
                  setFeedback('Training intensity updated.');
                }}>
                {teamTrainingIntensities.map((id) => <option value={id} key={id}>{id}</option>)}
              </select></label>}
              {block && choices && <label>{timeLabels[period]} coach <select aria-label={timeLabels[period] + ' coach'} value={block.coachId ?? ''} disabled={locked}
                onChange={(event) => {
                  const coachId = choices.find(({ id }) => id === event.target.value)?.id;
                  onEdit(selected.day, period, { ...block, coachId });
                  setFeedback('Training coach updated.');
                }}>
                <option value="">Automatic assignment</option>
                {block.coachId && !choices.some(({ id }) => id === block.coachId) &&
                  <option value={block.coachId}>Assigned coach unavailable</option>}
                {choices.map(({ id, name, role }) => <option value={id} key={id}>{name} · {role}</option>)}
              </select></label>}
            </div>;
          })}
        </div>
        {locked ? <p className="muted">{busy ? 'Training cannot be edited while the game advances.' : 'This date is locked.'}</p>
          : clearDay === selected.day ? <div className="action-row" role="group" aria-label="Confirm clearing training">
            <p>Remove all team and individual sessions for this date? This does not schedule rest.{!enabled && " Clearing this date also switches to monthly training."}</p>
            <button type="button" className="option-button" onClick={() => {
              onClear(selected.day); setClearDay(undefined);
              setFeedback('Team and player sessions cleared. This date stays empty unless you edit it or reapply a monthly preset.');
            }}>Confirm clear sessions</button>
            <button type="button" className="option-button" onClick={() => setClearDay(undefined)}>Keep sessions</button>
          </div>
          : <div className="action-row"><button type="button" className="option-button" onClick={() => {
            setFeedback(''); setClearDay(selected.day);
          }}>Clear team and player sessions</button></div>}
      </>}
      {feedback && <p className="muted team-training-status" role="status">{feedback}</p>}
    </section>}
    {view === 'team' && <section aria-label="Recent team training reports">
      <h4>Recent training reports</h4>
      {reportsNewest.length ? <ul className="team-training-reports">
        {reportsNewest.slice(0, 7).map((report, index) => <li key={`${report.day}:${report.period}:${index}`}>
          <strong>{report.coach} · {fixtureDate(report.day)} · {timeLabels[report.period]} · {report.title}</strong>
          <span>{report.detail}</span>
        </li>)}
      </ul> : <p className="muted">No team training completed yet.</p>}
    </section>}
  </section>;
}
