import { teamTrainingBonus } from './teamTrainingProgress';
import type { DetailedSkills } from './courtSkills';
import type { Player } from '../types/basketball';
import type { physicalProfile } from './physicalProfile';

type Body = ReturnType<typeof physicalProfile>;
type Context = 'standing' | 'driving' | 'contact';
export const rimFinishLabels = {
  standingDunk: 'Standing dunk', drivingDunk: 'Driving dunk', contactDunk: 'Contact dunk',
  standingLayup: 'Standing layup', drivingLayup: 'Driving layup', contactLayup: 'Contact layup',
} as const;
type Finish = keyof typeof rimFinishLabels;
export type RimFinish = Finish;
type Ratings = Record<Finish, number>;
const keys = {
  standing: ['standingDunk', 'standingLayup'],
  driving: ['drivingDunk', 'drivingLayup'],
  contact: ['contactDunk', 'contactLayup'],
} as const;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const grade = (n: number) => clamp(Math.round(n), 25, 99);
const dunkContext: Record<'standingDunk' | 'drivingDunk' | 'contactDunk', Context> = {
  standingDunk: 'standing', drivingDunk: 'driving', contactDunk: 'contact',
};

export function rimFinishingRatings(player: Player, finishing: number, traits: DetailedSkills, body: Body): Ratings {
  const big = player.position === 'C' || player.position === 'PF';
  const slasher = player.archetype === 'Slasher';
  const control = (body.handSpan - 22) * .7;
  const upper = (body.benchFive - 72.5) * .12;
  return {
    standingDunk: grade(teamTrainingBonus(player, 'standingDunk') + finishing + (body.standingJump - 65) * .28 + (traits.strength - 72) * .20 + (big ? 3 : -2)),
    drivingDunk: grade(teamTrainingBonus(player, 'drivingDunk') + finishing + (body.approachJump - 77) * .30 + (traits.acceleration - 72) * .21 + (slasher ? 5 : 0)),
    contactDunk: grade(teamTrainingBonus(player, 'contactDunk') + finishing - 10 + (body.approachJump - 77) * .20 + (body.legStrength - 72) * .35 + upper + control),
    standingLayup: grade(teamTrainingBonus(player, 'standingLayup') + finishing + (big ? 4 : 0) + control),
    drivingLayup: grade(teamTrainingBonus(player, 'drivingLayup') + finishing + (traits.speedWithBall - 72) * .21 + (slasher ? 4 : 0) + control),
    contactLayup: grade(teamTrainingBonus(player, 'contactLayup') + finishing - 5 + (body.legStrength - 72) * .25 + upper + control),
  };
}

export function canDunk(body: Body, finish: keyof typeof dunkContext) {
  const context = dunkContext[finish];
  const jump = context === 'standing' ? body.standingJump : body.approachJump;
  // Tuned game thresholds; traffic requires more clearance than an open finish.
  return body.reach + jump >= (context === 'contact' ? 323 : context === 'driving' ? 319 : 315);
}

export function chooseRimFinish(ratings: Ratings, body: Body, transition: boolean, defenderContest: number, trafficRoll: number, finishRoll: number) {
  const traffic = clamp((transition ? .18 : .28) + (defenderContest - 72) * .005, .08, .55);
  const moving = (1 - traffic) * (transition ? .72 : .36);
  const context: Context = trafficRoll < traffic ? 'contact' : trafficRoll < traffic + moving ? 'driving' : 'standing';
  const [dunk, layup] = keys[context];
  const dunkChance = canDunk(body, dunk)
    ? clamp((context === 'contact' ? .19 : .36) + (ratings[dunk] - ratings[layup]) * .013, .06, .68) : 0;
  const style = finishRoll < dunkChance ? dunk : layup;
  return { style, context, rating: ratings[style] };
}

export function rimFinishingInput(zoneRating: number, techniqueRating: number) {
  return .52 * zoneRating + .48 * techniqueRating;
}
