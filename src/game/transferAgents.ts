import type { Player, Position, Team } from '../types/basketball';
import type { FreeAgentEntry } from '../types/careerSave';
import { careerRng, playerRetiresThisOffseason } from './careerPipeline';
import { getPlayerContract } from './contracts';
import { playerPersonality, roleTarget } from './dressingRoom';
import { leagueMinutesPremium,leagueMoveObjection,leaguePreferenceBonus,type LeagueMove } from './leaguePrestige';
import type { LeagueKey } from '../data/competitions';

export type TransferKind = 'permanent' | 'loan';
type Terms = { fee: number; minutes: number };
type TransferResponse = Terms & { status: 'accepted' | 'declined' | 'counter'; reason: string };

// Keep the representative and their negotiating style with the player, including after a club change.
// Last two columns are the extra minutes sought for permanent moves and loans.
const agents = {
  minutes: [
    ['Nadia Solis', 'My client wants a bigger role. Put the minutes in writing.', 4, 4],
    ['Gideon Park', 'We want regular minutes. For a permanent move we’ll need a bigger role.', 5, 2],
  ],
  winning: [
    ['Emil Voss', 'We can give up a few minutes for a shot at a title.', 0, 0],
    ['Tessa Okafor', 'If we join an underdog, we want a big part in the turnaround.', 2, 2],
  ],
  security: [
    ['Ines Duarte', 'We’d prefer a permanent move. A loan needs a clear role.', 1, 4],
    ['Laurent Morel', 'My client needs a regular place in the rotation.', 2, 3],
  ],
  loyalty: [
    ['Asha Devlin', 'There are strong ties here. To leave for good, we want a bigger role.', 3, 0],
    ['Kenji Sato', 'Leaving this group is a big decision. Show us where we fit.', 2, 1],
  ],
} as const;

function representative(player: Pick<Player, 'id'>) {
  const priority = playerPersonality(player).priority;
  const pool = agents[priority];
  const [name, brief, permanent, loan] = pool[Math.floor(careerRng('agent:' + player.id)() * pool.length)];
  return { name, priority, brief, permanent, loan };
}

export function transferAgent(player: Pick<Player, 'id'>) {
  const { name, priority, brief } = representative(player);
  return { name, priority, brief };
}

/** Some agents wait for opening rosters to settle before committing. In a
 * large class, leave one client per ten expiries (at most three per position)
 * to negotiate in the ordinary free-agent market. Draw across wage bands so
 * clubs with a small payroll can still participate. No new players are made. */
export function testingFreeAgency(market: FreeAgentEntry[], season: number, seed: number) {
  const entrants = new Map<Position, { id: string; wage: number; patience: number }[]>();
  for (const { player, departure, rivalDepartureSeason } of market) {
    if (rivalDepartureSeason !== season || departure?.kind !== 'Expired') continue;
    const candidates = entrants.get(player.position) ?? [];
    const { priority } = transferAgent(player);
    const patience = careerRng('free-agency:' + seed + ':' + season + ':' + player.id)()
      + (priority === 'minutes' || priority === 'winning' ? .5 : 0);
    candidates.push({ id: player.id, wage: departure.annualWage, patience });
    entrants.set(player.position, candidates);
  }
  const waiting = new Set<string>();
  for (const candidates of entrants.values()) {
    const count = Math.min(3, Math.floor(candidates.length / 10));
    if (!count) continue;
    candidates.sort((a, b) => a.wage - b.wage || a.id.localeCompare(b.id));
    for (let band = 0; band < count; band++) {
      const group = candidates.slice(Math.floor(band * candidates.length / count), Math.floor((band + 1) * candidates.length / count));
      waiting.add(group.reduce((a, b) => a.patience >= b.patience ? a : b).id);
    }
  }
  return waiting;
}

const roundFee = (n: number) => Math.max(1000, Math.round(n / 1000) * 1000);

// The club sets the fee. A loan leaves the parent club with the player's remaining years.
export function transferAsk(player: Player, seller: Team, kind: TransferKind, requested = false) {
  const deal = getPlayerContract(player, seller);
  const development = player.age <= 24 ? (player.potential - player.overall >= 10 ? .21 : .09) : 0;
  const ageDiscount = Math.min(.21, Math.max(0, player.age - 30) * .04);
  const quality = player.overall >= 80 ? .20 : player.overall >= 72 ? .08 : 0;
  const multiplier = kind === 'loan' ? (player.role === 'Starter' ? .24 : .13) + quality / 2
    : .22 + deal.yearsRemaining * .15 + development + quality - ageDiscount;
  return roundFee(deal.annualWage * multiplier * (requested ? .8 : 1));
}

