import { openingReputation } from './clubReputation';
import { currencyFor } from './currency';
import { playerRetiresThisOffseason } from './careerPipeline';
import type { Player, PlayerContract, Team } from '../types/basketball';

export const MIN_ROSTER_SIZE = 8;

export function getPlayerContract(player: Player, team: Team): PlayerContract {
  if (player.contract) return player.contract;

  const yearsRemaining = getDefaultYearsRemaining(player);

  return {
    annualWage: calculateDefaultAnnualWage(player, team),
    yearsRemaining,
    status: getContractStatus(yearsRemaining, player),
  };
}

/** Same current-registration wage that the contracted transfer desk displays.
 * Legacy/stock clubs may use the default current deal; never turn an unsigned
 * free agent, a speculative renewal or a private loan into public wage evidence. */
export function publicRegisteredContract(player: Player, team: Team): PlayerContract | undefined {
  if (!team.roster.some(row => row.id === player.id) || player.loan || player.nextSeasonContract) return;
  const deal = getPlayerContract(player, team);
  return Number.isFinite(deal.annualWage) && deal.annualWage > 0 && deal.yearsRemaining >= 1 ? deal : undefined;
}

/** Existing and newly signed agreements are counted once, at their effective wage. */
export function nextSeasonDeal(player: Player, team: Team): PlayerContract | undefined {
  if (player.loan || playerRetiresThisOffseason(player)) return;
  if (player.nextSeasonContract) return player.nextSeasonContract;
  const current = getPlayerContract(player, team);
  const yearsRemaining = current.yearsRemaining - 1;
  if (yearsRemaining > 0) return {
    ...current, yearsRemaining,
    status: player.role === 'Prospect' ? 'Youth Deal' : yearsRemaining === 1 ? 'Expiring' : 'Secure',
  };
}

/** A player's rating can improve without renegotiating the wage they already signed for. */
export function lockRosterContracts(team: Team): Team {
  if (team.roster.every((player) => Boolean(player.contract))) return team;
  return { ...team, roster: team.roster.map((player) => player.contract
    ? player : { ...player, contract: getPlayerContract(player, team) }) };
}

export function getTeamAnnualWages(team: Team) {
  return team.roster.reduce((total, player) => total + getPlayerContract(player, team).annualWage, 0);
}

export function getExpiringPlayers(team: Team) {
  return team.roster.filter((player) => !player.loan && !player.nextSeasonContract && !playerRetiresThisOffseason(player) && getPlayerContract(player, team).yearsRemaining <= 1);
}

export function getContractRiskLabel(player: Player, team: Team) {
  const contract = getPlayerContract(player, team);

  if (player.loan) return 'On loan';
  if (player.nextSeasonContract) return 'Agreed';
  if (contract.yearsRemaining <= 1 && player.overall >= 76) return 'High risk';
  if (contract.yearsRemaining <= 1) return 'Expiring';
  if (contract.annualWage > player.overall * 1900) return 'Expensive';
  if (player.potential - player.overall >= 12 && contract.annualWage < player.potential * 900) return 'Bargain';
  return 'Stable';
}

export function createRenewedContract(player: Player, team: Team): PlayerContract {
  const currentContract = getPlayerContract(player, team);
  const renewalYears = player.age >= 32 ? 1 : player.role === 'Prospect' ? 3 : 2;
  const demandMultiplier = player.overall >= 80
    ? 1.18
    : player.overall >= 76
      ? 1.12
      : player.potential - player.overall >= 10
        ? 1.1
        : 1.06;
  const annualWage = Math.round(Math.max(currentContract.annualWage, calculateDefaultAnnualWage(player, team) * demandMultiplier) / 1000) * 1000;

  return {
    annualWage,
    yearsRemaining: renewalYears,
    status: player.role === 'Prospect' ? 'Youth Deal' : 'Secure',
  };
}

