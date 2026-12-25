import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Film, Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ShotReel } from '../game/shotFilm';
import { playerMomentTitles, type PlayerMoment } from '../game/playerMoments';
import type { PlayerBoxScore } from '../game/simulateGame';
import { isScoring, transition } from '../game/courtMotion';
import { regulationPeriods } from '../game/competitionRules';
import { isCourtHighlight } from '../game/courtHighlights';
import { coveragePreference, courtCoverage, movementTime, type Coverage } from '../game/courtPlayback';
import { readLocalPreference } from '../game/localSave';
import { chooseDimension, openingDimension, type CourtView } from './courtDimension';
import { realTime } from './realTime';
import { usePlayClock } from './usePlayClock';
import { livePeriodLabel } from '../game/liveCoaching';
import { savedCourtGame } from './savedCourtGame';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { TacticalCourt, type CourtGame } from './TacticalCourt';
import { sponsorFor } from '../data/sponsors';
import { useReplayPartner } from './partnerDeals';
import { ReplayPartnerCard } from './ReplayPartner';
import '../styles/partners.css';

type Props = { game: CourtGame; instant?: boolean; coverage?: Coverage; onOpen?: () => void; reduced?: boolean;
  /** The court someone is already watching. A replay opened anywhere else keeps its own. */
  view?: CourtView };

/** How long a replay's own sponsor is shown before the play starts. */
const openingTime = 2200;

export type PlayerMomentReel = { player:PlayerBoxScore; moments:PlayerMoment[]; start:number };