function fitsStyle(player: Player, buyer: Team) {
  switch (player.archetype) {
    case 'Sharpshooter': case 'Stretch Big': return /Threes|Three-Point|Spacing/.test(buyer.playStyle);
    case 'Slasher': case 'Sixth Man': return /Fast Break|Transition|Chaos/.test(buyer.playStyle);
    case 'Rim Protector': case 'Glass Cleaner': return /Defence|Rim Protection/.test(buyer.playStyle);
    case 'Lockdown Defender': return /Defence|Pressure/.test(buyer.playStyle);
    case 'Floor General': case 'Playmaking Big': return /Half Court|Passing|Post Play/.test(buyer.playStyle);
    default: return buyer.playStyle === 'Balanced Team Basketball';
  }
}

/** Salary and contract length travel with the player. A higher fee cannot buy their consent. */
export function transferDemand(player: Player, seller: Team, buyer: Team, kind: TransferKind, requested = false, move?: LeagueMove): Terms {
  const agent = representative(player);
  const loan = kind === 'loan';
  const ambition = agent.priority === 'winning' ? Math.round((seller.reputation - buyer.reputation) / 5) : 0;
  const target = roleTarget(player) + agent[kind] + ambition + (loan && player.age <= 24 ? 3 : 0) - (requested ? 2 : 0) + (move?leagueMinutesPremium(player,seller,buyer,move,loan,requested):0);
  const floor = Math.max(player.contract?.promisedMinutes ?? 0, loan ? 12 : 8);
  return { fee: transferAsk(player, seller, kind, requested), minutes: Math.min(28, Math.max(floor, target)) };
}

function objection(player: Player, seller: Team, buyer: Team, kind: TransferKind, requested: boolean) {
  const deal = getPlayerContract(player, seller);
  if (seller.id === buyer.id || !seller.roster.some(p => p.id === player.id) || buyer.roster.some(p => p.id === player.id)
    || player.loan || player.nextSeasonContract || !Number.isSafeInteger(deal.annualWage) || deal.annualWage < 1
    || !Number.isSafeInteger(deal.yearsRemaining) || deal.yearsRemaining < 1
    || (deal.promisedMinutes !== undefined && (!Number.isInteger(deal.promisedMinutes) || deal.promisedMinutes < 0 || deal.promisedMinutes > 28))) {
    return 'The player’s registration or contract prevents this move.';
  }
  if (kind === 'loan' && (deal.yearsRemaining < 2 || playerRetiresThisOffseason(player))) {
    return 'We need a contract that runs beyond the end of the loan.';
  }
  if (kind === 'permanent' && !requested && seller.reputation - buyer.reputation >= 18
    && transferAgent(player).priority === 'winning') {
    return 'My client still wants a shot at a title here. We’re passing on a permanent move.';
  }
}

export function transferResponse(player: Player, seller: Team, buyer: Team, kind: TransferKind,
  fee: number, minutes: number, requested = false, move?: LeagueMove): TransferResponse {
  const decline = (reason: string): TransferResponse => ({ status: 'declined', fee, minutes, reason });
  if (!Number.isSafeInteger(fee) || fee < 1000 || fee > 1000000 || fee % 1000 !== 0 || !Number.isInteger(minutes)
    || minutes < 8 || minutes > 28 || (kind !== 'loan' && kind !== 'permanent')) {
    return decline('Check the fee and playing time before making another offer.');
  }
  const reason = objection(player, seller, buyer, kind, requested);
  if (reason) return decline(reason);
  const want = transferDemand(player, seller, buyer, kind, requested, move);
  const careerConcern=move&&leagueMoveObjection(player,seller,buyer,move,kind==='loan',requested,Math.max(minutes,want.minutes));
  if(careerConcern)return decline(careerConcern);
  if (fee < want.fee * .55) return decline('The club has turned down the fee. We’re too far apart to discuss minutes.');
  if (fee < want.fee || minutes < want.minutes) {
    return { status: 'counter', fee: Math.max(fee, want.fee), minutes: Math.max(minutes, want.minutes),
      reason: minutes >= want.minutes ? 'The role works. The club wants a higher fee.'
        : fee >= want.fee ? 'The club is happy with the fee. My client needs more time on court.'
          : 'The club wants a higher fee and my client wants more minutes.' };
  }
  return { status: 'accepted', fee, minutes, reason: kind === 'loan'
    ? 'The club agrees. My client will join for the rest of the season.'
    : 'The fee is agreed and my client is happy with the role.' };
}

