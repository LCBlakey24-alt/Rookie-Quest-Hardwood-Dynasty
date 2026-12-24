import { useEffect, useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { CourtFrame } from '../game/courtTape';
import { groupedSounds, periodEndSounds, playSounds } from '../game/matchSound';
import type { SoundPreferences } from '../game/presentationPreferences';
import { playMatchSounds, preloadMatchSounds, startCrowd } from '../audio/sound';
import { throwsHeard } from './throwsHeard';

/** The sound of the live match, and its quick mute. It listens to what the screen has revealed, so it never runs ahead of the picture. */
export function MatchAudio(props: {
  frames: CourtFrame[]; shown?: CourtFrame; visibleCount: number; grouped: boolean;
  watching: boolean; minute: number; atBreak: boolean; finished: boolean; home: number; away: number;
  neutral?: boolean; grade?: number; sound: SoundPreferences; onSound: (value: SoundPreferences) => void;
}) {
  const { frames, shown, visibleCount, grouped, watching, minute, atBreak, finished, home, away, neutral, grade, sound, onSound } = props;
  const last = useRef({ visibleCount, minute, atBreak });
  const crowd = useRef<ReturnType<typeof startCrowd>>(undefined);
  useEffect(() => {
    const before = last.current;
    last.current = { visibleCount, minute, atBreak };
    if (minute > before.minute && (!before.minute || before.atBreak)) playMatchSounds([{ sound: 'whistle', volume: .7 }]);
    if (visibleCount > before.visibleCount) {
      const fresh = (frame: CourtFrame) => frame.index >= before.visibleCount && frame.index < visibleCount;
      if (grouped) playMatchSounds(groupedSounds(frames.filter(fresh), neutral));
      else if (shown && fresh(shown)) playMatchSounds(playSounds(shown, neutral, throwsHeard(shown.index)));
    }
    if (atBreak && !before.atBreak && minute) playMatchSounds(periodEndSounds(finished, home, away, neutral));
  }, [visibleCount, minute, atBreak, grouped, frames, shown, finished, home, away, neutral]);
  useEffect(() => {
    // A page opened straight onto a match may only make sound once the player has pressed something, so try again then.
    if (sound.on && !crowd.current) { preloadMatchSounds(); crowd.current = startCrowd(grade); }
    crowd.current?.settle(watching);
  }, [sound.on, watching, grade]);
  useEffect(() => () => { crowd.current?.stop(); crowd.current = undefined; }, []);
  return <button type="button" className="secondary-action" aria-pressed={sound.on} onClick={() => onSound({ ...sound, on: !sound.on })}>
    {sound.on ? <Volume2 aria-hidden="true"/> : <VolumeX aria-hidden="true"/>} Sound
  </button>;
}
