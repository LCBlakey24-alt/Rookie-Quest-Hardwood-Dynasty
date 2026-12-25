import {nablClubs} from '../data/nabl';
import type {DevelopmentClub} from '../data/developmentLeague';
/** Separate explicit fictional registration facts. Never infer from
 * nationality, age alone, a name, or actual copyrighted roster data. */
export type DevelopmentRegistration={
 playerId:string;clubId:string;age:number;kind:'league-contract'|'affiliate-player'|'assignment'|'two-way'|'draft-rights';
 draftEligible:boolean;parentId?:string;serviceYears?:number;standardContract?:boolean;assignmentConsent?:boolean;
 twoWayActiveGames?:number;twoWaySpecialFourthYearVerified?:boolean;
};
const validParent=(id?:string)=>!!id&&nablClubs.some(c=>c.id===id);
const integer=(n:unknown)=>typeof n==='number'&&Number.isInteger(n)&&n>=0;
export function developmentRegistrationCheck(entry:DevelopmentRegistration,club:DevelopmentClub,others:readonly DevelopmentRegistration[]){
 if(!entry.playerId||entry.clubId!==club.id||!integer(entry.age)||entry.age<18||others.some(x=>x.playerId===entry.playerId))return 'Invalid or duplicate registration; minimum age 18';
 if(!['league-contract','affiliate-player','assignment','two-way','draft-rights'].includes(entry.kind))return 'Unknown registration';
 if(entry.kind==='league-contract')return entry.parentId?'League contract is not exclusive parent rights':null;
 if(!validParent(entry.parentId)||club.parentClubId!==entry.parentId)return 'Only the matching fictional parent affiliate is eligible';
 if(entry.kind==='affiliate-player'&&others.filter(x=>x.kind==='affiliate-player'&&x.parentId===entry.parentId).length>=4)return 'Affiliate designation limit';
 if(entry.kind==='assignment'&&(!entry.standardContract||!integer(entry.serviceYears)||entry.serviceYears!>=3&&!entry.assignmentConsent))return 'Verified standard contract and service/consent required';
 if(entry.kind==='two-way'){
  if(!integer(entry.serviceYears)||entry.serviceYears!>4||entry.serviceYears===4&&!entry.twoWaySpecialFourthYearVerified||!integer(entry.twoWayActiveGames)||entry.twoWayActiveGames!>50||entry.standardContract)return 'Two-way service/active-game eligibility not established';
  if(others.filter(x=>x.kind==='two-way'&&x.parentId===entry.parentId).length>=3)return 'Three two-way slot limit';
 }
 if(entry.kind==='draft-rights'&&entry.standardContract)return 'Draft rights are not a standard contract';
 return null;
}
export function developmentMayCallUp(entry:DevelopmentRegistration,parentId:string){
 if(!validParent(parentId)||entry.age<18||entry.draftEligible)return false;
 // A league-contract/affiliate designation is not an exclusive NBA right.
 return ['league-contract','affiliate-player'].includes(entry.kind);
}
export function developmentMayRecall(entry:DevelopmentRegistration,parentId:string){
 return validParent(parentId)&&entry.kind==='assignment'&&entry.standardContract===true&&entry.parentId===parentId;
}
export function developmentMayActivateTwoWay(entry:DevelopmentRegistration,parentId:string,postseason=false){
 return validParent(parentId)&&entry.parentId===parentId&&entry.kind==='two-way'&&!postseason&&
  integer(entry.twoWayActiveGames)&&entry.twoWayActiveGames!<50&&integer(entry.serviceYears)&&
  (entry.serviceYears!<4||entry.serviceYears===4&&entry.twoWaySpecialFourthYearVerified===true);
}
// Assignment retains the original parent's standard roster/payroll slot.
// No actual transfer/sign/waiver/draft or budget transaction is exposed.
export const assignmentFreesParentSlot=false;