function priorities(player: Player, buyer: Team, kind: TransferKind, minutes: number, league?:LeagueKey) {
  const { priority } = transferAgent(player);
  const role = minutes * (priority === 'minutes' ? 1.5 : priority === 'winning' ? .6 : 1);
  const ambition = (buyer.reputation - 70) * (priority === 'winning' ? .55 : .12);
  const stability = kind === 'loan' ? (priority === 'security' ? -5 : priority === 'loyalty' ? 4 : 0) : 0;
  const style = fitsStyle(player, buyer) ? 2 : 0;
  const prestige=league?leaguePreferenceBonus(player,league):0;
  return { score: role + ambition + stability + style + prestige, role, ambition, stability, style, prestige };
}

/** Personal preference among eligible bids. Fees go to the selling club, never the player. */
export function transferPreference(player: Player, buyer: Team, kind: TransferKind, minutes: number,league?:LeagueKey) {
  return priorities(player, buyer, kind, minutes,league).score;
}

// Explain the largest advantage over the next-best offer, using the very same
// factors as the player's decision. Never expose private ratings or scores.
type Destination = { club: Team; kind: TransferKind; minutes: number; league?:LeagueKey };
export function preferenceReason(player: Player, best: Destination, next: Destination) {
  const a = priorities(player, best.club, best.kind, best.minutes,best.league);
  const b = priorities(player, next.club, next.kind, next.minutes,next.league);
  if (Math.abs(a.score - b.score) < 1e-8) return 'Joint favourite';
  const reasons: [number, string][] = [
    [a.role - b.role, 'More minutes'],
    [a.ambition - b.ambition, 'Club reputation'],
    [a.prestige - b.prestige,'League reputation'],
    [a.style - b.style, 'Playing style'],
    [a.stability - b.stability, best.kind === 'loan' ? 'Return to parent club' : 'Permanent role'],
  ];
  return reasons.sort(([x], [y]) => y - x)[0][1];
}

/** Rank rival approaches. The caller checks the actual wage bill, squad places and fee budget. */
export function transferInterest(player: Player, seller: Team, buyer: Team, kind: TransferKind, requested = false, move?:LeagueMove) {
  if (objection(player, seller, buyer, kind, requested)) return;
  const peers = buyer.roster.filter(p => p.position === player.position);
  const upgrade = peers.length ? player.overall - Math.min(...peers.map(p => p.overall)) : 12;
  const fit = fitsStyle(player, buyer);
  const upside = kind === 'permanent' && player.age <= 24 ? Math.max(0, player.potential - player.overall) * .35 : 0;
  const cost = getPlayerContract(player, seller).annualWage / 60000;
  const interest = careerRng('bid:' + player.id + ':' + buyer.id)();
  const score = 15 - peers.length * 5 + Math.max(-9, Math.min(12, upgrade))
    + upside + (fit ? 4 : 0) - cost + interest * 3;
  if (score <= 0 || (peers.length >= 3 && upgrade <= 0)) return;
  const demand = transferDemand(player, seller, buyer, kind, requested, move);
  const fee = roundFee(demand.fee * (1 + Math.min(.18, score / 90)));
  const minutes = Math.min(28, demand.minutes + Math.round(interest * 4) + (peers.length < 2 ? 3 : 0));
  if(move&&leagueMoveObjection(player,seller,buyer,move,kind==='loan',requested,minutes))return;
  return { score, fee, minutes };
}

// Write only for actual bidders. Several clubs can play the same style, so
// give the GM a distinct, fact-based reason to consider each offer.
export function transferPitch(player: Player, buyer: Team, kind: TransferKind, minutes: number, used: Set<string>) {
  const position = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'centre' }[player.position];
  const peers = buyer.roster.filter(p => p.position === player.position).length;
  const pitches = [
    peers === 0 && 'There’s a vacancy at ' + position + '. We need someone who can step in right away.',
    peers === 1 && 'We have just one ' + position + ' on the roster. There’s room for another.',
    kind === 'loan' && player.age <= 24 && 'We can give your prospect a regular role through the end of the season.',
    fitsStyle(player, buyer) && 'We play ' + buyer.playStyle.toLowerCase() + '. Those skills would fit our system.',
    minutes >= 24 && 'We see a potential starter at ' + position + '. We’re offering ' + minutes + ' minutes a night.',
    kind === 'permanent' && player.age <= 24 && 'We want to develop a young ' + position + ' for the long term.',
    'We’ll commit to ' + minutes + ' minutes a game to strengthen our rotation at ' + position + '.',
    'Our staff want more competition at ' + position + ' here in ' + buyer.city + '.',
  ];
  const pitch = pitches.find((p): p is string => !!p && !used.has(p))
    ?? 'We’d like ' + player.name + ' to join ' + buyer.name + '.';
  used.add(pitch);
  return pitch;
}
