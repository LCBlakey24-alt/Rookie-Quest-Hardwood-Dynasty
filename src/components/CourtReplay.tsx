import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Film, Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { courtFrames } from '../game/courtTape';
import { isScoring } from '../game/courtMotion';
import { livePeriodLabel } from '../game/liveCoaching';
import { reportClub } from '../game/matchPresentation';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { TacticalCourt, type CourtGame } from './TacticalCourt';

type Props = { game: CourtGame; instant?: boolean; onOpen?: () => void; reduced?: boolean };

export function ReplayButton({ game, instant, onOpen, reduced }: Props) {
  const [open,setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return <>
    <button type="button" ref={button} className="court-replay-open" disabled={!game.frames.length}
      aria-haspopup="dialog" onClick={() => { onOpen?.(); setOpen(true); }}>
      <Film size={18} aria-hidden="true" />{instant ? 'Instant replay' : 'Watch replay'}
    </button>
    {open && createPortal(<Replay game={game} instant={instant} reduced={reduced} close={() => {
      setOpen(false);
      button.current?.focus({preventScroll:true});
    }} />, document.body)}
  </>;
}

function Replay({ game, instant, reduced, close }: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [quiet,setQuiet] = useState(() => Boolean(reduced || document.body.classList.contains('reduced-motion') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  const [filter,setFilter] = useState('all');
  const [position,setPosition] = useState(instant ? Math.max(0,game.frames.length-(quiet ? 1 : 4)) : 0);
  const [state,setState] = useState<'playing' | 'paused' | 'stopped' | 'ended'>(quiet ? 'stopped' : 'playing');
  const [iteration,setIteration] = useState(0);
  const elapsed = useRef(0);
  const playing = state === 'playing';
  const [rate,setRate] = useState(1);
  const duration = 1900 / rate;
  const { frames, rules } = game;
  const choices = frames.flatMap((frame,i) => filter === 'all' || (filter === 'scores' ? isScoring(frame) : frame.period === Number(filter)) ? [i] : []);
  const current = choices.indexOf(position);
  const next = choices[current+1];
  const prior = choices[current-1];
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
  useEffect(() => {
    if (!playing) return;
    // Keep the same point in a play across pauses and speed changes.
    const start = performance.now();
    let finished = false;
    const timer = window.setTimeout(() => {
      finished = true;
      elapsed.current = 0;
      if (next === undefined) setState('ended');
      else setPosition(next);
    }, duration * (1 - elapsed.current));
    return () => {
      window.clearTimeout(timer);
      if (!finished) elapsed.current = Math.min(1,elapsed.current + (performance.now() - start) / duration);
    };
  }, [duration, playing, next, position]);
  function seek(index: number) {
    setState('stopped');
    setPosition(index);
    setIteration(i => i + 1);
  }
  function toggle() {
    if (state === 'ended') setPosition(choices[0]);
    if (state === 'stopped' || state === 'ended') {
      elapsed.current = 0;
      setIteration(i => i + 1);
    }
    setState(playing ? 'paused' : 'playing');
  }
  const end = state === 'ended';
  return <dialog ref={dialog} className="court-replay" onClose={close} aria-label="Match replay">
    <header>
      <b><Film size={19} aria-hidden="true"/> {instant ? 'Instant replay' : 'Match replay'}</b>
      <span>{game.home.name} · {game.away.name}</span>
      <button onClick={() => dialog.current?.close()}><X size={16} aria-hidden="true"/>{instant ? 'Back to match' : 'Close replay'}</button>
    </header>
    <div className="court-panel">
      <TacticalCourt {...game} replay iteration={iteration} position={position} duration={duration} quiet={quiet} paused={!playing} />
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
            seek(frames.findIndex(frame => choice === 'all' || (choice === 'scores' ? isScoring(frame) : frame.period === Number(choice))));
          }}>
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
  </dialog>;
}

export function SavedCourtReplay({ game, teams }: { game: SimulatedGameResult; teams: Team[] }) {
  const replay = game.liveReplay;
  const frames = useMemo(() => replay && courtFrames(replay.court,replay.lines), [replay]);
  const home = teams.find(t => t.id === game.homeTeamId);
  const away = teams.find(t => t.id === game.awayTeamId);
  const final = frames?.at(-1);
  if (!home || !away || !replay || !frames || !final || final.homeScore !== game.homeScore || final.awayScore !== game.awayScore) return null;
  return <ReplayButton game={{
    frames, lines:replay.lines, home:reportClub(home,game.presentation,'home'), away:reportClub(away,game.presentation,'away'),
    kits:game.kits, neutral:game.neutralVenue, rules:game.competitionRulesId, box:[...(game.homeBoxScore ?? []), ...(game.awayBoxScore ?? [])],
  }} />;
}
