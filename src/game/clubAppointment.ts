import { transferMoves } from './transferBook';
import { expireStaffContracts, normaliseDepartment, type StaffDepartment } from './staffDepartment';
import { establishMarketBaseline, replacementWageLimit } from './freeAgentMarket';
import { startBoardEmployment, type BoardEmployment } from './boardEmployment';
import { getTeamAnnualWages } from './contracts';
import { getSigningWageLimit } from './freeAgents';
import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';

const resetMarketBaseline = (history: CareerHistory, team: Team) =>
  establishMarketBaseline({ ...history, replacementWageLimit: undefined }, team);

export function previewClubAppointment(history: CareerHistory, club: Team, season: number, games: number) {
  const baseline = resetMarketBaseline(history, club);
  const payroll = getTeamAnnualWages(club);
  const limit = getSigningWageLimit(club, replacementWageLimit(baseline, club));
  const backedCeiling = history.clubBudgetVersion === 1 ? limit : undefined;
  const boardTarget = startBoardEmployment(club, season, games, undefined, backedCeiling).wageBudget;
  return { payroll, limit, signingRoom: Math.max(0, limit - payroll), backedCeiling, boardTarget };
}

export function formerClubDepartment(history: CareerHistory, clubId: string, season?:number) {
  const department=normaliseDepartment(history.formerClubStaff?.[clubId]);
  return season===undefined?department:expireStaffContracts(department,season).department;
}

export function formerClubHireIds(history: CareerHistory, managedClubId: string, season?: number) {
  return new Set(Object.keys(history.formerClubStaff ?? {}).filter(id => id !== managedClubId)
    .flatMap(id => formerClubDepartment(history, id, season)?.hires ?? []));
}

export function transferClubOffice(history: CareerHistory, former: Team, next: Team, employment: BoardEmployment,
  formerDepartment?: StaffDepartment): CareerHistory {
  const { roster: formerRoster, ...formerIdentity } = former;
  // The new club's squad is the managed roster from now on. A second copy here would keep every player it releases off the market.
  const { [next.id]: _managed, ...others } = history.rivalRosters ?? {};
  const signed = new Set(next.roster.map(({ id }) => id));
  const departedStaff = normaliseDepartment(formerDepartment && { ...formerDepartment,offer:undefined });
  const formerClubStaff = { ...history.formerClubStaff };
  delete formerClubStaff[next.id];
  if (departedStaff) formerClubStaff[former.id] = departedStaff;
  else delete formerClubStaff[former.id];
  return resetMarketBaseline({
    ...history,
    boardEmployment: employment,
    ...(Object.keys(formerClubStaff).length || history.formerClubStaff ? { formerClubStaff } : {}),
    formerManagedClubs: { ...history.formerManagedClubs, [former.id]: formerIdentity },
    rivalRosters: { ...others, [former.id]: formerRoster },
    rivalSignings: history.rivalSignings?.filter(({ teamId, player }) => teamId !== next.id || !signed.has(player.id)),
    britishAcademy: undefined, firstWeek: undefined,
    medicalFund: undefined, developmentFund: undefined, offseasonCamp: undefined,
    gmCommunications: undefined, renewalTalk: undefined, mediaCase: undefined, fanConsultation: undefined,
    teamTraining: undefined, teamTrainingLog: undefined, workloadPlans: undefined,
    transferMarket: history.transferMarket ? { version: 1, clubId: next.id, season: history.transferMarket.season, serial: 0,
      moves: transferMoves(history), bids: [], calls: {}, races: [] } : undefined,
    contractOffer: undefined, recruitmentReports: undefined, recruitmentShortlist: undefined, clubTradeOffer: undefined,
  }, next);
}
