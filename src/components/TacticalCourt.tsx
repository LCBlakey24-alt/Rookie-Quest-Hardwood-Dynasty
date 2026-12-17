import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Crosshair, Radio } from 'lucide-react';
import { clubStrip } from '../game/clubVisuals';
import { regulationPeriods, type CompetitionRulesId } from '../game/competitionRules';
import { courtSpots } from '../game/courtSkills';
import { ballPath, playerPath, playScene, tipScene, type Point, type Scene, type Side } from '../game/courtMotion';
import type { CourtAction, CourtFrame } from '../game/courtTape';
import type { KitPair } from '../game/fixtureUniforms';
import type { PlayerBoxScore } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { CourtFloor } from './CourtFloor';
import { PlayerPortrait } from './PlayerPortrait';
import '../styles/tactical-court.css';

export type CourtGame = {
  home: Team; away: Team; kits?: KitPair; rules?: CompetitionRulesId; neutral?: boolean;
  lines: readonly string[]; frames: readonly CourtFrame[];
  box?: PlayerBoxScore[];
};
type Props = CourtGame & {
  position: number; starters?: Pick<CourtFrame, Side>; quiet: boolean;
  paused: boolean; duration: number; replay?: boolean; iteration?: number; controls?: ReactNode;
  subSide?: Side; onSelect?: (id: string, side: Side) => void;
};
const translate = ([x,y]: Point) => `translate(${x}px,${y}px)`;
const teams: Side[] = ['home','away'];
const labels: Record<CourtAction['kind'],string> = {
  make: 'Basket', miss: 'Missed shot', block: 'Block', turnover: 'Turnover',
  steal: 'Steal', foul: 'Defensive foul', freeThrows: 'Free throws',
  rebound: 'Rebound', substitution: 'Substitution',
};

function playLabel(a: CourtAction) {
  if (a.kind === 'make') return a.points === 3 ? 'Three-pointer' : 'Two-pointer';
  if (a.kind === 'rebound') return a.offensive ? 'Offensive rebound' : 'Defensive rebound';
  return labels[a.kind];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts[0].slice(0,1) + (parts.length > 1 ? parts.at(-1)![0] : parts[0].slice(1,2))).toUpperCase();
}

// Browser timelines interpolate SVG geometry without rendering React or
// advancing the simulation on every animation frame. The DOM rests on the
// actual endpoint so pausing, seeking and reduced motion have static fallbacks.
function useMovement(frame: CourtFrame | undefined, before: Scene, scene: Scene, duration: number, quiet: boolean, paused: boolean, iteration = 0) {
  const layer = useRef<SVGGElement>(null);
  const active = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const group = layer.current;
    if (!group || !frame || quiet || !group.animate) return;
    const animations: Animation[] = [];
    function move(selector: string, frames: Keyframe[]) {
      const node = group?.querySelector(selector);
      if (node && frames.length) animations.push(node.animate(frames, { duration: duration * .94 }));
    }
    scene.tokens.forEach((token,i) => {
      const steps = playerPath(token,before,scene).map(({at,offset}) => ({transform:translate(at),offset}));
      move(`[data-runner="${i}"]`, [...steps,{...steps.at(-1)!,offset:1}]);
    });
    const ball = ballPath(before,scene);
    if (ball.length) {
      move('[data-ball]', ball.map(({at,offset,height}) => ({
        offset, transform: translate([at[0],at[1]-height]) + ` scale(${1+height/108}) rotate(${offset*720}deg)`,
      })));
      move('[data-shadow]',ball.map(({at,offset,height}) => ({
        offset, opacity: .55-height*.005, transform: translate(at),
      })));
    }
    move('[data-trace]',[{strokeDashoffset:1,opacity:0},{offset:.54,strokeDashoffset:1,opacity:.95},{offset:1,strokeDashoffset:0,opacity:.8}]);
    if (frame.action.points) move('[data-flash]',[
      {opacity:0,offset:0},{opacity:0,offset:.84},{opacity:1,offset:.93},{opacity:0,offset:1},
    ]);
    active.current = animations;
    return () => { animations.forEach(anim => anim.cancel()); active.current = []; };
    // A new feed index starts a play. Re-renders from the clock and controls
    // must never restart the current play or replay an already recorded shot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame?.index, quiet, iteration]);
  useLayoutEffect(() => {
    for (const anim of active.current) {
      const progress = anim.effect?.getComputedTiming().progress;
      if (progress == null || anim.playState === 'finished') continue;
      anim.effect?.updateTiming({duration: duration * .94});
      anim.currentTime = progress * duration * .94;
    }
  }, [duration]);
  useLayoutEffect(() => {
    for (const anim of active.current) {
      if (quiet || (paused && anim.currentTime === 0)) anim.finish();
      else if (paused && anim.playState === 'running') anim.pause();
      else if (!paused && anim.playState === 'paused') anim.play();
    }
  }, [paused, quiet, frame?.index, iteration]);
  return layer;
}

