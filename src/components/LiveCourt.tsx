import { useState } from 'react';
import type { CourtFrame } from '../game/courtTape';
import type { NaturalClock } from '../game/courtClock';
import { captureCameras, historicalCameraCapture } from '../game/broadcastEquipment';
import { courtCoverage, type Coverage } from '../game/courtPlayback';
import { followed } from '../game/officials';
import { selectLiveFive, type LiveCoaching } from '../game/liveCoaching';
import type { MatchAtBreak } from '../game/simulateGame';
import { CourtSubs } from './CourtSubs';
import { ReplayButton } from './CourtReplay';
import type { CourtView } from './courtDimension';
import { TacticalCourt } from './TacticalCourt';
import { LiveShotChart } from './LiveShotChart';

export function LiveCourt({ match, live, onFive, visibleCount, paused, locked, quiet, duration, pause,
  frames, timed, told, position, previous, inFlight, coverage, onCoverage, view, clock, starters, chart, onCourt }: {
  match: MatchAtBreak; live: LiveCoaching; onFive: (ids: string[] | null) => void; visibleCount: number;
  paused: boolean; locked: boolean; quiet: boolean; duration: number; pause: () => void;
  /** The recorded plays, and the same ones as the court runs them now. A replay always runs at its own pace. */
  frames: CourtFrame[]; timed: CourtFrame[]; told: readonly string[]; position: number; previous: number; inFlight: boolean;
  coverage: Coverage; onCoverage: (coverage: Coverage) => void; view: CourtView; clock?: NaturalClock;
  starters: LiveCoaching['starters']; chart?: boolean; onCourt?: ()=>void;
}) {
  const [slot,setSlot] = useState(-1);
  // Never expose an unfinished shot to the replay, its timeline or commentary.
  const game = {
    home:match.home.team, away:match.away.team, kits:match.kits, neutral:match.neutralVenue, grade:match.presentation?.grade, fittings:match.presentation?.fittings, cameraCapture:match.neutralVenue?captureCameras():historicalCameraCapture(match.presentation?.grade,match.presentation?.fittings?.cameras,match.presentation?.cameraCapture),
    rules:live.rules, frames:frames.filter(frame => frame.index < visibleCount), lines:told.slice(0,visibleCount),
  };
  if (locked && slot !== -1) setSlot(-1);
  const noRecord = visibleCount > 0 && !frames.length;
  return <section className="court-panel" aria-label="Tactical court">
    {chart ? <LiveShotChart frames={game.frames} home={game.home} away={game.away} onCourt={()=>onCourt?.()}/> : noRecord ? <p className="court-unavailable">No court recording for these plays. The text feed is still available.</p> :
      <TacticalCourt {...game} subSide={live.sides} starters={starters} frames={timed.slice(0,position+1)} follows={followed(timed,position)}
        position={position} previous={previous} pending={inFlight} paused={paused} quiet={quiet} duration={duration} clock={clock} view={view}
        coverageControl={<select aria-label="Court coverage" value={coverage}
          onChange={e => onCoverage(courtCoverage(e.target.value))}>
          <option value="match">Full match</option><option value="all">Every play</option><option value="highlights">Highlights</option>
        </select>}
        onSelect={locked ? undefined : (id,side) => {
          if (side !== live.sides) return;
          const index = selectLiveFive(match,live,live.sides).indexOf(id);
          if (index >= 0) setSlot(index);
        }}
        controls={<ReplayButton instant coverage={coverage} game={game} reduced={quiet} view={view} onOpen={() => { pause(); setSlot(-1); }} />} />}
    <CourtSubs match={match} live={live} onFive={onFive} disabled={locked} pending={paused && visibleCount < live.feed.length} slot={slot} setSlot={setSlot}/>
  </section>;
}
