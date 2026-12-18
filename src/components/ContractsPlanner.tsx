import { useState } from 'react';
import { MIN_ROSTER_SIZE } from '../game/contracts';
import { MAX_RECOMMENDED_ROSTER_SIZE } from '../game/freeAgents';
import { seasonPayroll } from '../game/seasonPayroll';
import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { useCurrency } from './useCurrency';
import './contracts-planner.css';

type Props = { team: Team; season: number; history: CareerHistory; onOpenMarket: () => void };
const targets = Array.from({ length: MAX_RECOMMENDED_ROSTER_SIZE - MIN_ROSTER_SIZE + 1 }, (_, index) => MIN_ROSTER_SIZE + index);

export function ContractsPlanner({ team, season, history, onOpenMarket }: Props) {
  const { exact, code } = useCurrency();
  const [target, setTarget] = useState<number>();
  const plan = seasonPayroll(team, history, season, target);
  const over = plan.room < 0;
  const minimum = plan.required === 0 ? `${MIN_ROSTER_SIZE}-player minimum covered`
    : plan.size === MIN_ROSTER_SIZE ? 'League minimum' : `${plan.required} needed for the ${MIN_ROSTER_SIZE}-player minimum`;
  return (
    <article className="panel contracts-planner" aria-label="Next season payroll">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Season {season + 1} · Annual wages · {code}</p>
          <h3>Payroll planner</h3>
        </div>
        <label>Squad target
          <select value={plan.size} onChange={event => setTarget(Number(event.target.value))}>
            {targets.map(size => <option key={size} value={size}>{size} players</option>)}
          </select>
        </label>
      </div>
      <dl aria-live="polite">
        <div><dt>Projected squad</dt><dd>{plan.players} {plan.players === 1 ? 'player' : 'players'}</dd></div>
        <div><dt>Projected payroll</dt><dd>{exact(plan.wages)}</dd></div>
        <div><dt>{over ? 'Over budget' : 'Budget left'}</dt><dd data-over={over || undefined}>{exact(Math.abs(plan.room))}</dd></div>
        <div><dt>Average per opening</dt><dd>{plan.perPlace === undefined ? '—' : exact(plan.perPlace)}</dd></div>
      </dl>
      <div className="payroll-track" aria-hidden="true">
        <span style={{ width: Math.min(100, plan.wages / plan.budget * 100) + '%' }} />
      </div>
      <div className="payroll-guidance">
        <div>
          <p><strong>{plan.places ? `${plan.places} more to reach ${plan.size}` : 'Squad target met'}</strong> · {minimum}</p>
          <p className="muted">Based on the current {exact(plan.budget)} signing budget. Funding can change next season.</p>
          {plan.draftPlayers > 0 && <p>Includes {exact(plan.committed)} in contracts and {exact(plan.draftWages)} for {plan.draftPlayers} projected draft {plan.draftPlayers === 1 ? 'addition' : 'additions'}.</p>}
          {plan.draftPlayers > 0 && <p>New signings take priority. You keep the rights to picks who miss out on a place.</p>}
          {plan.draftPending && <p>New picks enter the forecast when the draft closes.</p>}
          {plan.required > 0 && <p>Low-cost offseason cover may qualify for a board exception.</p>}
        </div>
        <button type="button" className="secondary-action" onClick={onOpenMarket}>Browse free agents</button>
      </div>
      <details>
        <summary>How the estimate works</summary>
        <p>Signed renewals replace expiring salaries. The forecast excludes unsigned offers, expiring deals ({plan.expiring}) and retirements ({plan.retiring}).
          {plan.draftPlayers > 0 && ' Draft wages count only when a player fits on the roster.'}</p>
        <p>The target splits available room evenly across open places. It changes this estimate only. Individual offers still need approval.</p>
      </details>
    </article>
  );
}
