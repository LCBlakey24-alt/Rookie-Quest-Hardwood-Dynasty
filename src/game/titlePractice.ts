import { normaliseRotation } from './rotation';
import { detailedSkills } from './courtSkills';
import { physicalProfile } from './physicalProfile';
import { playerSkills } from './playerSkills';
import { canDunk } from './rimFinishing';
import type { CourtAction, CourtFrame } from './courtTape';
import type { RotationPlan, Team } from '../types/basketball';

/** Pure decorative practice choreography. It does not use the match RNG, settle
 * a fixture, modify players, or store a score. */
export function titlePractice(team: Team, rotation: RotationPlan) {
  const eligible = new Set(team.roster.filter(p => !(p.injury && p.injury.gamesRemaining > 0)).map(p => p.id));
  const plan = normaliseRotation(team, rotation);
  const home = plan.filter(p => p.isStarter && eligible.has(p.playerId)).slice(0,5).map(p=>p.playerId);
  const away = plan.filter(p => !p.isStarter && eligible.has(p.playerId)).sort((a,b)=>a.benchOrder-b.benchOrder).slice(0,5).map(p=>p.playerId);
  // Run balanced half-court sets when too few healthy players are available.
  const size = Math.min(home.length, away.length);
  const fives = { home: home.slice(0,size), away: away.slice(0,size) };
  const frames: CourtFrame[] = [];
  if (size < 2) return { ...fives, frames };
  for (let i=0;i<12;i++) {
    const side = i%2===0?'home':'away', opposition = side==='home'?'away':'home';
    const players=fives[side], index=Math.floor(i/2)%players.length, id=players[index];
    const player=team.roster.find(p=>p.id===id)!;
    const j=Math.floor(i/2)%3, zone=j===0?'above':j===1?'mid':'rim';
    const body=physicalProfile(player,detailedSkills(player,playerSkills(player)));
    const finish=zone==='rim'?(canDunk(body,'drivingDunk') && i%4===0?'drivingDunk':'drivingLayup'):undefined;
    const made=i%5!==3;
    const action: CourtAction = { kind:made?'make':'miss',side,playerId:id,zone,
      ...(made?{points:zone==='above'?3:2}:{}), ...(finish?{finish}:{}),
      handlerId:players[(index+1)%players.length], assistId:players[(index+1)%players.length],
      defenderId:fives[opposition][index], defence:'Man-to-Man' };
    frames.push({ ...fives,index:i,period:1,homeScore:0,awayScore:0,action });
  }
  return { ...fives, frames };
}
