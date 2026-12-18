import { ArrowRight, Columns2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { playerSkills, skillLabels, type Skill } from '../game/playerSkills';
import type { SeasonPlayerRow } from '../game/seasonPlayerStats';
import type { Player, RotationEntry, Team } from '../types/basketball';
import { PlayerPortrait } from './PlayerPortrait';

type Props = {
  team: Team;
  roster: Player[];
  first?: Player;
  plan: ReadonlyMap<string, RotationEntry>;
  lines: ReadonlyMap<string, SeasonPlayerRow>;
  season: number;
  openTactics: () => void;
};

const skills = Object.keys(skillLabels) as Skill[];

export function RosterComparison({ team, roster, first, plan, lines, season, openTactics }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pair, setPair] = useState<[string, string]>();
  const left = roster.find(player => player.id === pair?.[0]);
  const right = roster.find(player => player.id === pair?.[1]);

  function compare() {
    const selected = first ?? roster[0];
    const alternative = roster.find(player => player.position === selected.position && player.id !== selected.id)
      ?? roster.find(player => player.id !== selected.id);
    if (!alternative) return;
    setPair([selected.id, alternative.id]);
    dialog.current?.showModal();
  }

  return <>
    <button type="button" className="primary-action roster-compare-button" aria-haspopup="dialog" disabled={roster.length < 2}
      onClick={event => { event.currentTarget.focus({ preventScroll: true }); compare(); }}>
      <Columns2 size={17} aria-hidden="true" /> Compare players
    </button>
    <dialog className="roster-compare" ref={dialog} aria-labelledby="roster-compare-title" onClose={() => setPair(undefined)}>
      <header>
        <div>
          <p className="eyebrow">{team.name} · Season {season}</p>
          <h2 id="roster-compare-title">Compare players</h2>
        </div>
        <button type="button" className="option-button" aria-label="Close comparison" onClick={() => dialog.current?.close()}>
          <X size={19} aria-hidden="true" />
        </button>
      </header>
      {left && right && <>
        <div className="roster-duo">
          {[left, right].map((player, i) => (
            <div key={i} className="roster-side">
              <select aria-label={i === 0 ? 'First player' : 'Second player'} value={player.id}
                onChange={event => setPair(i === 0 ? [event.target.value, right.id] : [left.id, event.target.value])}>
                {roster.map(p => <option key={p.id} value={p.id} disabled={p.id === (i ? left : right).id}>{p.name} · {p.position}</option>)}
              </select>
              <PlayerSide team={team} player={player} slot={plan.get(player.id)!} line={lines.get(player.id)} />
            </div>
          ))}
        </div>
        <SkillMatchup left={left} right={right} />
        <footer>
          <span>League averages for this club.{(!lines.has(left.id) || !lines.has(right.id)) && ' A dash means no appearances.'}</span>
          <button className="primary-action" type="button" onClick={() => { dialog.current?.close(); openTactics(); }}>
            Open tactics <ArrowRight size={16} aria-hidden="true" />
          </button>
        </footer>
      </>}
    </dialog>
  </>;
}

function PlayerSide({ team, player, slot, line }: { team: Team; player: Player; slot: RotationEntry; line?: SeasonPlayerRow }) {
  const fatigue = player.fatigue ?? 0;
  const status = player.injury?.type ?? (fatigue >= 65 ? 'Tired' : 'Available');
  return <>
    <div className="roster-player-block">
      <PlayerPortrait key={player.id} player={player} team={team} decorative />
      <div>
        <strong>{player.name}</strong>
        <span>{player.position} · {player.archetype} · Age {player.age}</span>
        <span className="roster-rating"><b>{player.overall}</b> OVR &nbsp; <b>{player.potential}</b> POT</span>
      </div>
    </div>
    <div className="roster-availability">
      <strong>{slot.isStarter ? 'Starter' : 'Bench'} · {slot.minutes} min</strong>
      <span data-alert={Boolean(player.injury) || fatigue >= 65}>{status}</span>
      <span>Form {player.form} · Fatigue {fatigue} · Morale {player.morale}</span>
    </div>
    <dl className="roster-averages">
      <div><dt>GP</dt><dd>{line?.games ?? 0}</dd></div>
      <div><dt>MPG</dt><dd>{line ? (line.minutes / line.games).toFixed(1) : '—'}</dd></div>
      <div><dt>PPG</dt><dd>{line ? (line.points / line.games).toFixed(1) : '—'}</dd></div>
      <div><dt>RPG</dt><dd>{line ? (line.rebounds / line.games).toFixed(1) : '—'}</dd></div>
      <div><dt>APG</dt><dd>{line ? (line.assists / line.games).toFixed(1) : '—'}</dd></div>
    </dl>
  </>;
}

function SkillMatchup({ left, right }: { left: Player; right: Player }) {
  const a = playerSkills(left);
  const b = playerSkills(right);
  return <div className="roster-skills">
    {skills.map(skill => <div key={skill} role="img"
      aria-label={`${skillLabels[skill]}. ${left.name} ${a[skill]}, ${right.name} ${b[skill]}`}>
      <strong data-leader={a[skill] > b[skill]}>{a[skill]}</strong>
      <span aria-hidden="true"><i style={{ width: `${a[skill]}%` }} /></span>
      <span>{skillLabels[skill]}</span>
      <span aria-hidden="true"><i style={{ width: `${b[skill]}%` }} /></span>
      <strong data-leader={b[skill] > a[skill]}>{b[skill]}</strong>
    </div>)}
  </div>;
}
