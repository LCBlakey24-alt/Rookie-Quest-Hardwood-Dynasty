import { FOCUS_LABELS, INDIVIDUAL_DAY, PRACTICE_EFFECTS, type ManagerRoutine } from '../game/managerRoutine';
import { weakHandCampCandidate } from '../game/individualDevelopment';
import { dutyLead } from '../game/staffDepartment';
import { INDIVIDUAL_FATIGUE, INDIVIDUAL_FATIGUE_LIMIT, handPracticeLine, individualTrainingBlock, type IndividualPlan } from '../game/weeklyHandTraining';
import type { Team } from '../types/basketball';

export type TrainingFocus = 'Balanced' | 'Offense' | 'Defense' | 'Conditioning';

type TrainingScreenProps = {
  team: Team;
  trainingFocus: TrainingFocus;
  routine: ManagerRoutine;
  preparationDue: boolean;
  onIndividualPlan: (plan?: IndividualPlan) => void;
  onTrainingFocusChange: (focus: TrainingFocus) => void;
};

const changeLabel = (value: number, label: string) => `${value > 0 ? '+' : '−'}${Math.abs(value)} ${label}`;

export function TrainingScreen({ team, trainingFocus, routine, preparationDue, onIndividualPlan, onTrainingFocusChange }: TrainingScreenProps) {
  const tired = team.roster.filter((player) => (player.fatigue ?? 0) >= 65).length;
  const injured = team.roster.filter((player) => player.injury).length;
  const coach = dutyLead(routine.department, 'training').member.name;
  const selectedId = routine.individual && 'playerId' in routine.individual ? routine.individual.playerId : '';
  const value = selectedId ? `player:${selectedId}` : routine.individual ? 'staff' : '';
  const result = routine.completed.find(({ slot }) => slot === 'thursday')?.individual;
  const canPlan = preparationDue && routine.day <= INDIVIDUAL_DAY;
  return (
    <section className="tactics-screen">
      <header className="screen-heading">
        <div>
          <h3>Weekly training</h3>
          <p className="muted">{tired} at 65+ fatigue · {injured} injured</p>
        </div>
      </header>
      <article className="panel tactics-panel" aria-label="Individual training">
        <h4>Individual training · Thursday</h4>
        <p className="muted">One weak-hand dribbling session. An eligible player gains 1 point and takes on {INDIVIDUAL_FATIGUE} extra fatigue at practice. Injured players and those at {INDIVIDUAL_FATIGUE_LIMIT}+ fatigue skip it.</p>
        {canPlan && <label>
          Thursday assignment{' '}
          <select value={value} onChange={(event) => {
            const next = event.target.value;
            onIndividualPlan(next === 'staff' ? { delegate: true } : next.startsWith('player:') ? { playerId: next.slice(7) } : undefined);
          }}>
            <option value="">No extra session</option>
            <option value="staff">Let {coach} choose at practice</option>
            {selectedId && !team.roster.some(({ id }) => id === selectedId) && <option value={value}>Player no longer at club</option>}
            {team.roster.map((p) => {
              const blocked = individualTrainingBlock(p);
              const { hand, before } = weakHandCampCandidate(p);
              return <option key={p.id} value={`player:${p.id}`} disabled={Boolean(blocked)}>
                {p.name} · {blocked ?? `${hand === 'left' ? 'L' : 'R'} ${before}`}
              </option>;
            })}
          </select>
        </label>}
        {result ? <p role="status">{handPracticeLine(result)}</p>
          : !canPlan && <p className="muted">{preparationDue ? 'This week’s Thursday session has passed.' : 'Available when the club is preparing for a game.'}</p>}
      </article>
      <article className="panel tactics-panel">
        <h4>Default practice focus</h4>
        <p className="muted">Tuesday and Thursday unless overridden in the dashboard’s Today card or delegated to staff. Effects are per session, before rating limits.</p>
        <div className="tactical-control-list">
          {(Object.keys(FOCUS_LABELS) as TrainingFocus[]).map((focus) => {
            const { form, morale, fatigue } = PRACTICE_EFFECTS[focus];
            const effects = [form && changeLabel(form, 'form'), morale && changeLabel(morale, 'morale'), fatigue && changeLabel(fatigue, 'fatigue'),
              focus === 'Offense' && 'Attack preparation', focus === 'Defense' && 'Defence preparation'].filter(Boolean).join(' · ');
            const active = trainingFocus === focus;
            return <div className="tactical-control" key={focus}>
              <div><strong>{FOCUS_LABELS[focus]}</strong><span>{effects}</span></div>
              <button type="button" className={active ? 'option-button active' : 'option-button'} aria-pressed={active}
                aria-label={`Default practice: ${FOCUS_LABELS[focus]}`} onClick={() => onTrainingFocusChange(focus)}>
                {active ? 'Selected' : 'Select'}
              </button>
            </div>;
          })}
        </div>
      </article>
    </section>
  );
}
