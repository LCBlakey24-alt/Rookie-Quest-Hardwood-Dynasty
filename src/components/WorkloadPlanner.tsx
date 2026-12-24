import { useState } from 'react';
import { StatsTable } from './StatsTable';
import { type FixtureWorkload, recentWorkload, workloadCapacity, workloadLimit, workloadRotation } from '../game/fixtureWorkload';
import { createDefaultRotation, regulationRotationMinutes } from '../game/rotation';
import type { SimulatedGameResult } from '../game/simulateGame';
import { gameFatigueChange } from '../game/playerCondition';
import type { TrainingFocus } from './TrainingScreen';
import type { Team } from '../types/basketball';

export function WorkloadPlanner({ team, fixtures, plans, results, onPlan, initialFixtureId, recoveryPlans, onRecovery, nextProjection }: {
  team: Team; fixtures: readonly { id: string; label: string; clearDays?: number }[];
  plans: Readonly<Record<string, FixtureWorkload>>; results: readonly SimulatedGameResult[];
  initialFixtureId?: string;
  nextProjection?: { id: string; team: Team; focus: TrainingFocus };
  recoveryPlans?: Readonly<Record<string, 'normal' | 'recovery'>>;
  onRecovery?: (fixtureId: string, mode: 'normal' | 'recovery') => void;
  onPlan: (fixtureId: string, plan: FixtureWorkload) => void;
}) {
  const [selection, setSelection] = useState<{ from?: string; id: string }>();
  const activeId = selection?.from === initialFixtureId ? selection?.id ?? initialFixtureId : initialFixtureId;
  const fixture = fixtures.find((row) => row.id === activeId) ?? fixtures[0];
  const regulation = regulationRotationMinutes(team);
  const recent = recentWorkload(team, results);
  if (!fixture) return <section id="staff-workload" tabIndex={-1} className="panel"><h2>Workload planner</h2><p>No upcoming fixtures in this window.</p></section>;
  const plan = plans[fixture.id] ?? {};
  const available = workloadCapacity(team, plan, regulation);
  const known = nextProjection?.id === fixture.id ? nextProjection : undefined;
  const modelTeam = known?.team ?? team;
  const baseline = new Map(modelTeam.roster.map(p => [p.id, p]));
  const projection = new Map(workloadRotation(modelTeam, createDefaultRotation(modelTeam), plan, regulation)
    .map(({playerId, minutes}) => [playerId, minutes]));
  const projectedFatigue = (id: string) => {
    const player = baseline.get(id);
    const impact = gameFatigueChange(projection.get(id) ?? 0, known?.focus ?? 'Balanced', player?.injury ?? null, regulation);
    return Math.round(Math.max(0, Math.min(99, (player?.fatigue ?? 0) + impact)));
  };
  function change(id: string, raw: string) {
    const next = { ...plan };
    if (!raw) delete next[id];
    else next[id] = Number(raw);
    onPlan(fixture.id, next);
  }
  return <section id="staff-workload" tabIndex={-1} className="panel" aria-label="Workload planner">
    <h2>Workload planner</h2>
    <label>Fixture <select aria-label="Workload fixture" value={fixture.id} onChange={(event) => setSelection({ from: initialFixtureId, id: event.target.value })}>
      {fixtures.map(({id,label,clearDays}) => <option key={id} value={id}>{label}{clearDays === undefined ? '' : ` · ${clearDays} clear days`}</option>)}
    </select></label>
    {onRecovery && <label>Prep <select aria-label="Fixture preparation" value={recoveryPlans?.[fixture.id] ?? 'normal'}
      onChange={(event) => onRecovery(fixture.id, event.target.value === 'recovery' ? 'recovery' : 'normal')}>
      <option value="normal">Use current preparation</option><option value="recovery">Prioritise recovery</option>
    </select></label>}
    <p className="muted">Blank = automatic. 0 = rest. Caps apply to Quick Sim and live matches, even when you delegate the rotation. Medical limits apply unless a shortage forces an emergency appearance.</p>
    {available < regulation * 5 && <p role="alert">This plan is {regulation * 5 - available} player-minutes short. Raise caps to avoid emergency minutes.</p>}
    <p className="muted">{known ? 'Fatigue estimate includes remaining prep and a default rotation within your limits, before overtime.' : 'Later fixtures use today’s condition as the starting point. The estimate excludes intervening games, prep and overtime.'}</p>
    <StatsTable label="Fixture minutes and projected fatigue" columns={['Player', recent.games === 1 ? 'Last game' : `Last ${recent.games || 3} games`, 'Fatigue now → est.', 'Medical', 'Fixture minutes cap']}>
      {team.roster.map((p) => <tr key={p.id}>
      <th scope="row">{p.name} · {p.position}</th>
      <td>{recent.games ? (recent.totals.get(p.id) ?? 0) + ' min' : '—'}</td><td>{Math.round(p.fatigue ?? 0)} → {projectedFatigue(p.id)}</td>
      <td>{p.injury ? `${p.injury.type} · ${workloadLimit(p, {}) || 'Rest'}${workloadLimit(p, {}) ? ' min max' : ''}` : '—'}</td>
      <td><input aria-label={`${p.name} fixture minutes cap`} type="number" min={0} max={regulation} step={1} placeholder="Auto"
        value={plan[p.id] ?? ''} onChange={(e) => { if (!e.target.value || e.target.validity.valid) change(p.id, e.target.value); }} /></td>
    </tr>)}
    </StatsTable>
  </section>;
}
