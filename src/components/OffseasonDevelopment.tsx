import { campOptions, WEAK_HAND_CAMP_FATIGUE } from '../game/individualDevelopment';
import type { Team } from '../types/basketball';

export function OffseasonDevelopment({ team, playerId, choose }: {
  team: Team; playerId?: string; choose: (playerId?: string) => void;
}) {
  const options = campOptions(team);
  const selected = options.find((option) => option.player.id === playerId);
  return <fieldset className="panel offseason-development">
    <legend>Individual development</legend>
    <label>Offseason plan{' '}
      <select value={selected?.player.id ?? ''} onChange={(event) => choose(event.target.value || undefined)}>
        <option value="">Rest · no camp</option>
        {options.map(({ player }) => <option key={player.id} value={player.id}>Weak-hand camp · {player.name}</option>)}
      </select>
    </label>
    {selected ? <p aria-live="polite">
      {selected.player.name} · {selected.hand === 'left' ? 'Left' : 'Right'}-hand dribbling {selected.before} → {selected.after} · {WEAK_HAND_CAMP_FATIGUE} fatigue at the start of Week 1.
    </p> : <p aria-live="polite">No rating change from camp. Start Week 1 without added camp fatigue.</p>}
    {!options.length && <p>No returning, healthy players have room to improve their weaker hand at this camp.</p>}
    {playerId && !selected && <p>The previous selection is no longer eligible. Rest is used unless you choose another player.</p>}
    <p className="muted">One place. The plan takes effect when you start the next season.</p>
  </fieldset>;
}
