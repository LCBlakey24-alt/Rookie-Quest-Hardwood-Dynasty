import { Film, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { shotChartData } from '../game/shotChart';
import { reportPlayer } from '../game/matchPresentation';
import { markerShots, shotFilm, type RecordedShot, type ShotReel } from '../game/shotFilm';
import { shotZones, type ShotLine } from '../game/playerSkills';
import type { PlayerBoxScore } from '../game/simulateGame';
import { CourtDiagram, courtPositions } from './CourtDiagram';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { Replay } from './CourtReplay';
import type { CourtGame } from './TacticalCourt';
import '../styles/shot-film.css';

type Props = {
  shooting?: ShotLine;
  title?: string;
  result?: { teamId: string; players: PlayerBoxScore[]; recording?: CourtGame };
};

export function GameShotChart({ shooting, title = 'Game shot chart', result }: Props) {
  const [heat, setHeat] = useState(false);
  const [shooter, setShooter] = useState('');
  const [reel, setReel] = useState<ShotReel>();
  const watch = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const players = result?.players.filter(row => row.teamId === result.teamId && shotChartData(row.shooting)?.covered);
  const player = players?.find(row => row.playerId === shooter);
  const line = player?.shooting ?? shooting;
  const chart = shotChartData(line);
  if (!chart) return <p>Exact shot locations were not tracked for this appearance.</p>;
  if (!chart.covered) return <p>{chart.broadAttempts ? 'No field-goal attempts had a recorded location for this appearance.' : 'No field-goal attempts in this appearance.'}</p>;

  const recording = result?.recording;
  const side = recording && (recording.home.id === result?.teamId ? 'home' : recording.away.id === result?.teamId ? 'away' : undefined);
  const team = side && recording?.[side];
  const portrait = team && player && reportPlayer(team, player);
  const made = line && shotZones.reduce((sum, zone) => sum + line.zones[zone][0], 0);
  const shots = recording && side ? shotFilm(recording.frames, side, player?.playerId) : [];
  const spots = chart.data.map(row => ({ ...row, clips: shots.filter(shot => shot.spot === row.id) }));
  const peak = Math.max(...spots.map(row => row.attempts));
  function play(clips: RecordedShot[], button = watch.current, start = clips[0]?.position) {
    if (!clips.length) return;
    trigger.current = button;
    setReel({ shots: clips, start });
  }
  const heatButton = <button className="secondary-action" aria-pressed={heat} onClick={() => setHeat(val => !val)}>Shot heatmap</button>;
  return (
    <section className="gm-game-shot-chart" aria-label={title}>
      {team && side && made !== undefined ? <div className="shot-film-heading">
        {portrait ? <PlayerPortrait player={portrait} team={team} kitSide={recording?.kits?.[side] ?? side} compact decorative />
          : <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.miniLogoUrl ?? team.logoUrl} size={48} decorative />}
        <div><small>{title}</small><h4>{player?.playerName ?? team.name}</h4></div>
        <div><small>Field goals</small><b>{made} / {chart.broadAttempts}</b></div>
        <div><small>FG%</small><b>{Math.round(1000 * made / chart.broadAttempts) / 10}%</b></div>
      </div> : <h4>{title}</h4>}
      {players?.length ? <div className="shot-film-controls">
        <label>Shooter
          <select value={player?.playerId ?? ''} onChange={event => setShooter(event.target.value)}>
            <option value="">All players</option>
            {players.map(row => <option key={row.playerId} value={row.playerId}>{row.playerName}</option>)}
          </select>
        </label>
        {heatButton}
        {shots.length > 0 ? <button ref={watch} className="shot-film-watch" aria-haspopup="dialog" onClick={() => play(shots)}>
          <Film size={18} aria-hidden="true" />Watch {shots.length} {shots.length === 1 ? 'shot' : 'shots'}
        </button> : recording && <small>No shots recorded on film</small>}
      </div> : heatButton}
      <p>{chart.covered} of {chart.broadAttempts} field-goal attempts located · {heat
        ? 'Larger, hotter circles show more attempts. Numbers are attempts by zone.'
        : 'O made · X missed. Markers are grouped by court spot, not exact coordinates.'}
        {spots.some(s => s.clips.length) && ' Select a marker or location to replay recorded shots.'}</p>
      <div className="gm-court-layout">
        <CourtDiagram>
          {spots.map(({ id, made, attempts, clips }) => {
            const [x, y] = courtPositions[id];
            const open = clips.length ? () => play(clips) : undefined;
            if (heat) {
              const intensity = attempts / peak;
              return <g key={id} className={open && 'shot-film-spot'} onClick={open}>
                <circle cx={x} cy={y} r={12 + 7 * Math.sqrt(intensity)}
                  fill={intensity > .7 ? '#ff8b59' : intensity > .35 ? '#ffdb7f' : '#95dfe4'} />
                <text x={x} y={y + 5} fill="#0b1625" fontSize="15" fontWeight="800" textAnchor="middle">{attempts}</text>
              </g>;
            }
            // Small deterministic offsets separate attempts within the schematic zone.
            const shown = Math.min(20, attempts);
            const cols = Math.min(shown, 5);
            const markers = markerShots(clips, made, attempts);
            return <g key={id} className={'gm-shot-cluster' + (open ? ' shot-film-spot' : '')} onClick={open}>
              {open && <circle cx={x} cy={y} r="17" fill="transparent" />}
              {Array.from({ length: shown }, (_, i) => {
                const cx = x + (i % cols - (cols - 1) / 2) * 10;
                const cy = y + (Math.floor(i / cols) - (Math.ceil(shown / cols) - 1) / 2) * 10;
                const shot = markers[i];
                return <g key={i} onClick={shot && (event => {
                  event.stopPropagation();
                  play(clips, watch.current, shot.position);
                })}>
                  {shot && <rect x={cx-5} y={cy-5} width="10" height="10" fill="transparent" />}
                  {i < made
                    ? <circle cx={cx} cy={cy} r="3.8" className="gm-shot-made" />
                    : <path d={`M${cx - 3.5} ${cy - 3.5} l7 7 m-7 0 l7 -7`} className="gm-shot-missed" />}
                </g>;
              })}
              {attempts > shown && <text x={x} y={y + 25} textAnchor="middle">+{attempts - shown}</text>}
            </g>;
          })}
        </CourtDiagram>
        <div className="gm-court-readout">
          <h4>Makes / attempts</h4>
          <dl className="gm-core-list">
            {spots.map(({ id, label, made, attempts, clips }) => <div key={id} className="gm-core-row">
              <dt>{clips.length ? <button type="button" className="shot-film-location" aria-haspopup="dialog"
                aria-label={`Replay ${label} · ${clips.length} ${clips.length === 1 ? 'shot' : 'shots'}`}
                onClick={event => play(clips, event.currentTarget)}>
                <Play size={14} aria-hidden="true"/>{label}
              </button> : label}</dt><dd>{made} / {attempts}</dd>
            </div>)}
          </dl>
        </div>
      </div>
      {recording && reel && <Replay game={recording} reel={reel} close={() => {
        setReel(undefined);
        trigger.current?.focus({ preventScroll: true });
      }} />}
    </section>
  );
}
