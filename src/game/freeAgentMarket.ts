import { pruneRoom } from './dressingRoom';
import { activeClubBudget } from './clubBudgets';
import { agingEnabledAt } from './careerAging';
import { ageCareerPlayer, generateProspectClass, playerRetiresThisOffseason } from './careerPipeline';
import { freeAgents } from '../data/freeAgents';
import { makeCareerAppearance, type CareerPortraits } from './careerPortraits';
import { isNABLRules } from './competitionRules';
import { teams } from '../data/teams';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import { getPlayerContract, getTeamAnnualWages, releasePlayer } from './contracts';
import { signOffseasonFreeAgent } from './contractOffseason';
import { leagueForRules } from '../data/competitions';
import { freeAgentCareerTerms } from './freeAgentAmbition';
import { signFreeAgent, createFreeAgentContract, type ContractTerms } from './freeAgents';

export function openingFreeAgentMarket(portraits: CareerPortraits): FreeAgentEntry[] {
  return freeAgents.map(player => ({ player: { ...player, appearance: makeCareerAppearance(player.id, portraits) } }));
}

export function availableMarket(history: CareerHistory, team: Team, activeClubs: Team[] = []): FreeAgentEntry[] {
  const saved: FreeAgentEntry[] = Array.isArray(history.freeAgentMarket) ? history.freeAgentMarket : freeAgents.map((player) => ({ player }));
  const nabl = isNABLRules(history.competitionRulesId);
  const reservedRookieIds = nabl && Array.isArray(history.nablRookieRights) ? history.nablRookieRights.flatMap(row => row?.player?.id ?? []) : [];
  const seen = new Set([
    ...reservedRookieIds,
    ...(Array.isArray(history.retiredPlayers) ? history.retiredPlayers.flatMap((row) => row?.playerId ?? []) : []),
    ...team.roster.map((player) => player.id),
    ...(Array.isArray(team.loanedOut) ? team.loanedOut.flatMap(p => p?.id ?? []) : []),
    ...activeClubs.filter((club) => club.id !== team.id).flatMap((club) => club.roster.map((player) => player.id)),
    ...Object.values(history.rivalRosters ?? {}).flatMap((roster) => Array.isArray(roster) ? roster.flatMap((player) => player?.id ?? []) : []),
    ...(Array.isArray(history.rivalSignings) ? history.rivalSignings.flatMap((deal) => deal?.player?.id ?? []) : []),
  ]);
  return saved.filter((entry) => {
    const player = entry?.player;
    if (player?.loan || typeof player?.id !== 'string' || !player.id || typeof player.name !== 'string' ||
      !Number.isFinite(player.overall) || !Number.isFinite(player.potential) || !Number.isFinite(player.age) ||
      !Number.isFinite(player.form) || !Number.isFinite(player.morale) || seen.has(player.id)) return false;
    // New unsigned prospects cannot bypass the NABL draft. Existing pros who
    // were released/expired and established opening veterans need no migration.
    if (nabl && player.age < 19) return false;
    if (nabl && !entry.departure && (/^(intake-|col-|nabl-overseas-)/.test(player.id) || entry.intakeSeason)
      && !Number.isInteger(entry.draftClearanceSeason)) return false;
    seen.add(player.id);
    return true;
  });
}

export function baseReplacementWageLimit(history: CareerHistory, team: Team) {
  const limit = history.replacementWageLimit;
  if (typeof limit === 'number' && Number.isFinite(limit) && limit >= 0) return limit;
  // Old saves predate recorded opening payroll. Use the stock club as a fixed legacy baseline, not today's roster.
  const stock = teams.find((club) => club.id === team.id);
  return stock ? getTeamAnnualWages(stock) : 0;
}

export function replacementWageLimit(history: CareerHistory, team: Team) {
  return Math.max(baseReplacementWageLimit(history, team), activeClubBudget(team, history)?.modelLimit ?? 0);
}

export function establishMarketBaseline(history: CareerHistory, team: Team): CareerHistory {
  // A legacy save may already have negotiated salaries; record its commitments just once.
  const limit = history.replacementWageLimit;
  if (typeof limit === 'number' && Number.isFinite(limit) && limit >= 0) return history;
  return { ...history, replacementWageLimit: Math.max(getTeamAnnualWages(team), history.clubBudgetVersion === 1 ? 0 : baseReplacementWageLimit(history, team)) };
}

