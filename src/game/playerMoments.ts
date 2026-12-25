import type { CourtFrame } from './courtTape';

export const playerMomentLabels = {
  basket: 'Baskets', rebound: 'Rebounds', assist: 'Assists', steal: 'Steals', block: 'Blocks',
  miss: 'Missed or blocked shots', turnover: 'Turnovers', freeThrows: 'Free throws',
} as const;
export const playerMomentTitles = {
  basket: 'Basket', rebound: 'Rebound', assist: 'Assist', steal: 'Steal', block: 'Block',
  miss: 'Missed or blocked shot', turnover: 'Turnover', freeThrows: 'Free throws',
} as const;
export type PlayerMomentKind = keyof typeof playerMomentLabels;
export type PlayerMoment = { position:number; kind:PlayerMomentKind };

/** Index only the validated tape. A defender owns a block/steal, its opposing
 * secondary actor owns the failed shot/turnover. A pass or presence alone is
 * not an assist: it must be recorded against a made basket. */
export function playerMoments(frames:readonly CourtFrame[],side:'home'|'away',playerId:string):PlayerMoment[] {
  if(!playerId)return [];
  return frames.flatMap(({action}, position)=>{
    const same=action.side===side, actor=action.playerId===playerId;
    let kind:PlayerMomentKind|undefined;
    if(same&&actor) switch(action.kind){
      case 'make':kind='basket';break;
      case 'rebound':kind='rebound';break;
      case 'steal':kind='steal';break;
      case 'block':kind='block';break;
      case 'miss':kind='miss';break;
      case 'turnover':kind='turnover';break;
      case 'freeThrows':kind='freeThrows';break;
    }
    else if(same&&action.kind==='make'&&action.assistId===playerId)kind='assist';
    else if(!same&&action.secondaryId===playerId){
      if(action.kind==='block')kind='miss';
      else if(action.kind==='steal')kind='turnover';
    }
    return kind?[{position,kind}]:[];
  });
}
