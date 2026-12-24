import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import type { SimulatedGameResult } from './simulateGame';
import { transferMoves } from './transferBook';
import { socialState, teamRivalries } from './worldSocial';
const bounded=(n:number)=>Math.max(0,Math.min(100,Math.round(n)));
export type ConfidenceFactor={label:string;change:number};
export function clubConfidence(team:Team,history:CareerHistory,season:number,games:readonly SimulatedGameResult[],board:number){
 const played=games.filter(g=>g.homeTeamId===team.id||g.awayTeamId===team.id).slice(-10);
 const wins=played.filter(g=>g.winnerTeamId===team.id).length;
 const losses=played.length-wins;
 const factors:ConfidenceFactor[]=[{label:'Recent wins and losses',change:wins*3-losses*3}];
 const heavy=played.filter(g=>g.winnerTeamId!==team.id&&Math.abs(g.homeScore-g.awayScore)>=20).length;
 if(heavy)factors.push({label:'Heavy defeats',change:-Math.min(8,heavy*2)});
 const moves=transferMoves(history,season).filter(m=>m.from===team.id||m.to===team.id).slice(-6);
 if(moves.length)factors.push({label:'Recent confirmed transfers',change:moves.reduce((sum,m)=>sum+(m.to===team.id?2:-2),0)});
 const fanMoves=(history.fanMoves??[]).filter(m=>m.season===season).slice(-4);
 if(fanMoves.length)factors.push({label:'Recent roster decisions',change:fanMoves.reduce((sum,m)=>sum+(m.kind==='signed'?1:-1),0)});
 const official=socialState(history).stories.filter(s=>s.clubId===team.id&&s.season===season&&s.kind==='official').slice(0,6);
 if(official.length)factors.push({label:'Club media and communications',change:official.reduce((sum,s)=>sum+(s.supporterImpact??0),0)});
 const supporters=bounded(62+factors.reduce((sum,f)=>sum+f.change,0));
 const morale=team.roster.length?team.roster.reduce((sum,p)=>sum+p.morale,0)/team.roster.length:50;
 const rivalry=teamRivalries(history,team).reduce((sum,r)=>sum+r.intensity,0);
 return {supporters,board:bounded(board),squad:bounded(morale-Math.min(15,rivalry*2)),factors, squadMorale:bounded(morale),chemistryPenalty:Math.min(15,rivalry*2)};
}
