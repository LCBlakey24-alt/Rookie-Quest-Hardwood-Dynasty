import { Component, lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Crosshair, Radio } from 'lucide-react';
import { livePeriodLabel } from '../game/liveCoaching';
import { clubStrip } from '../game/clubVisuals';
import { reportPlayer } from '../game/matchPresentation';
import { regulationPeriods, type CompetitionRulesId } from '../game/competitionRules';
import { courtSpots } from '../game/courtSkills';
import { fittingsOf, type FittedHall } from '../game/arenaFittings';
import type { NaturalClock } from '../game/courtClock';
import { competitionAt } from '../data/competitions';
import { followed, type Fixture } from '../game/officials';
import { squadNumber } from '../court3d/looks';
import { CourtCrew } from './CourtCrew';
import { ballPath, framing, huddle, jumpPath, playerPath, releaseAt, throwsLand, trackingPath, transition, type Point, type Scene, type Side, type Token } from '../game/courtMotion';
import { linesFor } from '../game/courtLines';
import { lastPlay, playMeaning } from '../game/playMeaning';
import { gameSoFar } from '../game/courtSummary';
import { endsInTheNet, isPause, throwsMade, type CourtAction, type CourtFrame } from '../game/courtTape';
import type { KitPair } from '../game/fixtureUniforms';
import type { PlayerBoxScore } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { CourtFloor } from './CourtFloor';
import { CourtBenches } from './CourtBenches';
import { cameraPreference, closeCameras, courtCamera, courtCameras, courtReaction, flatCamera, type CourtCamera } from '../game/courtBroadcast';
import { readLocalPreference, writeLocalPreference } from '../game/localSave';
import { PlayerPortrait } from './PlayerPortrait';
import { canDraw3D, chosenDimension, type CourtView } from './courtDimension';
import { useHeld } from './partnerDeals';
import '../styles/tactical-court.css';

// The 3D court is a separate download, fetched only when someone is about to watch it.
const Court3D = lazy(() => import('./Court3D'));
class FlatOnError extends Component<{ children: ReactNode; onError: () => void }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.broken ? null : this.props.children; }
}

export type CourtGame = {
  home: Team; away: Team; kits?: KitPair; rules?: CompetitionRulesId; neutral?: boolean; grade?: number; fittings?: FittedHall;
  lines: readonly string[]; frames: readonly CourtFrame[];
  box?: PlayerBoxScore[];
};
type Props = CourtGame & {
  position: number; starters?: Pick<CourtFrame, Side>; quiet: boolean;
  paused: boolean; duration: number; replay?: boolean; iteration?: number; controls?: ReactNode;
  previous: number; pending: boolean; coverageControl?: ReactNode; view: CourtView;
  /** The play's own clock, when it runs at the speed people move. Without one it runs evenly. */
  clock?: NaturalClock;
  subSide?: Side; onSelect?: (id: string, side: Side) => void;
  /** Told as each free throw before the last of a trip reaches the ring: did it go in, and which play it belongs to. */
  onThrow?: (made: boolean, index: number) => void;
  /** The play after this one, where only a whole recording has it. The referees need it to know what a foul leads to. */
  follows?: CourtFrame;
};
const translate = ([x,y]: Point) => `translate(${x}px,${y}px)`;
// Restrict the pan near the baseline so the ball and the backboard stay
// inside the viewport at 1.3×, even for a corner shot.
const origin = ([x,y]: Point) => `${Math.min(90,Math.max(10,x/10))}% ${y/5.46}%`;
const teams: Side[] = ['home','away'];
const labels: Record<CourtAction['kind'],string> = {
  make: 'Basket', miss: 'Missed shot', block: 'Block', turnover: 'Turnover',
  steal: 'Steal', foul: 'Defensive foul', freeThrows: 'Free throws',
  rebound: 'Rebound', substitution: 'Substitution', timeout: 'Timeout',
};

