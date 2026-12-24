import {positionSkills, courtPositions} from './positionFamiliarity';
import type {Position} from '../types/basketball';
import type { TeamTrainingIntensity, TeamTrainingSessionId } from './teamTrainingEffects';
import type { TeamTrainingSkill } from './teamTrainingProgress';

type Target = { label: string; session: TeamTrainingSessionId; skills: readonly TeamTrainingSkill[]; position?:Position };
export const playerTrainingProgrammes = {
  offence: {label:'Offence', session:'playmaking', skills:['pass','finish','mid','above']},
  defence: {label:'Defence', session:'interiorDefence', skills:['perimeter','protect','defensiveBoard']},
  inside: {label:'Inside scoring', session:'finishing', skills:['finish','paint','contactLayup']},
  threes: {label:'Three-point shooting', session:'spotShooting', skills:['corner','above']},
  creation: {label:'Ball handling and passing', session:'playmaking', skills:['handle','pass']},
  physical: {label:'Physical development', session:'strength', skills:['strength','vertical','acceleration']},
} as const satisfies Record<string, Target>;

export const playerTrainingSkills = {
  corner: {label:'Corner three', session:'spotShooting', skills:['corner']},
  above: {label:'Above-the-break three', session:'spotShooting', skills:['above']},
  mid: {label:'Mid-range jumper', session:'spotShooting', skills:['mid']},
  freeThrow: {label:'Free throws', session:'spotShooting', skills:['freeThrow']},
  paint: {label:'Short paint touch', session:'finishing', skills:['paint']},
  standingDunk: {label:'Standing dunk', session:'finishing', skills:['standingDunk']},
  drivingDunk: {label:'Driving dunk', session:'finishing', skills:['drivingDunk']},
  contactDunk: {label:'Contact dunk', session:'finishing', skills:['contactDunk']},
  standingLayup: {label:'Standing layup', session:'finishing', skills:['standingLayup']},
  drivingLayup: {label:'Driving layup', session:'finishing', skills:['drivingLayup']},
  contactLayup: {label:'Contact layup', session:'finishing', skills:['contactLayup']},
  handle: {label:'Ball handling', session:'playmaking', skills:['handle']},
  pass: {label:'Passing', session:'playmaking', skills:['pass']},
  perimeter: {label:'Perimeter defence', session:'perimeterDefence', skills:['perimeter']},
  protect: {label:'Rim protection', session:'interiorDefence', skills:['protect']},
  defensiveBoard: {label:'Defensive rebounding', session:'interiorDefence', skills:['defensiveBoard']},
  offensiveBoard: {label:'Offensive rebounding', session:'interiorDefence', skills:['offensiveBoard']},
  lateral: {label:'Lateral quickness', session:'perimeterDefence', skills:['lateral']},
  strength: {label:'Strength', session:'strength', skills:['strength']},
  vertical: {label:'Vertical leap', session:'explosiveness', skills:['vertical']},
  acceleration: {label:'Acceleration', session:'explosiveness', skills:['acceleration']},
  speedOffBall: {label:'Speed without the ball', session:'explosiveness', skills:['speedOffBall']},
} as const satisfies Record<string, Target>;

export const playerTrainingPositions = Object.fromEntries(courtPositions.map(position => [position, {
  label: position + ' role practice', session: (position === 'PG' || position === 'SG' ? 'playmaking' : position === 'SF' ? 'perimeterDefence' : 'interiorDefence'),
  skills: positionSkills[position], position,
}])) as Record<Position,Target>;
export type PlayerTrainingTarget = {kind:'programme'; id:keyof typeof playerTrainingProgrammes}
  | {kind:'skill'; id:keyof typeof playerTrainingSkills} | {kind:'position'; id:Position};
export type PlayerTrainingAssignment = {
  period:'morning'|'afternoon'|'evening'; target:PlayerTrainingTarget; intensity:TeamTrainingIntensity; coachId?:string;
};
export function trainingTarget(value: unknown): Target | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const {kind,id} = value as {kind?:string;id?:string};
  const table = kind==='programme' ? playerTrainingProgrammes : kind==='skill' ? playerTrainingSkills : kind==='position' ? playerTrainingPositions : undefined;
  return table && typeof id==='string' && Object.hasOwn(table,id) ? (table as Record<string,Target>)[id] : undefined;
}
