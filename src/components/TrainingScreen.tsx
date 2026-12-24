import { FOCUS_LABELS, INDIVIDUAL_DAY, PRACTICE_EFFECTS, type CalendarMode, type ManagerRoutine } from '../game/managerRoutine';
import { routineWording } from '../game/routineWording';
import { weakHandCampCandidate } from '../game/individualDevelopment';
import { dutyLead } from '../game/staffDepartment';
import { INDIVIDUAL_FATIGUE, INDIVIDUAL_FATIGUE_LIMIT, handPracticeLine, individualTrainingBlock, type IndividualPlan } from '../game/weeklyHandTraining';
import type { Team } from '../types/basketball';
import { Check, HeartPulse, Scale, Shield, Swords } from 'lucide-react';
import { Meter } from './Figures';
import { PlayerPortrait } from './PlayerPortrait';

export type TrainingFocus = 'Balanced' | 'Offense' | 'Defense' | 'Conditioning';

type TrainingScreenProps = {
  team: Team;
  trainingFocus: TrainingFocus;
  routine: ManagerRoutine;
  preparationDue: boolean;
  /** The club's calendar: weekdays in Britain, prep slots elsewhere. */
  mode?: CalendarMode;
  onIndividualPlan: (plan?: IndividualPlan) => void;
  onTrainingFocusChange: (focus: TrainingFocus) => void;
};

const focusIcons = { Balanced: Scale, Offense: Swords, Defense: Shield, Conditioning: HeartPulse } satisfies Record<TrainingFocus, unknown>;

const changeLabel = (value: number, label: string) => `${value > 0 ? '+' : '−'}${Math.abs(value)} ${label}`;

export function TrainingScreen({ team, trainingFocus, routine, preparationDue, mode, onIndividualPlan, onTrainingFocusChange }: TrainingScreenProps) {
  const wording = routineWording(mode);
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
          <p className="eyebrow">Squad · Practice</p>
          <h3>{wording.routine}</h3>
          <p className="muted">{tired} at high fatigue (65+) · {injured} injured</p>
        </div>
      </header>
      <article className="panel tactics-panel">
        <div className="panel-header"><div><h3>Default practice focus</h3><p className="muted">{wording.defaultApplies}</p></div></div>
        <div className="practice-cards">
          {(Object.keys(FOCUS_LABELS) as TrainingFocus[]).map((focus) => {
            const { form, morale, fatigue } = PRACTICE_EFFECTS[focus];
            const effects = [form && changeLabel(form, 'form'), morale && changeLabel(morale, 'morale'), fatigue && changeLabel(fatigue, 'fatigue'),
              focus === 'Offense' && 'Attack preparation', focus === 'Defense' && 'Defence preparation'].filter((effect): effect is string => Boolean(effect));
            const active = trainingFocus === focus;
            const Icon = focusIcons[focus];
            return <button type="button" key={focus} className={active ? 'option-button practice-card active' : 'option-button practice-card'} aria-pressed={active}
              aria-label={`Default practice: ${FOCUS_LABELS[focus]}`} aria-describedby={`practice-effects-${focus}`} onClick={() => onTrainingFocusChange(focus)}>
              <Icon size={26} strokeWidth={1.8} aria-hidden="true" />
              <strong>{FOCUS_LABELS[focus]}</strong>
              <span id={`practice-effects-${focus}`} className="practice-effects">{effects.map((effect) => <span key={effect}>{effect}</span>)}</span>
              {active && <Check className="practice-tick" size={18} strokeWidth={3} aria-hidden="true" />}
            </button>;
          })}
        </div>
      </article>
      <article className="panel tactics-panel" aria-label="Individual training">
        <div className="panel-header"><h3>{wording.individualHeading}</h3></div>
        <p className="muted">One weak-hand dribbling session. +1 weak-hand handling, +{INDIVIDUAL_FATIGUE} fatigue. Players who are injured or at {INDIVIDUAL_FATIGUE_LIMIT}+ fatigue skip it.</p>
        {canPlan && <label>
          {wording.individualAssignment}{' '}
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
          : !canPlan && <p className="muted">{preparationDue ? wording.individualPassed : 'Available when the club is preparing for a game.'}</p>}
      </article>
      <article className="panel tactics-panel">
        <div className="panel-header"><h3>Squad freshness</h3><span className="muted">Most tired first</span></div>
        <ul className="freshness-list">
          {[...team.roster].sort((a, b) => Number(Boolean(b.injury)) - Number(Boolean(a.injury)) || (b.fatigue ?? 0) - (a.fatigue ?? 0)).map((player) => <li key={player.id}>
            <PlayerPortrait player={player} team={team} compact decorative />
            <span><strong>{player.name}</strong><small className={player.injury ? 'injury' : 'muted'}>{player.injury ? 'Injured' : `${player.fatigue ?? 0} fatigue`}</small>
              <Meter value={player.fatigue ?? 0} mark={65} tone={(player.fatigue ?? 0) >= 65 ? 'poor' : undefined} /></span>
          </li>)}
        </ul>
      </article>
    </section>
  );
}
