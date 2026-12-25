import { useState } from 'react';
import { offensiveRoles, playerSkills, resolvedRole, skillLabels, type OffensiveRole, type Skill } from '../game/playerSkills';
import { offensiveFitReport, preferenceLabel } from '../game/playerRoleFit';
import type { TacticalSettings } from '../game/tactics';
import type { Team } from '../types/basketball';

const comparisonGroups = [
  { title: 'Shooting and finishing', keys: ['finish', 'paint', 'mid', 'corner', 'above', 'freeThrow'] },
  { title: 'Handle and passing', keys: ['handle', 'pass'] },
  { title: 'Defence and rebounding', keys: ['perimeter', 'protect', 'offensiveBoard', 'defensiveBoard'] },
] satisfies { title: string; keys: Skill[] }[];

export function PlayerRolesPanel({ team, tactics, onChange }: {
  team: Team; tactics: TacticalSettings; onChange: (value: TacticalSettings) => void;
}) {
  const players = team.roster;
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [view,setView]=useState<'Compare'|'Set roles'>('Compare');
  const [groupIndex,setGroupIndex]=useState(0);
  const [rolePlayer,setRolePlayer]=useState('');
  const comparisonPages=comparisonGroups.flatMap(group=>Array.from({length:Math.ceil(group.keys.length/3)},(_,i)=>({title:group.title,keys:group.keys.slice(i*3,i*3+3)})));
  const group=comparisonPages[groupIndex];

  const first = players.find((player) => player.id === left) ?? players[0];
  const second = players.find((player) => player.id === right && player.id !== first?.id) ?? players.find((player) => player.id !== first?.id);
  if (!first || !second) return null;
  const one = playerSkills(first);
  const two = playerSkills(second);
  return (
    <article className="panel player-rating-panel" aria-label="Player ratings and roles">
      <h3>Offensive roles and player comparison</h3>
      <nav className="playbook-tabs" aria-label="Player roles views">{(['Compare','Set roles'] as const).map(v=><button className={view===v?'option-button active':'option-button'} type="button" key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</nav>
      {view==='Compare'&&<div className="role-comparison">

        <div className="option-row">
          <label>First player <select value={first.id} onChange={(e) => setLeft(e.target.value)}>
            {players.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.overall} OVR</option>)}
          </select></label>
          <label>Second player <select value={second.id} onChange={(e) => setRight(e.target.value)}>
            {players.filter((p) => p.id !== first.id).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.overall} OVR</option>)}
          </select></label>
        </div>
        <table className="player-rating-table" aria-label="Attribute comparison">
          <thead><tr>
            <th scope="col">Rating · out of 99</th>
            <th scope="col"><strong>{first.name}</strong><small>{first.position} · {first.overall} OVR</small></th>
            <th scope="col"><strong>{second.name}</strong><small>{second.position} · {second.overall} OVR</small></th>
          </tr></thead>
          {<tbody key={group.title}>
            <tr className="player-rating-group"><th scope="rowgroup" colSpan={3}>{group.title}</th></tr>
            {group.keys.map((key) => (
              <tr key={key}><th scope="row">{skillLabels[key]}</th><td className={one[key] > two[key] ? 'rating-leader' : ''}>{one[key]}</td><td className={two[key] > one[key] ? 'rating-leader' : ''}>{two[key]}</td></tr>
            ))}
          </tbody>}
        </table>
        <nav className="playbook-choices" aria-label="Attribute comparison pages"><button type="button" className="option-button" disabled={groupIndex===0} onClick={()=>setGroupIndex(i=>i-1)}>Previous ratings</button><span>{groupIndex+1} / {comparisonPages.length}</span><button type="button" className="option-button" disabled={groupIndex===comparisonPages.length-1} onClick={()=>setGroupIndex(i=>i+1)}>Next ratings</button></nav>
      </div>}
      {view==='Set roles'&&<div className="role-editor">
        <label>Choose player <select aria-label="Choose role player" value={players.find(p=>p.id===rolePlayer)?.id??first.id} onChange={e=>setRolePlayer(e.target.value)}>{players.map(p=><option key={p.id} value={p.id}>{p.name} · {p.position}</option>)}</select></label>
        <p>Corner Spacer looks for corner threes. Lead Creator handles more possessions. Roll Big looks to finish at the rim. Auto respects the player's agreed preference. See the dressing room for a possible style discussion. All ratings are coaching evidence.</p>
        <div className="assistant-notes">
          {[players.find(p=>p.id===rolePlayer)??first].map((player) => {
            const assigned = tactics.playerRoles?.[player.id] ?? 'Automatic';
            const coach = resolvedRole(player,undefined,true);
            const fit = offensiveFitReport(player);
            return (
              <label key={player.id}>
                {player.name} offensive role{' '}
                <select aria-label={`${player.name} offensive role`} value={assigned} onChange={(e) => {
                  const role = e.target.value as OffensiveRole;
                  const playerRoles = { ...tactics.playerRoles };
                  if (role === 'Automatic') delete playerRoles[player.id];
                  else playerRoles[player.id] = role;
                  onChange({ ...tactics, playerRoles });
                }}>
                  {offensiveRoles.map((name) => <option key={name} value={name}>{name === 'Automatic' && coach !== name ? `Automatic (${coach})` : name}</option>)}
                </select>
                <small className="muted">Prefers {preferenceLabel(fit.preferred)} · strongest fit {preferenceLabel(fit.best.role)} ({Math.round(fit.best.fit)}/99)</small>
              </label>
            );
          })}
        </div>
      </div>}
    </article>
  );
}
