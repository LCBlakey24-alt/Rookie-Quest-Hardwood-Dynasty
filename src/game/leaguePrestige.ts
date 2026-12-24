import type { LeagueKey } from '../data/competitions';
import type { Player, Team } from '../types/basketball';
import { seededDrawKey } from './competitionRules';
import { playerPersonality,roleTarget } from './dressingRoom';

/** Fictional sporting reputation for this game's competitions. Not a factual
 * ranking of countries or real leagues, and never an attribute/skill bonus. */
export const leaguePrestige:Record<LeagueKey,number> = {
 NABL:94,ECL:88,IBL:84,IB2:64,BSBL:59,FPL:80,GBL:78,IPL:79,TSL:81,LPL:74,HBL:77,BPL:70,APL:68,OPS:76,KPL:69,CPL:74,JPL:73
};
export type LeagueMove = {from:LeagueKey;to:LeagueKey};
export function careerAmbition(player:Pick<Player,'id'>) {
 const ego=seededDrawKey('career-ambition-v1',player.id)%100;
 return {ego,prestigeDriven:ego>=65||playerPersonality(player).priority==='winning'};
}
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
function dropFor(move:LeagueMove,seller:Pick<Team,'reputation'>,buyer:Pick<Team,'reputation'>) {
 return Math.max(0,leaguePrestige[move.from]-leaguePrestige[move.to]-Math.max(0,buyer.reputation-seller.reputation)*.35);
}
/** An actual role can persuade an underused player; a transfer fee goes to
 * the old club, not the player. No magical salary increase in a transfer. */
export function leagueMinutesPremium(player:Player,seller:Team,buyer:Team,move:LeagueMove,loan:boolean,requested:boolean) {
 if(move.from===move.to||loan||player.overall<78)return 0;
 const drop=dropFor(move,seller,buyer);
 return clamp(Math.round(drop/8)+(careerAmbition(player).prestigeDriven&&player.overall>=78?2:0)-(requested?2:0)-(player.age>=33?2:0),0,7);
}
export function leagueMoveObjection(player:Player,seller:Team,buyer:Team,move:LeagueMove,loan:boolean,requested:boolean,minutes:number) {
 if(move.from===move.to||player.overall<75)return;
 const drop=dropFor(move,seller,buyer), ambition=careerAmbition(player),current=roleTarget(player);
 if(drop<10)return;
 const roleGain=minutes-current;
 // Prime stars with a major role feel their level is above a large step down.
 // A player seeking a move or underused youngster is a different case.
 if(!loan&&!requested&&player.age<33&&player.overall>=80&&current>=20&&drop>=18&&
   (ambition.prestigeDriven||drop>=29)) {
  return 'My client believes they belong in a stronger league. They are not interested in taking this step down.';
 }
 if(loan&&player.age<=24&&roleGain>=6)return;
 const needed=Math.min(28,current+Math.max(2,Math.round(drop/6))+(ambition.prestigeDriven?2:0)-(requested?3:0)-(player.age>=32?3:0));
 if(drop>=18&&minutes<needed)return 'My client would only consider this lower-league move for a much bigger role.';
}
export function leaguePreferenceBonus(player:Player,destination:LeagueKey) {
 const {prestigeDriven}=careerAmbition(player);
 return player.overall>=78?(leaguePrestige[destination]-70)*(prestigeDriven ? .42 : .18):0;
}