/** Round markers are wider than people. On the flat court the two huddles stand a little further in, with room for every name. */
function flatPlace(scene: Scene, { side, at }: Token): Point {
  if (scene.action?.kind !== 'timeout') return at;
  const [x, y] = huddle(side);
  return [x + (at[0] - x) * 1.6, y + 62 + (at[1] - y) * 1.6];
}

function playLabel(a: CourtAction) {
  if (a.kind === 'make') return (a.points === 3 ? 'Three-pointer' : 'Two-pointer') + (a.whistle ? ' and a foul' : '');
  if (a.kind === 'turnover' && a.whistle) return 'Offensive foul';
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
  { duration, quiet, paused, iteration, pending, clock }: Props, cut: boolean, ball: ReturnType<typeof ballPath>) {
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
      if (node && frames.length) animations.push(node.animate(frames, { duration, easing: clock?.easing ?? 'linear', fill: 'backwards' }));
    }
    if (cut) {
      // Dissolve between different possessions instead of sending players
      // sprinting across the whole floor during the missing game time.
      move('[data-outgoing]',[{opacity:1},{opacity:0,offset:.10},{opacity:0}]);
      move('[data-incoming]',[{opacity:0},{opacity:1,offset:.15},{opacity:1}]);
    }
    [...scene.tokens,...scene.leaving ?? []].forEach((token,i) => {
      const [x,y] = i < scene.tokens.length ? flatPlace(scene,token) : token.at, dx = x-token.at[0], dy = y-token.at[1];
      const steps = playerPath(token,before,scene).map(({at,offset}) => ({transform:translate([at[0]+dx*offset,at[1]+dy*offset]),offset}));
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
    if (endsInTheNet(frame.action)) move('[data-flash]',[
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
      anim.effect?.updateTiming({ duration, easing: clock?.easing ?? 'linear' });
      anim.currentTime = (clock ? clock.at(progress) / clock.seconds : progress) * duration;
    }
  }, [duration, clock]);
  useLayoutEffect(() => {
    const camera = layer.current?.ownerSVGElement?.getAnimations?.() ?? [];
    for (const anim of [...active.current, ...camera]) {
      if (paused && anim.playState === 'running') anim.pause();
      else if (!paused && anim.playState === 'paused') anim.play();
    }
  }, [paused, quiet, frame?.index, iteration]);
  // The 3D court has no clock of its own: it asks how far this one has run.
  const progress = useCallback(() => {
    const running = active.current[0];
    return running ? running.effect?.getComputedTiming().progress ?? 1 : 1;
  }, []);
  return { layer, progress };
}

