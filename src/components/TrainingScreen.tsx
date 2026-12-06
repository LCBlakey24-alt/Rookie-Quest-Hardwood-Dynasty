import { FOCUS_LABELS, PRACTICE_EFFECTS } from '../game/managerRoutine';
import type { Team } from '../types/basketball';

export type TrainingFocus = 'Balanced' | 'Offense' | 'Defense' | 'Conditioning';

type TrainingScreenProps = {
  team: Team;
  trainingFocus: TrainingFocus;
  onTrainingFocusChange: (focus: TrainingFocus) => void;
};

const changeLabel = (value: number, label: string) => `${value > 0 ? '+' : '−'}${Math.abs(value)} ${label}`;

export function TrainingScreen({ team, trainingFocus, onTrainingFocusChange }: TrainingScreenProps) {
  const tired = team.roster.filter((player) => (player.fatigue ?? 0) >= 65).length;
  const injured = team.roster.filter((player) => player.injury).length;
  return (
    <section className="tactics-screen">
      <header className="screen-heading">
        <div>
          <h3>Weekly training</h3>
          <p className="muted">{tired} at 65+ fatigue · {injured} injured</p>
        </div>
      </header>
      <article className="panel tactics-panel">
        <h4>Default practice focus</h4>
        <p className="muted">Tuesday and Thursday unless overridden in Club routine or delegated to staff. Effects are per session, before rating limits.</p>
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
