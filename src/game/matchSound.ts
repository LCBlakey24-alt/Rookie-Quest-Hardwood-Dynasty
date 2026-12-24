import type { CourtFrame } from './courtTape';

/** What a listener hears for something that has just been shown. Sound follows the picture; nothing here can change a match. */
export type MatchSound = 'swish' | 'rim' | 'block' | 'whistle' | 'buzzer' | 'cheer' | 'groan';
export type SoundCue = { sound: MatchSound; volume: number; delay?: number };

const lead = (frame: CourtFrame) => frame.action.side === 'home'
  ? frame.homeScore - frame.awayScore : frame.awayScore - frame.homeScore;

/** The hall backs the home side. At a neutral venue it enjoys good basketball from anyone. */
function reaction(good: boolean, neutral: boolean, volume: number, delay = 0): SoundCue {
  return good || neutral ? { sound: 'cheer', volume: neutral ? volume * .8 : volume, delay } : { sound: 'groan', volume: volume * .7, delay };
}

export function playSounds(frame: CourtFrame, neutral = false): SoundCue[] {
  const { action } = frame;
  const home = action.side === 'home';
  const after = lead(frame);
  const swing = after >= 0 && after - (action.points ?? 0) <= 0 ? .2 : 0;
  switch (action.kind) {
    case 'make':
      return [{ sound: 'swish', volume: 1 }, reaction(home, neutral, (action.points === 3 ? .75 : .45) + swing, .12)];
    case 'miss': return [{ sound: 'rim', volume: .8 }];
    case 'block': return [{ sound: 'block', volume: 1 }, reaction(home, neutral, .6, .08)];
    case 'steal': return [reaction(home, neutral, .4)];
    case 'turnover': return neutral ? [] : [reaction(!home, false, .28)];
    case 'foul': return [{ sound: 'whistle', volume: .8 }];
    case 'freeThrows': {
      const made = action.points ?? 0;
      const shots: SoundCue[] = Array.from({ length: made }, (_, i) => ({ sound: 'swish', volume: .8, delay: i * .34 }));
      if (made < (action.attempts ?? made)) shots.push({ sound: 'rim', volume: .7, delay: made * .34 });
      return made ? [...shots, reaction(home, neutral, .28 + swing, (made - 1) * .34 + .12)] : shots;
    }
    default: return [];
  }
}

/** Several plays shown at once: one reaction to the balance of points, not a pile of noises. */
export function groupedSounds(frames: CourtFrame[], neutral = false): SoundCue[] {
  const net = frames.reduce((sum, { action }) => sum + (action.side === 'home' ? 1 : -1) * (action.points ?? 0), 0);
  if (!frames.some(({ action }) => action.points)) return [];
  return [reaction(net >= 0, neutral, Math.min(.85, .35 + Math.abs(net) * .07))];
}

/** The horn, and at the end of the game what the hall makes of it. */
export function periodEndSounds(finished: boolean, home: number, away: number, neutral = false): SoundCue[] {
  const horn: SoundCue = { sound: 'buzzer', volume: 1 };
  return finished && home !== away ? [horn, reaction(home > away, neutral, 1, .55)] : [horn];
}