export function renewPlayerContract(team: Team, playerId: string): Team {
  const player = team.roster.find((row) => row.id === playerId);
  if (!player || player.loan || playerRetiresThisOffseason(player) || player.nextSeasonContract || getPlayerContract(player, team).yearsRemaining > 1) return team;
  const nextSeasonContract = createRenewedContract(player, team);
  return {
    ...team,
    roster: team.roster.map((row) => row.id === playerId
      ? { ...row, nextSeasonContract, morale: Math.min(99, row.morale + 2) }
      : row),
  };
}

export function releasePlayer(team: Team, playerId: string): Team {
  if (!canReleasePlayer(team, playerId).approved) return team;

  return {
    ...team,
    roster: team.roster.filter((player) => player.id !== playerId),
  };
}

export function releaseContractEligibility(player: Player) {
  if (player.loan) return { approved: false, reason: 'On loan from ' + player.loan.parentName };
  if (player.nextSeasonContract) return { approved: false, reason: 'Next-season deal agreed' };
  if (player.role === 'Starter' && player.overall >= 76) return { approved: false, reason: 'Board blocks releasing key starter' };
  return { approved: true, reason: 'Release approved' };
}

function releasePlaces(team: Team) {
  return Math.max(0, team.roster.filter(player => !player.loan && player.contract?.yearsRemaining !== 0).length - MIN_ROSTER_SIZE);
}

export function canReleasePlayer(team: Team, playerId: string) {
  const player = team.roster.find((candidate) => candidate.id === playerId);
  if (!player) return { approved: false, reason: 'Player not found' };
  const eligibility = releaseContractEligibility(player);
  if (!eligibility.approved) return eligibility;
  if (!releasePlaces(team)) return { approved: false, reason: 'Minimum roster size reached' };
  return eligibility;
}

export function getReleaseSaving(player: Player, team: Team) {
  return getPlayerContract(player, team).annualWage;
}

/** Highest simultaneous wage savings from roster releases, without replacement signings. */
export function getPayrollReleaseOptions(team: Team, wageCeiling: number) {
  const rosterPlaces = releasePlaces(team);
  const releases = team.roster.filter(player => canReleasePlayer(team, player.id).approved)
    .map(player => ({ id: player.id, name: player.name, saving: getReleaseSaving(player, team) }))
    .filter(player => player.saving > 0)
    .sort((a, b) => b.saving - a.saving || a.id.localeCompare(b.id));
  const maxSavings = releases.slice(0, rosterPlaces).reduce((total, player) => total + player.saving, 0);
  const needed = Math.max(0, getTeamAnnualWages(team) - wageCeiling);
  return { releases, rosterPlaces, maxSavings, needed, shortfall: Math.max(0, needed - maxSavings) };
}

export const formatMoney = currencyFor('GBP').compact;

function calculateDefaultAnnualWage(player: Player, team: Team) {
  const roleMultiplier = player.role === 'Starter'
    ? 1.8
    : player.role === 'Rotation'
      ? 1.08
      : player.role === 'Depth'
        ? 0.58
        : 0.34;
  const reputationMultiplier = 0.75 + openingReputation(team) / 130;
  const potentialPremium = Math.max(0, player.potential - player.overall) * 950;
  const agePremium = player.age >= 27 && player.age <= 31 ? 8500 : 0;
  const base = player.overall * 1250 * roleMultiplier * reputationMultiplier;

  return Math.round((base + potentialPremium + agePremium) / 1000) * 1000;
}

function getDefaultYearsRemaining(player: Player) {
  if (player.role === 'Prospect') return 3;
  if (player.age >= 32) return 1;
  if (player.role === 'Starter') return 2;
  if (player.role === 'Rotation') return 2;
  return 1;
}

function getContractStatus(yearsRemaining: number, player: Player): PlayerContract['status'] {
  if (player.role === 'Prospect') return 'Youth Deal';
  if (yearsRemaining <= 1 && player.overall >= 74) return 'Renewal Needed';
  if (yearsRemaining <= 1) return 'Expiring';
  return 'Secure';
}
