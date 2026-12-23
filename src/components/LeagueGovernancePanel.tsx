import { useState } from 'react';
import { competitions, leagueGroups, type LeagueKey } from '../data/competitions';
import { leagueGovernance } from '../data/leagueGovernance';

export function LeagueGovernancePanel({ league }: { league: LeagueKey }) {
  const [view, setView] = useState(league);
  const ref = leagueGovernance[view];
  return <details className="panel" aria-label="How each league is run">
    <summary>How each league is run</summary>
    <p className="muted">Background only. In your career, only the two Iberian divisions have promotion and relegation.</p>
    <label>Competition <select value={view} onChange={e => setView(e.target.value as LeagueKey)}>
      {leagueGroups.map(group => <optgroup key={group.zone} label={group.zone}>
        {group.keys.map(key => <option key={key} value={key}>{key} · {competitions[key].region}</option>)}
      </optgroup>)}
    </select></label>
    <ul>
      <li><strong>Who decides:</strong> {ref.authority}</li>
      <li><strong>Joining or moving up:</strong> {ref.route}</li>
    </ul>
  </details>;
}
