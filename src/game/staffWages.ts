import type { Team } from '../types/basketball';
import type { StaffMember, StaffRole } from './staffManagement';
import { roleFit } from './staffRatings';

/** Role-specific bands, not a universal rating for a person. */
export function staffRoleRank(member:StaffMember, role:StaffRole=member.role) {
  const score=roleFit(member,role).score;
  const rank=score>=85?'Elite':score>=75?'Advanced':score>=65?'Established':'Developing';
  return {score,rank};
}

const rolePremium:Record<StaffRole,number>={
  'Assistant Coach':700,'Head Scout':1000,'Development Coach':450,Physio:900,
  'General Manager':1800,'Data Analyst':600,'Offensive Coordinator':850,'Defensive Coordinator':850,
  'Strength & Conditioning Coach':650,'Shooting Coach':400,'International Scout':800,
  'Recruitment Scout':400,'Contracts Specialist':900,'Media Officer':300,'Communications Director':950,
};

/** Quote for a new one-season appointment. No nationality/name or current wage input.
 *  The league's currency convention is retained. Existing active contracts are never repriced.
 *  Stronger clubs generally have higher wage expectations; ambitious win-now staff
 *  also expect compensation for accepting a lower-prestige assignment.
 */
export function staffOpeningDemand(member:StaffMember,team:Pick<Team,'reputation'>,role:StaffRole=member.role) {
  const fit=staffRoleRank(member,role).score;
  const prestige=Math.max(0,Math.min(100,team.reputation));
  const ambition=member.personality==='Win Now'?Math.max(0,75-prestige)*90+350:
    member.personality==='Aggressive'?500:member.personality==='Conservative'?250:0;
  const standard=10000+Math.max(0,fit-50)*225+Math.max(0,fit-75)*125+
    (prestige-60)*80+rolePremium[role]+ambition;
  return Math.min(250000,Math.max(10000,Math.ceil(standard/250)*250));
}
