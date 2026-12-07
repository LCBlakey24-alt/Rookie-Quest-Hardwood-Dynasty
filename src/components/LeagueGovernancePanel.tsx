import { useState } from 'react';
import { competitions, leagueGroups, type LeagueKey } from '../data/competitions';
import { leagueGovernance } from '../data/leagueGovernance';

export function LeagueGovernancePanel({ league }: { league: LeagueKey }) {
  const [view, setView] = useState(league);
  const ref = leagueGovernance[view];
  return <details className="panel" aria-label="League governance reference">
    <summary>League governance reference</summary>
    <p className="muted">Real-world models for the fictional competitions. This reference does not change a career’s rules or membership.</p>
    <label>Competition <select value={view} onChange={e => setView(e.target.value as LeagueKey)}>
      {leagueGroups.map(group => <optgroup key={group.zone} label={group.zone}>
        {group.keys.map(key => <option key={key} value={key}>{key} · {competitions[key].region}</option>)}
      </optgroup>)}
    </select></label>
    <ul>
      <li><strong>Who decides:</strong> {ref.authority}</li>
      <li><strong>Joining or moving up:</strong> {ref.route}</li>
      <li><strong>Implementation note:</strong> {ref.note}</li>
    </ul>
    <p>{ref.sources.map((source, index) => <span key={source.url}>{index ? ' · ' : ''}
      <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></span>)}</p>
  </details>;
}
