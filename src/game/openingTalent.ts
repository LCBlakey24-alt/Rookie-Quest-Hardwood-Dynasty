import { seededDrawKey } from './competitionRules';
import { seedShootingRatings } from './playerSkills';
import type { Player } from '../types/basketball';

/** A shared, versioned opening talent model. League depth may differ; neither
 * a player's name nor a club's country is an input to ability. No existing
 * career's signed players, established salaries or historical results change. */
export function balancedOpeningRoster(players: readonly Player[], league: string): Player[] {
  const draw = (id: string, field: string) => seededDrawKey('opening-talent-v1:'+id,field);
  const rank = (rows: readonly Player[], key: string) => [...rows].sort((a,b)=>draw(a.id,key)-draw(b.id,key)||a.id.localeCompare(b.id));
  const starters = rank(players.filter(p=>p.role==='Starter'),'breakout');
  const reserves = rank(players.filter(p=>p.role!=='Starter'),'depth');
  const star = starters[0]?.id;
  const weak = starters[1]?.id;
  const depth = reserves[0]?.id;
  const rotation = reserves.find(p=>p.role==='Rotation'&&p.id!==depth)?.id;
  // The original NABL generator had a higher floor for *every* roster slot.
  // Bring that league's base into line before applying the common variation.
  const leagueCorrection = league==='NABL' ? 2 : 0;
  const starFloor = league==='IB2' ? 77 : 80;
  return players.map(p=>{
    const base = p.overall-leagueCorrection;
    const spread = (draw(p.id,'spread-a')%9)+(draw(p.id,'spread-b')%9)-8;
    let overall = base+spread;
    if(p.id===star) overall=Math.max(starFloor,base+5+draw(p.id,'upside')%7);
    else if(p.id===weak) overall=base-5-draw(p.id,'weakness')%6;
    else if(p.id===depth) overall=Math.min(64,base-2-draw(p.id,'depth')%7);
    else if(p.id===rotation) overall=base+3+draw(p.id,'rotation')%6;
    overall=Math.max(50,Math.min(94,overall));
    // Some young low-rated players have high upside; some peak early.
    const formerUpside=Math.max(0,p.potential-p.overall);
    const growth=p.age<24?Math.max(2,Math.min(25,formerUpside+(draw(p.id,'growth')%9)-4)):formerUpside;
    const potential=Math.min(99,overall+growth);
    // Stock skills are seeded from ability, not reused from the old rating.
    // The authored specialist profiles remain supported by the seeder.
    return seedShootingRatings({...p,overall,potential,skills:undefined});
  });
}