export function TacticalCourt(props: Props) {
  const { home, away, frames, position, kits, lines, box, quiet, paused, replay, controls, onSelect } = props;
  const [closeUp,setCloseUp] = useState(false);
  const uid = useId();
  const frame = frames[position];
  const prior = frames[position-1];
  const half = regulationPeriods(props.rules)/2;
  const fives = props.starters ?? frame ?? {home:[],away:[]};
  const scene = frame ? playScene(frame,half) : tipScene(fives);
  const previous = prior ? playScene(prior,half) : tipScene(fives);
  const layer = useMovement(frame,previous,scene,props.duration,quiet,paused,props.iteration);
  const a = frame?.action;
  const focusId = a?.kind === 'substitution' ? a.secondaryId ?? a.playerId : a?.playerId;
  const focus = a && props[a.side].roster.find(player => player.id === focusId);
  const colours = {
    home: clubStrip(home,kits?.home ?? 'home'),
    away: clubStrip(away,kits?.away ?? 'away'),
  };
  const nameOf = (id: string, side: Side) => box?.find(row => row.playerId === id && row.teamId === props[side].id)?.playerName ??
    props[side].roster.find(p => p.id === id)?.name ?? 'Player';
  const stamp = frame && lines[frame.index].split(' · ');
  const spot = a?.spot && courtSpots.find(s => s.id === a.spot)?.label;
  const aimed = a && ['make','miss','freeThrows','block'].includes(a.kind);
  const arc = aimed && ballPath(previous,scene).filter(step => step.offset >= .57);
  const ball = scene.ball;
  // Keep the release as well as the hoop in shot for corner threes.
  const focalY = scene.tokens.find(t => t.id === focusId)?.at[1] ?? ball[1];
  const cam = closeUp && scene.attack ? `scale(1.32) translate(${scene.right ? -119 : 119}px, ${Math.min(64,Math.max(-64,(273-focalY)*.32))}px)` : 'none';
  return <div className="court-stage">
    <div className="court-visual">
      <div className="court-hud">
        <span className="court-bug" data-replay={!!replay}><Radio size={16} aria-hidden="true"/>{replay ? 'Replay' : 'Tactical court'}</span>
        {teams.map(side => <span key={side} title={props[side].name}>
          <i data-side={side} style={{background:colours[side].body}}/>{props[side].shortName}
          {replay && <b>{side === 'home' ? frame.homeScore : frame.awayScore}</b>}
        </span>)}
        <button type="button" aria-pressed={closeUp} onClick={() => setCloseUp(v => !v)}>
          <Crosshair size={15} aria-hidden="true"/> Follow ball
        </button>
      </div>
      <div className="court-lens">
        <svg viewBox="0 0 1000 546" role="img" aria-label={`${home.name} and ${away.name} · Illustrated court`}
          style={{transform:cam,transition:quiet || paused ? 'none' : `transform ${Math.min(610,props.duration*.48)}ms ease-in-out`}}>
          <defs>
            <radialGradient id={uid+'ball'} cx=".3" cy=".2" r=".82">
              <stop stopColor="#ffd786"/><stop offset=".47" stopColor="#ff862c"/><stop offset="1" stopColor="#b53c0f"/>
            </radialGradient>
            <linearGradient id={uid+'gloss'} x2="0" y2="1">
              <stop stopColor="#fff" stopOpacity=".36"/><stop offset=".54" stopColor="#fff" stopOpacity="0"/>
              <stop offset="1" stopColor="#000" stopOpacity=".33"/>
            </linearGradient>
          </defs>
          <CourtFloor home={home} neutral={props.neutral} />
          <g ref={layer}>
            {arc && <polyline points={arc.map(({at,height}) => at[0]+','+(at[1]-height)).join(' ')}
              pathLength={1} data-trace="" fill="none" stroke="#243040" strokeWidth="4" strokeLinecap="round" strokeDasharray="1" opacity=".8"/>}
            {scene.tokens.map(({id, side, at},i) => {
              const kit = colours[side];
              const isActor = a?.side === side && focusId === id;
              const name = nameOf(id,side);
              const radius = side === 'home' ? 22 : 8;
              return <g data-runner={i} data-side={side} data-player={id} key={side+id} style={{transform: translate(at)}}
                data-sub={onSelect && side === props.subSide ? true : undefined}
                onClick={onSelect && (() => onSelect(id,side))}>
                <title>{props[side].shortName} · {name}</title>
                <ellipse cy="10" rx="23" ry="17" fill="#211506" opacity=".37"/>
                {isActor && <circle r="29" fill="none" stroke="white" strokeWidth="4" strokeDasharray="19 4"/>}
                <rect x="-22" y="-22" width="44" height="44" rx={radius} fill={kit.body} stroke="#091421" strokeWidth="4"/>
                <rect x="-20" y="-20" width="40" height="40" rx={radius} fill={'url(#'+uid+'gloss)'} stroke={kit.trim} strokeWidth="2"/>
                <text fontFamily="Barlow Condensed, sans-serif" y="7" textAnchor="middle" fontWeight="800" fontSize="23" fill={kit.text}>{initials(name)}</text>
              </g>;
            })}
            {a?.points ? <circle data-flash="" cx={ball[0]} cy={ball[1]} r="30" stroke="#ffed98" fill="#ffac51" opacity="0" strokeWidth="5"/> : null}
            <ellipse data-shadow="" style={{transform:translate(ball)}} cy="7" rx="11" ry="8" fill="#312311" opacity=".5"/>
            <g data-ball="" style={{transform:translate(ball)}} stroke="#411e0c" strokeWidth="1.4">
              <circle r="12" fill={'url(#'+uid+'ball)'} strokeWidth="2.5" />
              <path d="M-11 0H11M0-11V11M-7-9Q-2 0-7 9M7-9Q2 0 7 9" fill="none"/>
            </g>
          </g>
        </svg>
      </div>
      <div className="court-strip">
        {teams.map(side => <div key={side}>
          <b>{props[side].shortName}</b>
          {scene.tokens.filter(t=>t.side === side).map(({id}) =>
            <span key={id} title={nameOf(id,side)} data-active={a?.side === side && focusId === id}>{initials(nameOf(id,side))}</span>)}
        </div>)}
      </div>
    </div>
    <div className="court-studio">
      <div className="court-feature">
        <div className="court-kicker">
          {stamp ? <><span>{stamp[0]} · Play {position+1}</span>{a?.points ? <b>+{a.points} PTS</b> : null}</> : <span>Opening lineup</span>}
        </div>
        {a && focusId && <div className="court-identity">
          {focus && <PlayerPortrait player={focus} team={props[a.side]} kitSide={kits?.[a.side] ?? a.side} decorative compact />}
          <div><small>{props[a.side].shortName}{focus && ' · '+focus.position}</small>
            <strong>{nameOf(focusId,a.side)}</strong></div>
        </div>}
        <h2>{a ? playLabel(a) : 'Ready for tip-off'}</h2>
        <p>{stamp ? stamp.slice(2).join(' · ') : 'The starting fives are set. Pause at any time to review the action or coach the next minute.'}</p>
        {!a && <div className="court-openers">
          {teams.map(side => {
            const starter = props[side].roster.find(player => player.id === fives[side][0]);
            return starter && <div key={side}>
              <PlayerPortrait player={starter} team={props[side]} kitSide={kits?.[side] ?? side} decorative compact />
              <small>{props[side].shortName} · {starter.position}</small><strong>{starter.name}</strong>
            </div>;
          })}
        </div>}
        {a?.assistId && <p className="court-assist">Assist · {nameOf(a.assistId,a.side)}</p>}
        {(spot || a?.defence) && <div className="court-notes">
          {spot && <span>{spot}</span>}{a?.defence && <span>{a.defence} defence</span>}
        </div>}
      </div>
      {controls}
      <small className="court-disclosure">Recorded plays · Illustrated movement</small>
    </div>
  </div>;
}
