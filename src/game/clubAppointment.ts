import { establishMarketBaseline } from './freeAgentMarket';
import type { BoardEmployment } from './boardEmployment';
import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';

export function transferClubOffice(history: CareerHistory, former: Team, next: Team, employment: BoardEmployment): CareerHistory {
  const { roster: formerRoster, ...formerIdentity } = former;
  const signed = new Set(next.roster.map(({ id }) => id));
  return establishMarketBaseline({
    ...history,
    boardEmployment: employment,
    formerManagedClubs: { ...history.formerManagedClubs, [former.id]: formerIdentity },
    rivalRosters: { ...history.rivalRosters, [former.id]: formerRoster, [next.id]: next.roster },
    rivalSignings: history.rivalSignings?.filter(({ teamId, player }) => teamId !== next.id || !signed.has(player.id)),
    replacementWageLimit: undefined,
    britishAcademy: undefined, firstWeek: undefined,
    medicalFund: undefined, developmentFund: undefined, offseasonCamp: undefined,
    gmCommunications: undefined, mediaCase: undefined, fanConsultation: undefined,
    teamTraining: undefined, teamTrainingLog: undefined, workloadPlans: undefined,
    contractOffer: undefined, recruitmentReports: undefined, recruitmentShortlist: undefined, clubTradeOffer: undefined,
  }, next);
}
