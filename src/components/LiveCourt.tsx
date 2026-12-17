import { useMemo, useState } from 'react';
import { courtFrames } from '../game/courtTape';
import { selectLiveFive, type LiveCoaching } from '../game/liveCoaching';
import type { MatchAtBreak } from '../game/simulateGame';
import { CourtSubs } from './CourtSubs';
import { ReplayButton } from './CourtReplay';
import { TacticalCourt } from './TacticalCourt';

export function LiveCourt({ match, live, onFive, visibleCount, paused, locked, quiet, duration, pause }: {
  match: MatchAtBreak; live: LiveCoaching; onFive: (ids: string[] | null) => void; visibleCount: number;
  paused: boolean; locked: boolean; quiet: boolean; duration: number; pause: () => void;
}) {
  const [slot,setSlot] = useState(-1);
  const tape = useMemo(() => courtFrames(live.court,live.feed),[live.court,live.feed]);
  // The engine settles a whole minute at once. Only exposed plays can reach
  // the floor, commentary card or instant replay, including while paused.
  const frames = tape.filter(frame => frame.index < visibleCount);
  const game = {
    home:match.home.team, away:match.away.team, kits:match.kits, neutral:match.neutralVenue,
    rules:live.rules, frames, lines:live.feed.slice(0,visibleCount),
  };
  const starters = live.starters.home.length ? live.starters : {
    home:selectLiveFive(match,live,'home'), away:selectLiveFive(match,live,'away'),
  };
  if (locked && slot !== -1) setSlot(-1);
  const noRecord = !frames.length && visibleCount > 0 && !tape.length;
  return <section className="court-panel" aria-label="Tactical court">
    {noRecord ? <p className="court-unavailable">No court recording for these plays. The text feed is still available.</p> :
      <TacticalCourt {...game} subSide={live.sides} starters={starters} position={frames.length-1} paused={paused} quiet={quiet} duration={duration}
        onSelect={locked ? undefined : (id,side) => {
          if (side !== live.sides) return;
          const index = selectLiveFive(match,live,live.sides).indexOf(id);
          if (index >= 0) setSlot(index);
        }}
        controls={<ReplayButton instant game={game} reduced={quiet} onOpen={() => { pause(); setSlot(-1); }} />} />}
    <CourtSubs match={match} live={live} onFive={onFive} disabled={locked} pending={paused && visibleCount < live.feed.length} slot={slot} setSlot={setSlot}/>
  </section>;
}
