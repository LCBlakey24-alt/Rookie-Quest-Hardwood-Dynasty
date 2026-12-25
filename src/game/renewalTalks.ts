import { managerRenewalFactor } from './managerProfile';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { quarterLength, regulationPeriods } from './competitionRules';
import { createRenewedContract, getExpiringPlayers, renewPlayerContract } from './contracts';
import { projectOffseasonRoster } from './contractOffseason';
import { playerPersonality, playerTrust, transferRequested } from './dressingRoom';
import { MAX_RECOMMENDED_ROSTER_SIZE, validContractTerms, type ContractTerms } from './freeAgents';
import { seasonPayroll } from './seasonPayroll';

export type RenewalTalk = {
  teamId: string;
  season: number;
  playerId: string;
  round: number;
  terms: ContractTerms;
  reply: 'declined' | 'counter' | 'accepted';
  counter?: ContractTerms;
};
export type RenewalAction = { playerId: string } & (
  | { kind: 'quick' }
  | { kind: 'offer'; terms: ContractTerms; round: number }
  | { kind: 'confirm' | 'withdraw'; round: number }
);

export function currentRenewal(team: Team, history: CareerHistory, season: number) {
  const talk = history.renewalTalk;
  if (talk?.season !== season || talk.teamId !== team.id || !Number.isSafeInteger(talk.round) || talk.round < 1
    || !talk.terms || !validContractTerms(talk.terms) || !['accepted', 'declined', 'counter'].includes(talk.reply)
    || !getExpiringPlayers(team).some(p => p.id === talk.playerId)) return;
  if (talk.reply === 'counter' && (!talk.counter || !validContractTerms(talk.counter)
    || talk.counter.annualWage <= talk.terms.annualWage || talk.counter.yearsRemaining !== talk.terms.yearsRemaining
    || talk.counter.promisedMinutes !== talk.terms.promisedMinutes)) return;
  return talk;
}

export function openingTerms(player: Player, team: Team): ContractTerms {
  const standard = createRenewedContract(player, team);
  return {
    annualWage: standard.annualWage,
    yearsRemaining: standard.yearsRemaining as ContractTerms['yearsRemaining'],
    promisedMinutes: player.role === 'Starter' ? 28 : player.role === 'Rotation' ? 18 : 8,
  };
}

// This figure stays private. Only a player's explicit reply can reveal their price.
function askingWage(player: Player, team: Team, history: CareerHistory, terms: ContractTerms) {
  const standard = openingTerms(player, team);
  const priority = playerPersonality(player).priority;
  const trust = playerTrust(history, player.id);
  const minutes = (terms.promisedMinutes - standard.promisedMinutes) / 10;
  const years = terms.yearsRemaining - standard.yearsRemaining;
  const trustValue = trust * (priority === 'loyalty' ? .006 : .003);
  const courtValue = minutes * (priority === 'minutes' ? .06 : .02);
  // Security-minded players value guarantees. A contender can retain a
  // win-now player more cheaply, especially on a short commitment.
  const termValue = priority === 'winning'
    ? (team.reputation - 70) * .002 - years * .025
    : years * (priority === 'security' ? .05 : .015);
  const factor = Math.max(.8, (1 - trustValue - courtValue - termValue) * managerRenewalFactor(history.managerProfile));
  return Math.ceil(standard.annualWage * factor / 1000) * 1000;
}

export function renewalPreview(team: Team, history: CareerHistory, season: number, player: Player, terms?: ContractTerms) {
  if (terms && !validContractTerms(terms)) return;
  if (transferRequested(history, team, season, player.id)) return;
  // Keep the same eligibility, morale change and effective date as quick renewal.
  const renewed = renewPlayerContract(team, player.id);
  if (renewed === team) return;
  const signed = terms ? { ...renewed, roster: renewed.roster.map(p => p.id !== player.id ? p : {
    ...p, nextSeasonContract: { ...p.nextSeasonContract!, annualWage: terms.annualWage,
      yearsRemaining: terms.yearsRemaining, promisedMinutes: terms.promisedMinutes },
  }) } : renewed;
  const projection = projectOffseasonRoster(signed);
  const rules = history.competitionRulesId;
  const totalMinutes = 5 * regulationPeriods(rules) * quarterLength(rules);
  const promised = projection.team.roster.reduce((n, p) => n + (p.contract?.promisedMinutes ?? 0), 0);
  // An extension can displace an unsigned rookie. Recompute draft places
  // and their wages with this exact extension before checking the allowance.
  const payroll = seasonPayroll(signed, history, season);
  const reason = projection.team.roster.length > MAX_RECOMMENDED_ROSTER_SIZE ? 'Next season’s roster is full.'
    : payroll.room < 0 ? 'This deal would exceed the signing budget.'
    : terms && promised > totalMinutes ? `These promises exceed the ${totalMinutes} minutes available in a regulation game.`
    : !terms && playerTrust(history, player.id) <= -10 ? 'The player wants to discuss the terms in person.'
    : undefined;
  return { signed, payroll, reason };
}

export function renewalDecision(team: Team, history: CareerHistory, season: number, player: Player, talk: RenewalTalk) {
  if (talk.reply === 'declined') return;
  const terms = talk.reply === 'counter' ? talk.counter! : talk.terms;
  const preview = renewalPreview(team, history, season, player, terms);
  if (!preview) return;
  const reason = preview.reason ?? (terms.annualWage < askingWage(player, team, history, terms)
    ? 'The player’s expectations have changed. Withdraw this offer and start again.' : undefined);
  return { ...preview, reason };
}

/** A proposal can only change the saved conversation. Recheck both parties
 * against the current squad and the exact saved offer before adding a deal. */
export function applyRenewal(team: Team, history: CareerHistory, season: number, action: RenewalAction) {
  const player = getExpiringPlayers(team).find(p => p.id === action.playerId);
  if (!player) return null;
  const open = currentRenewal(team, history, season);
  if (action.kind === 'quick') {
    if (open) return null;
    const preview = renewalPreview(team, history, season, player);
    return preview && !preview.reason ? { team: preview.signed, history } : null;
  }
  if ((open && open.playerId !== player.id) || action.round !== (open?.round ?? 0)) return null;
  const clear = () => ({ ...history, renewalTalk: undefined });
  if (action.kind === 'withdraw') return open ? { team, history: clear() } : null;
  if (action.kind === 'offer') {
    const terms = action.terms;
    if (!terms || open?.reply === 'accepted') return null;
    const preview = renewalPreview(team, history, season, player, terms);
    if (!preview || preview.reason) return null;
    const ask = askingWage(player, team, history, terms);
    const reply = terms.annualWage >= ask ? 'accepted'
      : terms.annualWage >= ask * .75 && ask <= 1000000 ? 'counter' : 'declined';
    const renewalTalk: RenewalTalk = {
      teamId: team.id, season, playerId: player.id, round: action.round + 1,
      terms: { ...terms }, reply,
      ...(reply === 'counter' ? { counter: { ...terms, annualWage: ask } } : {}),
    };
    return { team, history: { ...history, renewalTalk } };
  }
  if (action.kind !== 'confirm' || !open || open.reply === 'declined') return null;
  const decision = renewalDecision(team, history, season, player, open);
  return decision && !decision.reason ? { team: decision.signed, history: clear() } : null;
}
