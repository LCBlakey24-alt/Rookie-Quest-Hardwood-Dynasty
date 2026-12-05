import { useState } from 'react';
import { offensiveRoles, playerSkills, resolvedRole, skillLabels, type OffensiveRole, type Skill } from '../game/playerSkills';
import type { TacticalSettings } from '../game/tactics';
import type { Team } from '../types/basketball';

export function PlayerRolesPanel({ team, clubs, tactics, onChange }: {
  team: Team; clubs: Team[]; tactics: TacticalSettings; onChange: (value: TacticalSettings) => void;
}) {
  const players = clubs.flatMap((club) => club.roster.map((player) => ({ player, club })));
  const [left, setLeft] = useState('bristol-2');
  const [right, setRight] = useState('newcastle-1');
  const first = players.find(({ player }) => player.id === left) ?? players[0];
  const second = players.find(({ player }) => player.id === right) ?? players.at(-1);
  if (!first || !second) return null;
  const one = playerSkills(first.player);
  const two = playerSkills(second.player);
  return (
    <article className="panel" aria-label="Player ratings and roles">
      <h3>Player ratings and roles</h3>
      <p>Compare two players across the league. These are ability ratings out of 99, not match percentages.</p>
      <div className="option-row">
        <label>First player <select value={first.player.id} onChange={(e) => setLeft(e.target.value)}>
          {clubs.map((club) => <optgroup label={club.name} key={club.id}>{club.roster.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.overall} OVR</option>)}</optgroup>)}
        </select></label>
        <label>Second player <select value={second.player.id} onChange={(e) => setRight(e.target.value)}>
          {clubs.map((club) => <optgroup label={club.name} key={club.id}>{club.roster.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.overall} OVR</option>)}</optgroup>)}
        </select></label>
      </div>
      <p><strong>{first.player.name}</strong> ({first.player.overall} OVR) vs <strong>{second.player.name}</strong> ({second.player.overall} OVR)</p>
      <ul aria-label="Attribute comparison">
        {(Object.keys(skillLabels) as Skill[]).map((key) => <li key={key}>{skillLabels[key]}: {one[key]} vs {two[key]}</li>)}
      </ul>
      <details>
        <summary>Set offensive roles for {team.name}</summary>
        <p>Corner Spacer looks for corner threes. Lead Creator handles more possessions. Roll Big looks to finish at the rim. Auto uses each player’s profile.</p>
        <div className="assistant-notes">
          {team.roster.map((player) => {
            const assigned = tactics.playerRoles?.[player.id] ?? 'Automatic';
            const coach = resolvedRole(player);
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
              </label>
            );
          })}
        </div>
      </details>
    </article>
  );
}