function recordDepartures(market: FreeAgentEntry[], players: Player[], team: Team, kind: 'Released' | 'Expired') {
  const pool = new Map(market.map((entry) => [entry.player.id, entry]));
  for (const player of players) {
    const unsigned = { ...player, contract: undefined, nextSeasonContract: undefined, plannedMinutes: undefined };
    pool.set(player.id, {
      player: unsigned,
      departure: { club: team.name, clubId: team.id, kind, annualWage: getPlayerContract(player, team).annualWage },
    });
  }
  return Array.from(pool.values());
}

export function releaseToMarket(team: Team, history: CareerHistory, playerId: string) {
  const player = team.roster.find((row) => row.id === playerId);
  if (!player) return null;
  const next = releasePlayer(team, playerId);
  if (next === team) return null;
  return {
    team: next,
    history: { ...pruneRoom(history, next),
      freeAgentMarket: recordDepartures(availableMarket(history, team), [player], team, 'Released'),
      replacementWageLimit: baseReplacementWageLimit(history, team),
    },
  };
}

export function signFromMarket(team: Team, history: CareerHistory, playerId: string, offseason: boolean, plannedMinutes?: number, negotiatedTerms?: ContractTerms) {
  const pool = availableMarket(history, team);
  const entry = pool.find(({ player }) => player.id === playerId);
  if (!entry) return null;
  const limit = replacementWageLimit(history, team);
  const oldConfirmed=negotiatedTerms&&history.contractOffer?.playerId===playerId&&history.contractOffer.reply.kind==='accept'&&!history.contractOffer.leagueAware;
  const wage=negotiatedTerms?.annualWage??createFreeAgentContract(entry.player,team,entry.departure?.annualWage).annualWage;
  const ambition=freeAgentCareerTerms(entry,team,negotiatedTerms?.promisedMinutes??plannedMinutes??18,wage,leagueForRules(history.competitionRulesId));
  if(!oldConfirmed&&(ambition.refusal||ambition.warning))return null;
  const rules = { replacementWageLimit: limit, lastWage: entry.departure?.annualWage, negotiatedTerms };
  const candidate = plannedMinutes === undefined ? entry.player : { ...entry.player, plannedMinutes };
  const next = offseason ? signOffseasonFreeAgent(team, candidate, rules) : signFreeAgent(team, candidate, false, rules);
  if (next === team) return null;
  return { team: next, history: { ...history, freeAgentMarket: pool.filter(({ player }) => player.id !== playerId), replacementWageLimit: baseReplacementWageLimit(history, team) } };
}

/** The same class is visible before signing or rolling over; accepted offers don't regenerate it. */
export function prepareProspectMarket(history: CareerHistory, team: Team, nextSeason: number, seed: number): CareerHistory {
  if ((history.prospectIntakeSeason ?? 0) >= nextSeason) return history;
  const talentSeed = history.talentSeed ?? seed;
  const market = availableMarket(history, team).filter(({ player }) => !playerRetiresThisOffseason(player));
  return { ...history, talentSeed, prospectIntakeSeason: nextSeason, freeAgentMarket: [
    ...market, ...(isNABLRules(history.competitionRulesId) ? [] : generateProspectClass(nextSeason, talentSeed, history.portraitCohort).map((player) => ({ player, intakeSeason: nextSeason }))),
  ] };
}

export function rollMarketForward(history: CareerHistory, team: Team, next: Team, departing: Player[], nextSeason?: number, retiring: Player[] = []) {
  const retiredIds = new Set(retiring.map(({ id }) => id));
  const pool = availableMarket(history, team).filter(({ player, intakeSeason }) => !retiredIds.has(player.id)
    && (!nextSeason || (!playerRetiresThisOffseason(player) && (!intakeSeason || nextSeason - intakeSeason <= 3))));
  const withDepartures = recordDepartures(pool, departing, team, 'Expired');
  return {
    ...history,
    freeAgentMarket: nextSeason ? withDepartures.map((entry) => ({ ...entry, player: ageCareerPlayer(entry.player,agingEnabledAt(history.agingCurveStartSeason,nextSeason)) })) : withDepartures,
    // Existing commitments can be replaced, but approved emergency or renewal spend cannot grow the allowance.
    replacementWageLimit: Math.min(baseReplacementWageLimit(history, team), Math.max(getTeamAnnualWages(team), getTeamAnnualWages(next))),
  };
}
