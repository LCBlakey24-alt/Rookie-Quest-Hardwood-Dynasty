import { allowedRecordedCamera } from '../game/broadcastEquipment';
import { Film, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { livePeriodLabel } from '../game/liveCoaching';
import { socialHighlights, type SocialClipSource, type SocialHighlight } from '../game/socialHighlights';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { openingDimension } from './courtDimension';
import { savedCourtGame } from './savedCourtGame';
import { TacticalCourt, type CourtGame } from './TacticalCourt';
import { usePlayClock } from './usePlayClock';
import '../styles/social-highlights.css';

type Props = { games: readonly SimulatedGameResult[]; teamId: string; teamName: string; teams: readonly Team[];
  season: number; source: SocialClipSource };

export function SocialHighlights({ games, teamId, teamName, teams, season, source }: Props) {
  const clips = useMemo(() => socialHighlights(games, teamId, source, season), [games, teamId, source, season]);
  const [selected,setSelected] = useState<{ clip: SocialHighlight; game: CourtGame; position: number }>();
  const [unavailable,setUnavailable] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const account = source === 'fan' ? 'Row Six Regular · Supporter' : teamName + ' · Club media';
  return <section className="gm-social-highlights" aria-label={source === 'fan' ? 'Fan replay clips' : 'Club replay clips'}>
    <h4>Match clips</h4>
    {!clips.length && <p className="gm-phone-muted">No verified match clips yet. Watch and finish a Coach Live game to save match footage.</p>}
    {clips.map(clip => <article key={clip.id} className="gm-media-card gm-clip-card" data-source={source}>
      <strong>{account}</strong>
      <p>{clip.headline}</p>
      <small>Scene score {clip.homeScore}–{clip.awayScore} · Season {season}</small>
      <button type="button" className="gm-clip-cover" aria-haspopup="dialog" onClick={event => {
        trigger.current = event.currentTarget;
        const game = savedCourtGame(clip.result, teams);
        const position = game?.frames.findIndex(frame => frame.index === clip.frameIndex) ?? -1;
        setUnavailable(game && position >= 0 ? undefined : clip.id);
        if (game && position >= 0) setSelected({ clip, game, position });
      }} aria-label={'Watch ' + (source === 'fan' ? 'fan' : 'club') + ' clip · ' + clip.headline}>
        <Film aria-hidden="true" size={20}/><span><b>{source === 'fan' ? 'Fan-style angle' : 'Club camera'}</b><small>Recorded game replay</small></span><Play size={20} aria-hidden="true"/>
      </button>
      <small className="gm-phone-muted">Fictional in-game post · reconstructed from the saved match recording.</small>
      {unavailable === clip.id && <p role="status">This recording is no longer available. The saved match result is unchanged.</p>}
    </article>)}
    {selected && <SocialClipDialog {...selected} close={() => {
      setSelected(undefined);
      trigger.current?.focus({ preventScroll:true });
    }}/>}
  </section>;
}

function SocialClipDialog({ clip, game, position, close }: { clip: SocialHighlight; game: CourtGame; position: number; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const quiet = Boolean(document.body.classList.contains('reduced-motion') || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [dimension,setDimension] = useState(() => openingDimension(quiet));
  const [lite,setLite] = useState(true);
  const [ready,setReady] = useState(dimension === 'flat');
  const [playing,setPlaying] = useState(false);
  const [iteration,setIteration] = useState(0);
  const frame = game.frames[position];
  const camera = allowedRecordedCamera(game.cameraCapture,dimension==='3d',clip.source === 'fan' ? 'corner' : 'broadcast');
  const duration = 3000;
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  usePlayClock(String(iteration), playing && ready, duration, () => setPlaying(false));
  return createPortal(<dialog ref={dialog} className="court-replay gm-social-clip-dialog" data-source={clip.source} aria-label="Social match clip" onClose={event => {
    event.stopPropagation();
    close();
  }}>
    <header><b><Film size={18} aria-hidden="true"/> {clip.source === 'fan' ? 'Fan-style replay' : 'Club media replay'}</b>
      <button type="button" onClick={() => dialog.current?.close()}><X aria-hidden="true" size={16}/> Close clip</button></header>
    <div className="gm-social-clip-caption"><strong>{clip.headline}</strong>
      <small>{game.home.shortName} {frame.homeScore}–{frame.awayScore} {game.away.shortName} · {livePeriodLabel(frame.period,game.rules)}</small>
      <p>Reconstruction of a recorded play, not phone footage.{camera === 'corner' ? ' Elevated corner viewpoint.' : ' Main sideline viewpoint (recorded camera available).'}</p>
    </div>
    <div className="court-panel gm-social-clip-picture">
      <TacticalCourt {...game} replay position={position} previous={position-1} iteration={iteration}
        pending={playing && !quiet} duration={duration} quiet={quiet} paused={!playing || !ready}
        replayCamera={camera} onViewReady={setReady}
        view={[dimension,(value) => { setPlaying(false); setDimension(value); setReady(value === 'flat'); },{lite,setLite}]}/>
    </div>
    <div className="gm-social-clip-controls">
      <button className="run-replay" type="button" disabled={playing || !ready || quiet} onClick={() => {
        setIteration(value => value + 1); setPlaying(true);
      }}><RotateCcw aria-hidden="true" size={16}/> {playing ? 'Playing clip…' : 'Play clip'}</button>
      {quiet && <span role="status">Reduced motion · recorded still</span>}
      {!ready && <span role="status">Preparing 3D view</span>}
    </div>
  </dialog>, document.body);
}
