import { createPortal } from 'react-dom';
import { Film, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { BroadcastMoment } from '../game/broadcastReplay';
import { type CourtGame, TacticalCourt } from './TacticalCourt';
import { canDraw3D, type CourtView, type Dimension } from './courtDimension';
import { livePeriodLabel } from '../game/liveCoaching';
import { usePlayClock } from './usePlayClock';
import { cameraPreference, courtCamera } from '../game/courtBroadcast';
import { recordedCameraChoices } from '../game/broadcastEquipment';
import { readLocalPreference } from '../game/localSave';

/** Reconstruct just one already-viewed action from its recorded tape. Nothing
 * in this component owns the match cursor, clock, or simulation. */
export function BroadcastInstantReplay({ game, moment, dimension, lite, close }: {
  game: CourtGame; moment: BroadcastMoment; dimension: Dimension; lite: boolean; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // A second live GPU context is unsuitable for software-only WebGL.
  const [initial] = useState<Dimension>(()=>dimension==='3d' && canDraw3D(true) ? '3d' : 'flat');
  const [own, setOwn] = useState(initial);
  const [localLite, setLocalLite] = useState(lite);
  const [angle] = useState(()=>{
    const current = courtCamera(readLocalPreference(cameraPreference));
    const choices = recordedCameraChoices(game.cameraCapture,initial==='3d').map(([camera])=>camera);
    const desired = initial==='flat' ? current==='corner'?'tactical':'corner' : current===moment.camera ? moment.camera==='basket'?'courtside':'basket' : moment.camera;
    return choices.includes(desired) ? desired : choices.find(camera=>camera!==current) ?? 'broadcast';
  });
  const [ready,setReady] = useState(initial === 'flat');
  const [pending,setPending] = useState(true);
  const [rate,setRate] = useState(1);
  const position = game.frames.findIndex(frame => frame.index === moment.index);
  const frame = game.frames[position];
  const view: CourtView = [own, next=>{if(next==='3d'&&!canDraw3D(true))return;setReady(next==='flat');setOwn(next);}, { lite:localLite, setLite:setLocalLite }];
  // Never wait indefinitely for a second 3D canvas. Keep the live renderer and
  // its settings untouched; if necessary this clip is a flat reconstruction.
  useEffect(() => {
    if (ready || own === 'flat') return;
    const timer = window.setTimeout(()=>{setOwn('flat');setReady(true);}, 3500);
    return ()=>window.clearTimeout(timer);
  }, [ready, own]);
  useEffect(() => {
    dialog.current?.showModal();
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = ()=>{if(query.matches)dialog.current?.close();};
    query.addEventListener('change',change);
    return ()=>query.removeEventListener('change',change);
  }, []);
  // Short replay with a hold on the outcome. A slower rate never touches the
  // underlying match clock. The only completion is returning to that match.
  const duration = 2800/(rate || 1);
  usePlayClock(String(pending), ready && rate > 0, pending ? duration : 850, ()=>{
    if (pending) setPending(false);
    else dialog.current?.close();
  });
  return createPortal(<dialog ref={dialog} className="court-replay broadcast-instant-replay"
    aria-label="Broadcast replay" onClose={close} data-recorded-index={moment.index}>
    <header>
      <b><Film size={19} aria-hidden="true"/> Instant replay · {moment.label}</b>
      <span>{livePeriodLabel(frame.period,game.rules)} · Recorded play</span>
      <label>Speed <select aria-label="Broadcast replay speed" value={rate} onChange={event=>setRate(Number(event.target.value))}>
        <option value={0}>Pause</option><option value={.5}>0.5×</option><option value={1}>1×</option>
      </select></label>
      <button type="button" autoFocus onClick={()=>dialog.current?.close()}><SkipForward size={16} aria-hidden="true"/> Skip replay</button>
    </header>
    <div className="court-panel">
      <TacticalCourt {...game} replay fixedReplayDimension replayCamera={angle} position={position}
        previous={position-1} pending={pending} paused={!ready || rate === 0} quiet={false} duration={duration} view={view}
        onViewReady={setReady}/>
    </div>
  </dialog>, document.body);
}
