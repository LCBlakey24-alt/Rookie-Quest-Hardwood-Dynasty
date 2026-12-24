import { Box, Film, LayoutPanelTop, ListVideo, Timer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { watchingMinutes, type Coverage } from '../game/courtPlayback';
import type { PlaybackSpeed } from '../game/liveMatchSettings';
import { canDraw3D, retry3DCheck, type CourtQuality, type Dimension } from './courtDimension';
import '../styles/match-view.css';

function Choice({ icon, title, children, chosen, disabled, pick }: {
  icon: ReactNode; title: string; children: ReactNode; chosen: boolean; disabled?: boolean; pick: () => void;
}) {
  return <button type="button" aria-pressed={chosen} disabled={disabled} onClick={pick}>
    {icon}<span><b>{title}</b><small>{children}</small></span>
  </button>;
}

/** Asked once before tip-off. The same choices stay above the court for the whole match. */
export function MatchView({ dimension, onDimension, coverage, onCoverage, speed, quiet, minutes, quality, chart, onChart }: {
  dimension: Dimension; quality?: CourtQuality; chart?: boolean; onChart?: ()=>void; onDimension: (value: Dimension) => void; coverage: Coverage; onCoverage: (value: Coverage) => void;
  speed: PlaybackSpeed; quiet: boolean; minutes: number;
}) {
  const [able,setAble] = useState(()=>canDraw3D(false));
  const [retried,setRetried]=useState(false);
  const length = (value: Coverage) => quiet ? '' : ` About ${watchingMinutes(value, speed, minutes)} min.`;
  return <section className="match-view" aria-labelledby="match-view-title">
    <h2 id="match-view-title">How do you want to watch?</h2>
    <div role="group" aria-label="View">
      <Choice icon={<Box aria-hidden="true" />} title="3D match" chosen={!chart&&dimension === '3d' && !quality?.lite} disabled={!able} pick={() => {quality?.setLite(false);onDimension('3d')}}>
        {!able ? 'WebGL 2 is unavailable in this browser. Use the 2D view, or check your browser graphics settings.' : canDraw3D(true) ? 'Watch the players from the stands.' : 'Watch the players from the stands. Reduced graphics mode; it may be slow on this computer.'}
      </Choice>
      {quality && <Choice icon={<Box aria-hidden="true" />} title="3D Lite" chosen={!chart&&dimension==='3d' && quality.lite} disabled={!able} pick={()=>{quality.setLite(true);onDimension('3d')}}>
        Lighter 3D court without spectators, reflections or expensive shadows. Recommended for weaker laptops.
      </Choice>}
      <Choice icon={<LayoutPanelTop aria-hidden="true" />} title="2D court" chosen={!chart&&dimension === 'flat'} pick={() => onDimension('flat')}>
        Read each play from above, like a tactics board.
      </Choice>
      {onChart&&<Choice icon={<LayoutPanelTop aria-hidden="true" />} title="Shot chart" chosen={!!chart} pick={onChart}>Track made and missed shots by player and team, without player animations.</Choice>}
    </div>
    {!able&&<div className="match-graphics-retry"><button type="button" className="secondary-action" onClick={()=>{setAble(retry3DCheck());setRetried(true)}}>Retry 3D check</button>{retried&&<span role="status">WebGL 2 is still unavailable. Continue in 2D or restart the browser after checking graphics acceleration.</span>}</div>}
    <div role="group" aria-label="Show">
      <Choice icon={<Timer aria-hidden="true" />} title="Full match" chosen={coverage === 'match'} pick={() => onCoverage('match')}>
        The whole game with the clock running.{length('match')}
      </Choice>
      <Choice icon={<ListVideo aria-hidden="true" />} title="Every play" chosen={coverage === 'all'} pick={() => onCoverage('all')}>
        One after another, with no waiting.{length('all')}
      </Choice>
      <Choice icon={<Film aria-hidden="true" />} title="Highlights" chosen={coverage === 'highlights'} pick={() => onCoverage('highlights')}>
        The key plays only.{length('highlights')}
      </Choice>
    </div>
    <p>{quiet ? 'Reduced motion is on, so plays appear as still positions, one minute of the game at a time.'
      : speed === 'Real time' ? 'Players move at the speed real people do.' : `Playback speed is ${speed}. Pick Real time to see players move at true speed.`} You can change all of this during the match.</p>
  </section>;
}