export function TacticalCourt(props: Props) {
  const { home, away, frames, position, kits, lines, box, quiet, paused, replay, controls, onSelect, view: [dimension,setDimension] } = props;
  const soldHome = useHeld(home.id), soldAway = useHeld(away.id);
  const held = useMemo(() => ({ home: soldHome, away: soldAway }), [soldHome, soldAway]);
  const [closeUp,setCloseUp] = useState(false);
  const [camera,setCamera] = useState<CourtCamera>(() => courtCamera(readLocalPreference(cameraPreference)));
  const uid = useId();
  const [drawn,setDrawn] = useState(false);
  const [notice,setNotice] = useState('');
  const solid = dimension === '3d';
  const [showing,setShowing] = useState(dimension);
  if (showing !== dimension) {
    // A new 3D picture stays hidden until it is ready, and an old apology goes.
    setShowing(dimension);
    setDrawn(false);
    if (solid) setNotice('');
  }
  const frame = frames[position];
  const pending = props.pending;
  const reaction = courtReaction(frame,pending,props.rules);
  const half = regulationPeriods(props.rules)/2;
  const competition = competitionAt(home.id,props.rules);
  const fives = props.starters ?? frame ?? {home:[],away:[]};
  const move = transition(frames,position,props.previous,fives,half,linesFor(competition));
  const { last, from: previous, scene, cut } = move;
  const flight = ballPath(previous,scene);
  // The same three referees for these clubs and starting fives, live and in every replay.
  const openers = props.starters ?? frames[0], fixture = [home.id,away.id,...openers?.home ?? [],...openers?.away ?? []].join(':');
  const crew = useMemo((): Fixture => ({ seed: fixture, rules: props.rules, number: (side,id) => squadNumber(side === 'home' ? home : away,id) }), [fixture,props.rules,home,away]);
  const moment = { frames, position, previous: props.previous, move, follows: props.follows ?? followed(frames,position) };
  const { layer, progress } = useMovement(frame,last,previous,scene,props,cut,flight);
  const a = frame?.action;
  // The match so far counts only what has been shown: never the play that is still running.
  // The table goes beside the court only where the panel is tall enough for it and the longest description of a play. That is
  // asked of the panel's own height, which the court sets, so that it does not come and go from one play to the next.
  const studio = useRef<HTMLDivElement>(null), [roomy, setRoomy] = useState(false);
  useEffect(() => {
    const panel = studio.current;
    if (!panel || typeof ResizeObserver === 'undefined') return;
    const measure = () => setRoomy(getComputedStyle(panel).display === 'flex' && panel.clientHeight >= 48.5 * parseFloat(getComputedStyle(document.documentElement).fontSize));
    const watching = new ResizeObserver(measure);
    watching.observe(panel);
    measure();
    return () => watching.disconnect();
  }, []);
  const revealed = replay ? [] : frames.slice(0,pending ? position : position+1).filter(one => one.index < lines.length);
  const soFar = revealed.length ? gameSoFar(revealed) : undefined;
  const thrown = useRef({ play: '', count: 0 });
  const { onThrow } = props, running = [position,props.iteration ?? 0,pending && !quiet].join('/'), index = frame?.index ?? -1;
  useEffect(() => {
    // A trip to the line is one play with a throw or three in it. Say when each of the earlier ones lands.
    if (!onThrow || a?.kind !== 'freeThrows' || !running.endsWith('true')) return;
    // The count lives outside this effect: the plays are rebuilt whenever the match moves on behind the court, and a trip
    // that is half over must not say its first throw twice.
    const lands = throwsLand(a), made = throwsMade(a), said = thrown.current;
    if (said.play !== running) { said.play = running; said.count = 0; }
    let next = 0;
    const watch = () => {
      const now = progress();
      while (said.count < lands.length && now >= lands[said.count]) onThrow(made[said.count++],index);
      if (said.count < lands.length) next = requestAnimationFrame(watch);
    };
    next = requestAnimationFrame(watch);
    return () => cancelAnimationFrame(next);
  }, [a,index,running,onThrow,progress]);
  // With the clock running a trip up the floor can take twenty seconds. Who will finish it, and where, stays quiet until they do.
  const playing = [position,props.iteration ?? 0].join('/');
  const [told,setTold] = useState('');
  const early = pending && !!frame?.beat && frame.beat.from > frame.beat.to && a?.kind !== 'rebound' && told !== playing;
  useEffect(() => {
    if (!early || paused) return;
    const due = releaseAt(previous,scene), timer = window.setInterval(() => { if (progress() >= due) setTold(playing); }, 60);
    return () => window.clearInterval(timer);
  }, [early,paused,playing,previous,scene,progress]);
  // During a steal or a block, follow the attacker until the defender actually
  // makes the stop. No points, assists or result text before the ball lands.
  const defending = a && ['block','steal','foul'].includes(a.kind);
  const focusId = early || a?.kind === 'timeout' ? undefined : a?.kind === 'substitution' ? a.secondaryId ?? a.playerId
    : pending && defending ? a.secondaryId : pending && a?.kind === 'rebound' ? undefined : a?.playerId;
  const focusSide = early ? undefined : pending && defending ? scene.attack : a?.side;
  const playerOf = (id: string, side: Side) => {
    const row = box?.find(entry => entry.teamId === props[side].id && entry.playerId === id);
    return row ? reportPlayer(props[side], row) : props[side].roster.find(player => player.id === id);
  };
  const colours = {
    home: clubStrip(home,kits?.home ?? 'home'),
    away: clubStrip(away,kits?.away ?? 'away'),
  };
  const nameOf = (id: string, side: Side) => box?.find(row => row.playerId === id && row.teamId === props[side].id)?.playerName ??
    props[side].roster.find(p => p.id === id)?.name ?? 'Player';
  const stamp = frame && !pending ? lines[frame.index]?.split(' · ') : undefined;
  // A running match goes straight into the next trip, so the panel keeps the last finished play until this one takes shape.
  const about = {rules:props.rules,club:(side: Side) => props[side].name,nameOf,mine:props.subSide};
  const own = frame && !pending ? playMeaning(frames,position,about) : undefined;
  const recap = frame?.beat && (early || a?.kind === 'rebound' && !own?.why && (pending || !paused)) ? lastPlay(frames,position,about) : undefined;
  const meaning = recap ? recap.meaning : own;
  const shown = recap ? recap.frame.action : early ? undefined : a;
  const result = recap ? lines[recap.frame.index]?.split(' · ') : stamp;
  const caller = shown?.kind === 'timeout' ? shown.side : early && !recap ? scene.attack : undefined;
  const panel = recap ? {id:recap.frame.action.playerId,side:recap.frame.action.side} : focusSide && focusId ? {id:focusId,side:focusSide} : undefined;
  const person = panel && playerOf(panel.id,panel.side);
  const spot = shown?.spot && courtSpots.find(s => s.id === shown.spot)?.label;
  const aimed = a && ['make','miss','freeThrows','block'].includes(a.kind);
  const arc = aimed && flight.filter(step => step.offset >= releaseAt(previous,scene));
  const ball = scene.ball;
  const between = !replay && lines.length > (frame?.index ?? -1)+1;
  const action = !a ? between ? 'In play' : 'Ready for tip-off'
    : early ? 'In possession' : !pending || isPause(a) ? playLabel(a)
    : a.kind === 'freeThrows' ? 'At the line' : a.kind === 'rebound' ? 'Loose ball'
    : a.zone === 'rim' ? 'At the rim' : a.zone === 'corner' || a.zone === 'above' ? 'Beyond the arc'
    : a.zone === 'paint' ? 'In the paint' : a.zone === 'mid' ? 'Mid-range' : 'In possession';
  function score(side: Side) {
    return (side === 'home' ? frame.homeScore : frame.awayScore) - (pending && a?.side === side ? a.points ?? 0 : 0);
  }
  function markers(source: Scene, outgoing = false) {
    // Whoever is on the way off is drawn until they are.
    const seen = source.tokens.map(token => ({ ...token, at: flatPlace(source,token) }));
    return [...seen,...!outgoing && pending && source.leaving || []].map(({id, side, at},i) => {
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
  const goFlat = (why: 'error' | 'slow') => {
    if (why === 'error') setDrawn(false);
    // Someone who asked for 3D on a slow computer keeps it. Someone who never chose gets a court that runs smoothly.
    if (why === 'slow' && chosenDimension()) return;
    setDimension('flat',false);
    setNotice(why === 'slow' ? 'The 3D court was running slowly here, so this is the 2D one. The 3D button brings it back.'
      : 'The 3D court could not be drawn here, so this is the 2D one.');
  };
  return <div className="court-stage" data-quiet={quiet} data-paused={paused} data-phase={pending ? 'playing' : 'settled'} data-dimension={solid && drawn ? '3d' : 'flat'}>
    <div className="court-visual">
      <div className="court-hud">
        <span className="court-bug" data-replay={!!replay}><Radio size={16} aria-hidden="true"/>{replay ? 'Replay' : solid ? '3D match' : '2D court'}</span>
        {teams.map(side => <span key={side} title={props[side].name}>
          <i data-side={side} style={{background:colours[side].body}}/>{props[side].shortName}
          {replay && <b>{score(side)}</b>}
        </span>)}
        {props.coverageControl}
        <select aria-label="Court camera" value={solid ? camera : flatCamera(camera)} onChange={event => {
          const value = courtCamera(event.target.value);
          setCamera(value);
          writeLocalPreference(cameraPreference,value);
        }}>
          {Object.entries(solid ? {...closeCameras,...courtCameras} : courtCameras).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="button" aria-pressed={closeUp} onClick={() => setCloseUp(v => !v)}>
          <Crosshair size={15} aria-hidden="true"/> Follow ball
        </button>
        {canDraw3D(false) && <div className="court-dimension" role="group" aria-label="View">
          {([['flat','2D'],['3d','3D']] as const).map(([value,label]) =>
            <button key={value} type="button" aria-pressed={dimension === value} aria-label={label + ' court'} onClick={() => {
              if (dimension !== value) setDimension(value,true);
            }}>{label}</button>)}
        </div>}
      </div>
      <div className="court-view">
      {/* The flat court stays in place under the 3D one. It keeps the time for both and is ready if 3D ever stops. */}
      <div className="court-broadcast" data-camera={flatCamera(camera)}>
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
              <CourtFloor home={home} neutral={props.neutral} competition={competition} held={held.home} level={fittingsOf(props.grade, props.fittings).court} choice={props.fittings?.floor} />
              <g ref={layer}>
                {pending && cut && <g data-outgoing="" pointerEvents="none" opacity="0" aria-hidden="true">
                  {markers(last,true)}
                  <circle cx={last.ball[0]} cy={last.ball[1]} r="12" fill="#ff862c" stroke="#411e0c" strokeWidth="2"/>
                </g>}
                <g data-incoming="">
                  {arc && <polyline points={arc.map(({at,height}) => at[0]+','+(at[1]-height)).join(' ')}
                    pathLength={1} data-trace="" fill="none" stroke="#243040" strokeWidth="4" strokeLinecap="round" strokeDasharray="1" opacity=".8"/>}
                  {markers(scene)}
                  {!(solid && drawn) && <CourtCrew fixture={crew} moment={moment} progress={progress} pending={pending} paused={paused} quiet={quiet} duration={props.duration} clock={props.clock} iteration={props.iteration}/>}
                  {a && endsInTheNet(a) ? <circle data-flash="" cx={ball[0]} cy={ball[1]} r="30" stroke="#ffed98" fill="#ffac51" opacity="0" strokeWidth="5"/> : null}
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
      {solid && <FlatOnError key={props.home.id + props.away.id} onError={() => goFlat('error')}><Suspense fallback={null}>
        <Court3D match={{ home, away, kits: { home: kits?.home ?? 'home', away: kits?.away ?? 'away' }, neutral: props.neutral, grade: props.grade, fittings: props.fittings, competition, held, crew }} moment={moment}
          floor={() => layer.current?.ownerSVGElement ?? null} label={`${home.name} and ${away.name} · 3D court`}
          from={previous} to={scene} cut={cut} play={[position,props.iteration ?? 0].join('/')} pending={pending} paused={paused} quiet={quiet} duration={props.duration}
          progress={progress} clock={props.clock} camera={camera} follow={closeUp} replay={!!replay} colours={colours}
          board={{ home: home.shortName, away: away.shortName, homeScore: frame && score('home'), awayScore: frame && score('away'), period: frame ? livePeriodLabel(frame.period,props.rules) : '', minute: lines[frame?.index ?? -1]?.split(' · ')[1]?.match(/^[0-9]+:[0-9]{2}$/)?.[0] }}
          focus={focusSide && focusId ? { key: focusSide+focusId, name: nameOf(focusId,focusSide).trim().split(/\s+/).at(-1)!, side: focusSide } : undefined}
          nameOf={nameOf} subSide={props.subSide} onSelect={onSelect} onReady={() => setDrawn(true)} onFail={goFlat}/>
      </Suspense></FlatOnError>}
      </div>
      {notice && <p className="court-notice" role="status">{notice}</p>}
      <div className="court-strip">
        {teams.map(side => <div key={side}>
          <b>{props[side].shortName}</b>
          {scene.tokens.filter(t=>t.side === side).map(({id}) =>
            <span key={id} title={nameOf(id,side)} data-active={focusSide === side && focusId === id}>{initials(nameOf(id,side))}</span>)}
        </div>)}
      </div>
    </div>
    <div className="court-studio" ref={studio}>
      <div className="court-feature" key={(recap?.frame ?? frame)?.index}>
        <div className="court-kicker">
          {frame ? <><span>{(between || recap) && 'Last play · '}{livePeriodLabel((recap?.frame ?? frame).period,props.rules)} · Play {(recap?.position ?? position)+1}</span>
            {(recap || !pending) && shown?.points ? <b>+{shown.points} {shown.points === 1 ? 'PT' : 'PTS'}</b> : null}</> : <span>{between ? 'Live coverage' : 'Opening lineup'}</span>}
        </div>
        {panel && <div className="court-identity">
          {person && <PlayerPortrait player={person} team={props[panel.side]} kitSide={kits?.[panel.side] ?? panel.side} decorative compact />}
          <div><small>{props[panel.side].shortName}{person && ' · '+person.position}</small>
            <strong>{nameOf(panel.id,panel.side)}</strong></div>
        </div>}
        {caller && <div className="court-identity"><div><small>{props[caller].shortName}</small><strong>{props[caller].name}</strong></div></div>}
        <div className="court-outcome" key={pending && !recap ? 'live' : 'result'}>
          <h2>{recap ? playLabel(recap.frame.action) : action}</h2>
          {result && <p>{result.slice(2).join(' · ')}</p>}
          {meaning?.why && <div className="court-why"><b>Why it mattered</b>{meaning.why}</div>}
          {meaning?.call && <div className="court-call">{meaning.call}</div>}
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
        {(recap || !pending) && shown?.assistId && <p className="court-assist">Assist · {nameOf(shown.assistId,shown.side)}</p>}
        {(spot || (shown ?? a)?.defence) && <div className="court-notes">
          {spot && <span>{spot}</span>}{(shown ?? a)?.defence && <span>{(shown ?? a)!.defence} defence</span>}
        </div>}
        {recap && <p className="court-now">{early && scene.attack ? <><b>{props[scene.attack].shortName}</b> in possession</> : pending || !a ? 'Loose ball' : <><b>{playLabel(a)}</b> {nameOf(a.playerId,a.side)}</>}</p>}
      </div>
      {soFar && roomy && <div className="court-sofar-room"><table className="court-sofar">
        <caption>{soFar.run ? <><b>{props[soFar.run.side].shortName}</b> on a {soFar.run.points}–0 run</> : 'Match so far'}</caption>
        <thead><tr><td />{teams.map(side => <th key={side} scope="col">{props[side].shortName}</th>)}</tr></thead>
        <tbody>
          {([['Field goals','goals'],['Threes','threes'],['Free throws','throws']] as const).map(([label,key]) =>
            <tr key={key}><th scope="row">{label}</th>{teams.map(side => <td key={side}>{soFar[side][key].join('/')}</td>)}</tr>)}
          {([['Rebounds','rebounds'],['Turnovers','turnovers']] as const).map(([label,key]) =>
            <tr key={key}><th scope="row">{label}</th>{teams.map(side => <td key={side}>{soFar[side][key]}</td>)}</tr>)}
          <tr><th scope="row">Fouls · {livePeriodLabel(soFar.period,props.rules)}</th>{teams.map(side => <td key={side}>{soFar[side].fouls}</td>)}</tr>
          <tr><th scope="row">Top scorer</th>{teams.map(side => {
            const top = soFar[side].top;
            return <td key={side}>{top ? <>{nameOf(top.id,side).trim().split(/\s+/).at(-1)} <b>{top.points}</b></> : '–'}</td>;
          })}</tr>
        </tbody>
      </table></div>}
      {controls}
      <small className="court-disclosure">Recorded plays · Illustrated movement</small>
    </div>
  </div>;
}