export function ReplayButton({ game, instant, coverage, onOpen, reduced, view }: Props) {
  const [open,setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return <>
    <button type="button" ref={button} className="court-replay-open" disabled={!game.frames.length}
      aria-haspopup="dialog" onClick={() => { onOpen?.(); setOpen(true); }}>
      <Film size={18} aria-hidden="true" />{instant ? 'Instant replay' : 'Watch replay'}
    </button>
    {open && <Replay game={game} instant={instant} coverage={coverage} reduced={reduced} view={view} close={() => {
      setOpen(false);
      button.current?.focus({preventScroll:true});
    }} />}
  </>;
}

export function Replay({ game, instant, reduced, coverage, close, reel, momentReel, view }: Props & { close: () => void; reel?: ShotReel; momentReel?:PlayerMomentReel }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [quiet,setQuiet] = useState(() => Boolean(reduced || document.body.classList.contains('reduced-motion') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  const [own,setOwn] = useState(() => openingDimension(quiet));
  const shown: CourtView = view ?? [own, (value, chosen) => { if (chosen) chooseDimension(value); setOwn(value); }];
  const { frames, rules } = game;
  const highlights = useMemo(() => {
    const selected = new Set<number>();
    let lastBasket = -1;
    frames.forEach((frame,i) => {
      if (isCourtHighlight(frame,rules)) selected.add(i);
      if (isScoring(frame)) lastBasket = i;
    });
    // Include the closing score in a completed highlights reel, even in
    // a blowout. Never use the end of a live excerpt to pick a highlight.
    if (!instant && lastBasket >= 0) selected.add(lastBasket);
    return selected;
  }, [frames, rules, instant]);
  const [filter,setFilter] = useState<string>(() => momentReel ? 'moments' : reel ? 'film' : highlights.size
    && (coverage ?? courtCoverage(readLocalPreference(coveragePreference))) === 'highlights' ? 'highlights' : 'all');
  function indexes(mode: string) {
    if (mode === 'moments' && momentReel) return momentReel.moments.map(moment=>moment.position);
    if (mode === 'film' && reel) return reel.shots.map(shot => shot.position);
    return frames.flatMap((frame,i) => {
      if (mode === 'all') return [i];
      if (mode === 'highlights') return highlights.has(i) ? [i] : [];
      if (mode === 'scores') return isScoring(frame) ? [i] : [];
      return frame.period === Number(mode) ? [i] : [];
    });
  }
  const choices = indexes(filter);
  const [position,setPosition] = useState(() => momentReel?.start ?? reel?.start ?? choices[instant ? Math.max(0,choices.length-(quiet ? 1 : 3)) : 0]);
  const [state,setState] = useState<'playing' | 'paused' | 'stopped' | 'ended'>(quiet ? 'stopped' : 'playing');
  const [iteration,setIteration] = useState(0);
  const [moving,setMoving] = useState(!quiet);
  const pending = !quiet && moving;
  // A company that bought the replays opens each one. The play waits for it, and a press moves on.
  const bringer = useReplayPartner();
  const [opening,setOpening] = useState(Boolean(bringer) && !quiet);
  useEffect(() => {
    if (!opening) return;
    const timer = window.setTimeout(() => setOpening(false), openingTime);
    return () => window.clearTimeout(timer);
  }, [opening]);
  const playing = state === 'playing';
  const [rate,setRate] = useState(1);
  const current = choices.indexOf(position);
  const next = choices[current+1];
  const prior = choices[current-1];
  // A selected personal moment starts from its real preceding frame,
  // not where an unrelated earlier clip left the players.
  const animationPrior = filter==='moments' ? position-1 : prior ?? -1;
  // Players on the 3D court move at their real speed. The 2D board is quicker to read, so it keeps its shorter plays.
  const clock = pending && shown[0] === '3d'
    ? realTime(transition(frames, position, animationPrior, frames[position], regulationPeriods(rules)/2)) : undefined;
  // A rebound follows its miss without a wait.
  const flows = shown[0] === '3d' && next === position+1 && frames[next].action.kind === 'rebound';
  const duration = (clock ? clock.seconds*1000 : movementTime(frames[position], 'highlights', 'Medium')) / rate;
  const periods = Array.from(new Set(frames.map(frame => frame.period)));
  useEffect(() => {
    const modal = dialog.current;
    if (modal && !modal.open) modal.showModal();
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    function change() {
      setQuiet(!!reduced || document.body.classList.contains('reduced-motion') || media.matches);
    }
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, [reduced]);
  usePlayClock([iteration,position,pending].join('/'), playing && !opening, pending ? duration : (quiet ? 1900 : flows ? 0 : 700)/rate, () => {
    if (pending) setMoving(false);
    else if (next === undefined) setState('ended');
    else { setPosition(next); setMoving(!quiet); }
  }, clock);
  function seek(index: number) {
    setOpening(false);
    setState('stopped');
    setMoving(false);
    setPosition(index);
    setIteration(i => i + 1);
  }
  function toggle() {
    setOpening(false);
    if (state === 'ended') setPosition(choices[0]);
    if (state === 'stopped' || state === 'ended') {
      setMoving(!quiet);
      setIteration(i => i + 1);
    }
    setState(playing ? 'paused' : 'playing');
  }
  const end = state === 'ended';
  const moment = filter==='moments' ? momentReel?.moments[current] : undefined;
  const shot = filter === 'film' && reel?.shots[current];
  const shooter = shot ? game.box?.find(row => row.teamId === game[shot.side].id && row.playerId === shot.playerId) : undefined;
  const time = game.lines[frames[position].index]?.split(' · ')[1];
  return createPortal(<dialog ref={dialog} className="court-replay" data-player-moment={moment?.kind} data-player-moment-position={moment?.position} onClose={event => { event.stopPropagation(); close(); }} aria-label="Match replay">
    <header>
      <b><Film size={19} aria-hidden="true"/> {moment ? 'Player moments' : shot ? 'Shot film' : instant ? 'Instant replay' : 'Match replay'}</b>
      {moment&&momentReel ? <strong className="player-moment-stamp">
        {momentReel.player.playerName} · {playerMomentTitles[moment.kind]} · {livePeriodLabel(frames[position].period,rules)} · {time??'Clock unavailable'}
        <small>{momentReel.player.points} PTS · {momentReel.player.rebounds} REB · {momentReel.player.assists} AST (saved match totals)</small>
      </strong> : shot ? <strong className="shot-film-stamp">{shooter?.playerName ?? game[shot.side].shortName} · {livePeriodLabel(frames[position].period,rules)} · {time ?? 'Clock unavailable'}</strong>
        : <span>{game.home.name} · {game.away.name}</span>}
      {bringer && <span className="replay-partner-line">Brought to you by <img src={sponsorFor('', bringer).artwork} alt={sponsorFor('', bringer).name} width="98" height="25" /></span>}
      <button onClick={() => dialog.current?.close()}><X size={16} aria-hidden="true"/>{instant ? 'Back to match' : 'Close replay'}</button>
    </header>
    <div className="court-panel">
      <TacticalCourt {...game} replay iteration={iteration} position={position} previous={animationPrior} pending={pending} duration={duration} clock={clock} view={shown} quiet={quiet} paused={!playing || opening} />
      {opening && bringer && <button type="button" className="replay-opening" aria-label={`This replay is brought to you by ${sponsorFor('', bringer).name}. Start the replay`} onClick={() => setOpening(false)}><ReplayPartnerCard sponsor={bringer} /></button>}
      <div className="court-transport">
        <label>
          <span>Play {current+1} of {choices.length}</span>
          <input type="range" min={0} max={choices.length-1} value={current} aria-label="Replay timeline"
            onChange={event => seek(choices[Number(event.target.value)])} />
        </label>
        <div>
          <button aria-label="Previous play" disabled={prior === undefined} onClick={() => seek(prior)}><ChevronLeft aria-hidden="true"/></button>
          <button className="run-replay" onClick={toggle}>
            {playing ? <Pause size={16} aria-hidden="true"/> : end ? <RotateCcw size={16} aria-hidden="true"/> : <Play size={16} aria-hidden="true"/>}
            {playing ? 'Pause replay' : end ? 'Replay again' : 'Play replay'}
          </button>
          <button aria-label="Next play" disabled={next === undefined} onClick={() => seek(next)}><ChevronRight aria-hidden="true"/></button>
          <select aria-label="Replay plays" value={filter} onChange={event => {
            const choice = event.target.value;
            setFilter(choice);
            const available = indexes(choice);
            // Expand a shot to the full replay in place to inspect the build-up.
            seek((reel||momentReel) && available.includes(position) ? position : available[0]);
          }}>
            {momentReel&&<option value="moments">Selected player moments</option>}
            {reel && <option value="film">Selected shots</option>}
            {highlights.size > 0 && <option value="highlights">Highlights</option>}
            <option value="all">All plays</option>
            {frames.some(isScoring) && <option value="scores">Scoring plays</option>}
            {periods.map(period => <option key={period} value={period}>{livePeriodLabel(period,rules)}</option>)}
          </select>
          <select aria-label="Replay speed" value={rate} onChange={event => setRate(Number(event.target.value))}>
            {[.5,1,2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
        </div>
      </div>
    </div>
  </dialog>, document.body);
}

export function SavedCourtReplay({ game, teams }: { game: SimulatedGameResult; teams: Team[] }) {
  const recording = useMemo(() => savedCourtGame(game, teams), [game, teams]);
  return recording ? <ReplayButton game={recording} /> : null;
}
