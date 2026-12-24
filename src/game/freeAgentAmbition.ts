import { allStockClubs,leagueForClub,type LeagueKey } from '../data/competitions';
import type { FreeAgentEntry } from '../types/careerSave';
import type { Team } from '../types/basketball';
import { careerAmbition,leaguePrestige } from './leaguePrestige';

const knownClubs=new Map(allStockClubs.map(c=>[c.id,c]));
/** Only use an actual recorded former registration. Do not infer nationality
 * from a name or pretend that an old Iberian club is still in its former tier. */
export function freeAgentCareerTerms(entry:FreeAgentEntry,buyer:Team,minutes:number,wage:number,destination?:LeagueKey):{premium:number;refusal?:string;warning?:string} {
 const source=entry.departure?.clubId&&knownClubs.get(entry.departure.clubId);
 if(!source||!entry.departure)return {premium:0};
 const from=leagueForClub(source.id);
 if(from==='IBL'||from==='IB2')return {premium:0};
 const to=destination??leagueForClub(buyer.id);
 const {player}=entry;
 const drop=Math.max(0,leaguePrestige[from]-leaguePrestige[to]-Math.max(0,buyer.reputation-source.reputation)*.35);
 if(drop<15||player.overall<79||player.age>=33)return {premium:0};
 const {ego,prestigeDriven}=careerAmbition(player);
 // Unattached players have more flexibility than contracted stars. Established
 // high-ego players may still prefer to wait for a stronger league.
 if(player.age<31&&player.overall>=83&&ego>=82&&drop>=24)return {premium:0,refusal:'I believe I belong at a stronger level and will wait for the right club.'};
 const extra=drop>=25?(prestigeDriven ? .30 : .16):(prestigeDriven ? .16 : .08);
 const premium=Math.ceil(Math.max(0,entry.departure.annualWage*extra*(minutes>=28 ? .7 : 1))/1000)*1000;
 if(minutes<18&&drop>=20&&prestigeDriven)return {premium,refusal:'I would need a meaningful rotation role to consider dropping leagues.'};
 const required=entry.departure.annualWage+premium;
 return {premium,warning:wage<required?'A move down would need a substantially better package.':undefined};
}
