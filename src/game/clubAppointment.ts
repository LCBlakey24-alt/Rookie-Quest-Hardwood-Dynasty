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

export function transferClubOffice(history: CareerHistory, former: Team, next: Team, employment: BoardEmployment): CareerHistory {
  const { roster: formerRoster, ...formerIdentity } = former;
  const signed = new Set(next.roster.map(({ id }) => id));
  return resetMarketBaseline({
    ...history,
    boardEmployment: employment,
    formerManagedClubs: { ...history.formerManagedClubs, [former.id]: formerIdentity },
    rivalRosters: { ...history.rivalRosters, [former.id]: formerRoster, [next.id]: next.roster },
    rivalSignings: history.rivalSignings?.filter(({ teamId, player }) => teamId !== next.id || !signed.has(player.id)),
    britishAcademy: undefined, firstWeek: undefined,
    medicalFund: undefined, developmentFund: undefined, offseasonCamp: undefined,
    gmCommunications: undefined, mediaCase: undefined, fanConsultation: undefined,
    teamTraining: undefined, teamTrainingLog: undefined, workloadPlans: undefined,
    contractOffer: undefined, recruitmentReports: undefined, recruitmentShortlist: undefined, clubTradeOffer: undefined,
  }, next);
}
