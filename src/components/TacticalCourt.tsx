import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Crosshair, Radio } from 'lucide-react';
import { livePeriodLabel } from '../game/liveCoaching';
import { clubStrip } from '../game/clubVisuals';
import { reportPlayer } from '../game/matchPresentation';
import { regulationPeriods, type CompetitionRulesId } from '../game/competitionRules';
import { courtSpots } from '../game/courtSkills';
import { ballPath, crowdedTransition, framing, jumpPath, playerPath, releaseAt, sceneAt, setupScene, tipScene, trackingPath, type Point, type Scene, type Side } from '../game/courtMotion';
import type { CourtAction, CourtFrame } from '../game/courtTape';
import type { KitPair } from '../game/fixtureUniforms';
import type { PlayerBoxScore } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { CourtFloor } from './CourtFloor';
import { CourtBenches } from './CourtBenches';
import { cameraPreference, courtCamera, courtCameras, courtReaction } from '../game/courtBroadcast';
import { readLocalPreference, writeLocalPreference } from '../game/localSave';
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
  previous: number; pending: boolean; coverageControl?: ReactNode;
  subSide?: Side; onSelect?: (id: string, side: Side) => void;
};
const translate = ([x,y]: Point) => `translate(${x}px,${y}px)`;
// Restrict the pan near the baseline so the ball and the backboard stay
// inside the viewport at 1.3×, even for a corner shot.
const origin = ([x,y]: Point) => `${Math.min(90,Math.max(10,x/10))}% ${y/5.46}%`;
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
function useMovement(frame: CourtFrame | undefined, last: Scene, before: Scene, scene: Scene,
  { duration, quiet, paused, iteration, pending }: Props, cut: boolean, ball: ReturnType<typeof ballPath>) {
  const layer = useRef<SVGGElement>(null);
  const active = useRef<Animation[]>([]);
  const inFlight = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    // Seeking is a still, never a new score. Animate a cheer only when a
    // running play actually completes, then pause it with the play clock.
    const stage = layer.current?.closest('.court-stage');
    stage?.toggleAttribute('data-reacting', !quiet && !pending && !!frame && inFlight.current === frame.index);
    inFlight.current = pending ? frame?.index : undefined;
  }, [frame?.index, pending, quiet]);
  useLayoutEffect(() => {
    const group = layer.current;
    if (!group || !frame || !pending || quiet || !group.animate) return;
    const animations: Animation[] = [];
    function move(selector: string | Element | null, frames: Keyframe[]) {
      const node = typeof selector === 'string' ? group?.querySelector(selector) : selector;
      if (node && frames.length) animations.push(node.animate(frames, { duration, fill: 'backwards' }));
    }
    if (cut) {
      // Dissolve between different possessions instead of sending players
      // sprinting across the whole floor during the missing game time.
      move('[data-outgoing]',[{opacity:1},{opacity:0,offset:.10},{opacity:0}]);
      move('[data-incoming]',[{opacity:0},{opacity:1,offset:.15},{opacity:1}]);
    }
    scene.tokens.forEach((token,i) => {
      const steps = playerPath(token,before,scene).map(({at,offset}) => ({transform:translate(at),offset}));
      const marker = `[data-runner="${i}"]`;
      move(marker, [...steps,{...steps.at(-1)!,offset:1}]);
      const jump = jumpPath(token,before,scene);
      if (jump.length) {
        move(marker+' [data-lift]',jump.map(({offset,lift}) => ({
          offset,transform:`translateY(${-lift}px) scale(${1+lift/170})`,
        })));
        move(marker+' ellipse',jump.map(({offset,lift}) => ({offset,opacity:.37-lift*.015})));
      }
    });
    // Animate only the origin. The Follow ball button can independently
    // ease the zoom in or out without restarting a play or its clock.
    move(group.ownerSVGElement,trackingPath(last,scene,ball,cut).map(({offset,at}) => ({
      offset,transformOrigin:origin(at),
    })));
    if (ball.length) {
      const arrival = ball.at(-1)!.offset;
      const spin = ball.map(({at,offset,height}) => ({
        offset, transform: translate([at[0],at[1]-height]) + ` scale(${1+height/108}) rotate(${offset/arrival*720}deg)`,
      }));
      // Hold the final turn so the browser never unwinds to zero on landing.
      move('[data-ball]', [...spin,{...spin.at(-1)!,offset:1}]);
      move('[data-shadow]',ball.map(({at,offset,height}) => ({
        offset, opacity: .55-height*.005, transform: translate(at),
      })));
    }
    move('[data-trace]',[{strokeDashoffset:1,opacity:0},{offset:releaseAt(before,scene),strokeDashoffset:1,opacity:.85},
      {offset:ball.at(-1)?.offset ?? .94,strokeDashoffset:0,opacity:.8},{offset:1,strokeDashoffset:0,opacity:.8}]);
    if (frame.action.points) move('[data-flash]',[
      {opacity:0,offset:0},{opacity:0,offset:.9},{opacity:1,offset:.95},{opacity:0,offset:1},
    ]);
    active.current = animations;
    return () => { animations.forEach(anim => anim.cancel()); active.current = []; };
    // Start a run only for a new play or an explicit replay restart.
    // Redrawing a score or changing speed must not restart its animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame?.index, quiet, iteration, pending]);
  useLayoutEffect(() => {
    for (const anim of active.current) {
      const progress = anim.effect?.getComputedTiming().progress;
      if (progress == null || anim.playState === 'finished') continue;
      anim.effect?.updateTiming({duration});
      anim.currentTime = progress * duration;
    }
  }, [duration]);
  useLayoutEffect(() => {
    const camera = layer.current?.ownerSVGElement?.getAnimations?.() ?? [];
    for (const anim of [...active.current, ...camera]) {
      if (paused && anim.playState === 'running') anim.pause();
      else if (!paused && anim.playState === 'paused') anim.play();
    }
  }, [paused, quiet, frame?.index, iteration]);
  return layer;
}

export function TacticalCourt(props: Props) {
  const { home, away, frames, position, kits, lines, box, quiet, paused, replay, controls, onSelect } = props;
  const [closeUp,setCloseUp] = useState(false);
  const [camera,setCamera] = useState(() => courtCamera(readLocalPreference(cameraPreference)));
  const uid = useId();
  const frame = frames[position];
  const pending = props.pending;
  const reaction = courtReaction(frame,pending,props.rules);
  const half = regulationPeriods(props.rules)/2;
  const fives = props.starters ?? frame ?? {home:[],away:[]};
  const scene = frame ? sceneAt(frames,position,half) : tipScene(fives);
  const prior = frames[props.previous];
  const last = prior ? sceneAt(frames,props.previous,half) : tipScene(fives);
  const cut = !!frame && (props.previous !== position-1 || (!!prior && prior.period !== frame.period)
    || crowdedTransition(last,scene));
  const previous = cut ? setupScene(scene) : last;
  const flight = ballPath(previous,scene);
  const layer = useMovement(frame,last,previous,scene,props,cut,flight);
  const a = frame?.action;
  // During a steal or a block, follow the attacker until the defender actually
  // makes the stop. No points, assists or result text before the ball lands.
  const defending = a && ['block','steal','foul'].includes(a.kind);
  const focusId = a?.kind === 'substitution' ? a.secondaryId ?? a.playerId
    : pending && defending ? a.secondaryId : pending && a?.kind === 'rebound' ? undefined : a?.playerId;
  const focusSide = pending && defending ? scene.attack : a?.side;
  const focusRow = focusSide && box?.find(row => row.teamId === props[focusSide].id && row.playerId === focusId);
  const focus = focusSide && (focusRow ? reportPlayer(props[focusSide], focusRow)
    : props[focusSide].roster.find(player => player.id === focusId));
  const colours = {
    home: clubStrip(home,kits?.home ?? 'home'),
    away: clubStrip(away,kits?.away ?? 'away'),
  };
  const nameOf = (id: string, side: Side) => box?.find(row => row.playerId === id && row.teamId === props[side].id)?.playerName ??
    props[side].roster.find(p => p.id === id)?.name ?? 'Player';
  const stamp = frame && !pending ? lines[frame.index]?.split(' · ') : undefined;
  const spot = a?.spot && courtSpots.find(s => s.id === a.spot)?.label;
  const aimed = a && ['make','miss','freeThrows','block'].includes(a.kind);
  const arc = aimed && flight.filter(step => step.offset >= releaseAt(previous,scene));
  const ball = scene.ball;
  const between = !replay && lines.length > (frame?.index ?? -1)+1;
  const action = !a ? between ? 'In play' : 'Ready for tip-off'
    : !pending || a.kind === 'substitution' ? playLabel(a)
    : a.kind === 'freeThrows' ? 'At the line' : a.kind === 'rebound' ? 'Loose ball'
    : a.zone === 'rim' ? 'At the rim' : a.zone === 'corner' || a.zone === 'above' ? 'Beyond the arc'
    : a.zone === 'paint' ? 'In the paint' : a.zone === 'mid' ? 'Mid-range' : 'In possession';
  function score(side: Side) {
    return (side === 'home' ? frame.homeScore : frame.awayScore) - (pending && a?.side === side ? a.points ?? 0 : 0);
  }
  function markers(source: Scene, outgoing = false) {
    return source.tokens.map(({id, side, at},i) => {
      const kit = colours[side];
      const isActor = !outgoing && focusSide === side && focusId === id;
      const name = nameOf(id,side);
      const radius = side === 'home' ? 22 : 8;
      return <g data-runner={outgoing ? undefined : i} data-side={side} data-player={outgoing ? undefined : id} key={side+id} style={{transform: translate(at)}}
        data-sub={!outgoing && onSelect && side === props.subSide ? true : undefined}
        onClick={outgoing ? undefined : onSelect && (() => onSelect(id,side))}>
        <title>{props[side].shortName} · {name}</title>
        <ellipse cy="10" rx="23" ry="17" fill="#211506" opacity=".37"/>
        {isActor && reaction?.star && <g className="court-accent" key={frame?.index}>
          <circle r="33" stroke={kit.body} strokeWidth="6" fill="none"/>
          <circle r="33" stroke={kit.trim} strokeWidth="3" fill="none"/>
        </g>}
        <g data-lift="">
          {isActor && <circle r="29" fill="none" stroke="white" strokeWidth="4" strokeDasharray="19 4"/>}
          <rect x="-22" y="-22" width="44" height="44" rx={radius} fill={kit.body} stroke="#091421" strokeWidth="4"/>
          <rect x="-20" y="-20" width="40" height="40" rx={radius} fill={'url(#'+uid+'gloss)'} stroke={kit.trim} strokeWidth="2"/>
          <text fontFamily="Barlow Condensed, sans-serif" y="7" textAnchor="middle" fontWeight="800" fontSize="23" fill={kit.text}>{initials(name)}</text>
        </g>
      </g>;
    });
  }
  return <div className="court-stage" data-quiet={quiet} data-paused={paused} data-phase={pending ? 'playing' : 'settled'}>
    <div className="court-visual">
      <div className="court-hud">
        <span className="court-bug" data-replay={!!replay}><Radio size={16} aria-hidden="true"/>{replay ? 'Replay' : 'Tactical court'}</span>
        {teams.map(side => <span key={side} title={props[side].name}>
          <i data-side={side} style={{background:colours[side].body}}/>{props[side].shortName}
          {replay && <b>{score(side)}</b>}
        </span>)}
        {props.coverageControl}
        <select aria-label="Court camera" value={camera} onChange={event => {
          const value = courtCamera(event.target.value);
          setCamera(value);
          writeLocalPreference(cameraPreference,value);
        }}>
          {Object.entries(courtCameras).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="button" aria-pressed={closeUp} onClick={() => setCloseUp(v => !v)}>
          <Crosshair size={15} aria-hidden="true"/> Follow ball
        </button>
      </div>
      <div className="court-broadcast" data-camera={camera}>
        <CourtBenches colours={colours} reaction={reaction} play={frame?.index}
          title={reaction ? initials(nameOf(reaction.playerId,reaction.side)) :
            frame ? livePeriodLabel(frame.period,props.rules) : 'TIP'}
          event={frame ? (stamp?.[1]?.match(/^[0-9]+:[0-9]{2}$/)?.[0] ?? (replay ? 'FILM' : 'LIVE')) : 'OFF'}/>
        <div className="court-angle">
          <div className="court-lens">
            <svg viewBox="0 0 1000 546" role="img" aria-label={`${home.name} and ${away.name} · Illustrated court`}
              style={{transform:closeUp ? 'scale(1.3)' : 'none',transformOrigin:origin(framing(scene)),
                transition:quiet ? 'none' : 'transform 340ms cubic-bezier(.35,0,.35,1)'}}>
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
                {pending && cut && <g data-outgoing="" pointerEvents="none" opacity="0" aria-hidden="true">
                  {markers(last,true)}
                  <circle cx={last.ball[0]} cy={last.ball[1]} r="12" fill="#ff862c" stroke="#411e0c" strokeWidth="2"/>
                </g>}
                <g data-incoming="">
                  {arc && <polyline points={arc.map(({at,height}) => at[0]+','+(at[1]-height)).join(' ')}
                    pathLength={1} data-trace="" fill="none" stroke="#243040" strokeWidth="4" strokeLinecap="round" strokeDasharray="1" opacity=".8"/>}
                  {markers(scene)}
                  {a?.points ? <circle data-flash="" cx={ball[0]} cy={ball[1]} r="30" stroke="#ffed98" fill="#ffac51" opacity="0" strokeWidth="5"/> : null}
                  <ellipse data-shadow="" style={{transform:translate(ball)}} cy="7" rx="11" ry="8" fill="#312311" opacity=".5"/>
                  <g data-ball="" style={{transform:translate(ball)}} stroke="#411e0c" strokeWidth="1.4">
                    <circle r="12" fill={'url(#'+uid+'ball)'} strokeWidth="2.5" />
                    <path d="M-11 0H11M0-11V11M-7-9Q-2 0-7 9M7-9Q2 0 7 9" fill="none"/>
                  </g>
                </g>
              </g>
            </svg>
          </div>
        </div>
      </div>
      <div className="court-strip">
        {teams.map(side => <div key={side}>
          <b>{props[side].shortName}</b>
          {scene.tokens.filter(t=>t.side === side).map(({id}) =>
            <span key={id} title={nameOf(id,side)} data-active={focusSide === side && focusId === id}>{initials(nameOf(id,side))}</span>)}
        </div>)}
      </div>
    </div>
    <div className="court-studio">
      <div className="court-feature" key={frame?.index}>
        <div className="court-kicker">
          {frame ? <><span>{between && 'Last play · '}{livePeriodLabel(frame.period,props.rules)} · Play {position+1}</span>
            {!pending && a?.points ? <b>+{a.points} {a.points === 1 ? 'PT' : 'PTS'}</b> : null}</> : <span>{between ? 'Live coverage' : 'Opening lineup'}</span>}
        </div>
        {focusSide && focusId && <div className="court-identity">
          {focus && <PlayerPortrait player={focus} team={props[focusSide]} kitSide={kits?.[focusSide] ?? focusSide} decorative compact />}
          <div><small>{props[focusSide].shortName}{focus && ' · '+focus.position}</small>
            <strong>{nameOf(focusId,focusSide)}</strong></div>
        </div>}
        <div className="court-outcome" key={pending ? 'live' : 'result'}>
          <h2>{action}</h2>
          {stamp && <p>{stamp.slice(2).join(' · ')}</p>}
          {!a && <p>{between ? 'Waiting for the next highlight. Follow every possession in the play-by-play.'
            : 'The starting fives are set. Pause at any time to review the action or coach the next minute.'}</p>}
        </div>
        {!a && !between && <div className="court-openers">
          {teams.map(side => {
            const starter = props[side].roster.find(player => player.id === fives[side][0]);
            return starter && <div key={side}>
              <PlayerPortrait player={starter} team={props[side]} kitSide={kits?.[side] ?? side} decorative compact />
              <small>{props[side].shortName} · {starter.position}</small><strong>{starter.name}</strong>
            </div>;
          })}
        </div>}
        {!pending && a?.assistId && <p className="court-assist">Assist · {nameOf(a.assistId,a.side)}</p>}
        {(spot || a?.defence) && <div className="court-notes">
          {spot && <span>{spot}</span>}{a?.defence && <span>{a.defence} defence</span>}
        </div>}
      </div>
      {controls}
      <small className="court-disclosure">Recorded plays · Illustrated movement</small>
    </div>
  </div>;
}
