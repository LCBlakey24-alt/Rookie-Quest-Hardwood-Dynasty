import { throwsMade, type CourtFrame } from './courtTape';

/** What a listener hears for something that has just been shown. Sound follows the picture; nothing here can change a match. */
export type MatchSound = 'swish' | 'rim' | 'block' | 'whistle' | 'buzzer' | 'cheer' | 'groan';
export type SoundCue = { sound: MatchSound; volume: number; delay?: number };

const lead = (frame: CourtFrame) => frame.action.side === 'home'
  ? frame.homeScore - frame.awayScore : frame.awayScore - frame.homeScore;

/** The hall backs the home side. At a neutral venue it enjoys good basketball from anyone. */
function reaction(good: boolean, neutral: boolean, volume: number, delay = 0): SoundCue {
  return good || neutral ? { sound: 'cheer', volume: neutral ? volume * .8 : volume, delay } : { sound: 'groan', volume: volume * .7, delay };
}

/** `heard` is how many free throws of this play a court has already sounded, one by one, as it showed them. */
export function playSounds(frame: CourtFrame, neutral = false, heard = 0): SoundCue[] {
  const { action } = frame;
  const home = action.side === 'home';
  const after = lead(frame);
  const swing = after >= 0 && after - (action.points ?? 0) <= 0 ? .2 : 0;
  switch (action.kind) {
    case 'make':
      return [...(action.whistle ? [{ sound: 'whistle', volume: .8, delay: .1 } as const] : []), { sound: 'swish', volume: 1 }, reaction(home, neutral, (action.points === 3 ? .75 : .45) + swing, .12)];
    case 'miss': return [{ sound: 'rim', volume: .8 }];
    case 'block': return [{ sound: 'block', volume: 1 }, reaction(home, neutral, .6, .08)];
    case 'steal': return [reaction(home, neutral, .4)];
    case 'turnover': return action.whistle ? [{ sound: 'whistle', volume: .8 }, ...(neutral ? [] : [reaction(!home, false, .28, .2)])] : neutral ? [] : [reaction(!home, false, .28)];
    case 'foul': return [{ sound: 'whistle', volume: .8 }];
    case 'freeThrows': {
      // A court that shows every throw has sounded the earlier ones already. What is left is heard now, in the order it was taken.
      const made = throwsMade(action), left = made.length ? made.slice(Math.min(Math.max(0, heard), made.length - 1)) : [!!action.points];
      const shots = left.map((good, i): SoundCue => ({ ...throwSound(good), delay: i * .34 }));
      return left.some(Boolean) ? [...shots, reaction(home, neutral, .28 + swing, (shots.length - 1) * .34 + .12)] : shots;
    }
    default: return [];
  }
}

/** One free throw: through the net, or off the ring. */
export const throwSound = (made: boolean): SoundCue => made ? { sound: 'swish', volume: .8 } : { sound: 'rim', volume: .7 };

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
