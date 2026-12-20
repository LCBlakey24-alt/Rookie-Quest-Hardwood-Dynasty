import type { Player, Position, Standing, Team } from '../types/basketball';
import type { FreeAgentEntry } from '../types/careerSave';
import { appearedInBoxScore } from './boxScoreAppearance';
import { careerRng } from './careerPipeline';
import { createFreeAgentContract, getFreeAgentInterest } from './freeAgents';
import { developmentAfterGame } from './playerDevelopment';
import { createDefaultRotation } from './rotation';
import type { SimulatedGameResult } from './simulateGame';

export type RivalSeason = {
  standings: Standing[];
  games: SimulatedGameResult[];
  draft?: (club: Team) => Player[];
};

type RecordLine = { minutes: number[]; production: number };
export type Strategy = 'rebuild' | 'balance' | 'contend';

export function recruitmentStrategy(row?: Standing): Strategy {
  if (!row || row.played < 5) return 'balance';
  const rate = row.wins / row.played;
  return rate >= .6 ? 'contend' : rate <= .4 ? 'rebuild' : 'balance';
}

/** Only final boxes count. A traded player may already have developed in the managed team. */
export function rivalAppearances(games: SimulatedGameResult[]) {
  const lines = new Map<string, RecordLine>();
  const fixtures = new Set<string>();
  for (const game of games) {
    if (game.fixtureId && fixtures.has(game.fixtureId)) continue;
    if (game.fixtureId) fixtures.add(game.fixtureId);
    for (const [teamId, box] of [[game.homeTeamId, game.homeBoxScore], [game.awayTeamId, game.awayBoxScore]] as const) {
      const seen = new Set<string>();
      for (const row of box ?? []) {
        if (row.teamId !== teamId || !appearedInBoxScore(row) || seen.has(row.playerId)
          || ![row.minutes, row.points, row.assists, row.rebounds].every(n => Number.isFinite(n) && n >= 0)) continue;
        seen.add(row.playerId);
        const key = teamId + ':' + row.playerId;
        const line = lines.get(key) ?? { minutes: [], production: 0 };
        line.minutes.push(row.minutes);
        line.production += row.points + row.assists * 1.5 + row.rebounds;
        lines.set(key, line);
      }
    }
  }
  return {
    develop(club: Team, player: Player) {
      const line = lines.get(club.id + ':' + player.id);
      let next = player;
      for (const minutes of line?.minutes ?? []) {
        const { overallAfter, nextProgress } = developmentAfterGame(next, minutes);
        next = { ...next, overall: overallAfter, developmentProgress: nextProgress };
      }
      return next;
    },
    // Shrink a handful of appearances toward neutral. Missing boxes are not poor performances.
    production(teamId: string | undefined, playerId: string) {
      const line = lines.get(teamId + ':' + playerId);
      if (!line) return 0;
      const games = line.minutes.length;
      const workload = line.minutes.reduce((sum, minutes) => sum + minutes, 0);
      return Math.max(-6, Math.min(12, (line.production + workload * .25 - games * 17) / (games + 8)));
    },
  };
}

export const positions: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
export const coverFloor = 27000;

export type RivalPlan = {
  club: Team;
  strategy: Strategy;
  core: Player[];
  committed: Player[]; // includes existing deals and budgeted draft picks
  eligibleMarket?: ReadonlySet<string>;
  target: number;
  room: number;
  // Extra seats for depth can stay open. The core and all five positions cannot.
  required: number;
};

export function depth(plan: RivalPlan, position: Position) {
  return plan.committed.filter(p => p.position === position).length + plan.core.filter(p => p.position === position).length;
}

/** Keep a place for each missing position. Optional depth must never
 * block the last affordable player needed to make up the playing squad. */
export function requiredAfter(plan: RivalPlan, position: Position) {
  const missing = positions.filter(p => p !== position && !depth(plan, p)).length;
  return Math.max(missing, plan.required - plan.core.length - 1);
}

export function canAdd(plan: RivalPlan, position: Position, wage: number) {
  const required = requiredAfter(plan, position);
  return required < plan.target - plan.core.length && wage > 0 && wage + required * coverFloor <= plan.room;
}

/** Price the remaining vacancies with the same contracts as actual offers.
 * Each position keeps one alternative where possible, as bids are simultaneous.
 * Never count the same cheap player for two slots or as their own replacement. */
export function wageReserve(plan: RivalPlan, market: FreeAgentEntry[]) {
  const team = { ...plan.club, roster: [...plan.core, ...plan.committed] };
  const prices = new Map(positions.map(pos => [pos, [] as { id: string; wage: number }[]]));
  for (const { player, departure } of market) {
    const list = prices.get(player.position);
    if (!list || departure?.clubId === team.id || getFreeAgentInterest(player, team) === 'Unlikely') continue;
    const wage = createFreeAgentContract(player, team, departure?.annualWage).annualWage;
    if (wage > 0) list.push({ id: player.id, wage });
  }
  for (const list of prices.values()) {
    list.sort((a, b) => a.wage - b.wage || a.id.localeCompare(b.id));
    // Three is the position depth limit. Keep a spare and the potential signing.
    list.splice(5);
  }
  function estimate(places: number, incoming?: Pick<Player, 'position' | 'id'>) {
    if (places < 0) return Infinity;
    const spare: number[] = [];
    let total = 0;
    for (const position of positions) {
      const count = depth(plan, position) + Number(incoming?.position === position);
      if (count >= 3) continue;
      const asks = prices.get(position)!.filter(row => row.id !== incoming?.id).map(row => row.wage);
      // Avoid building a whole payroll around winning the single lowest bid.
      if (asks.length > 3 - count) asks.shift();
      if (!count) {
        total += Math.max(coverFloor, asks.shift() ?? coverFloor);
        places--;
      }
      spare.push(...asks.slice(0, 3 - Math.max(count, 1)));
    }
    if (places < 0) return Infinity;
    spare.sort((a,b) => a-b);
    for (let i = 0; i < places; i++) total += Math.max(coverFloor, spare[i] ?? coverFloor);
    return total;
  }

  // All but the five cheapest candidates at a position have the same
  // effect on this shortlist. Invalidate when a renewal or pick is added.
  const cache = new Map<string, number>();
  return (places: number, incoming: Pick<Player, 'position' | 'id'>) => {
    const index = prices.get(incoming.position)?.findIndex(p => p.id === incoming.id);
    const key = [plan.core.length, plan.committed.length, places, incoming.position, index].join(':');
    if (!cache.has(key)) cache.set(key, estimate(places, incoming));
    return cache.get(key)!;
  };
}

function ageFit(strategy: Strategy, age: number) {
  if (strategy === 'rebuild') return Math.max(-10, Math.min(12, (26 - age) * 2));
  if (strategy === 'contend') return age >= 24 && age <= 32 ? 6 : -2;
  return age <= 24 ? 3 : age >= 34 ? -3 : 0;
}

/** Clubs know their own squad. A win-now front office pays more to keep a proven rotation. */
export function retentionScore(plan: RivalPlan, player: Player, production: number) {
  return player.overall + .25 * (player.potential - player.overall) + production * .55
    + ageFit(plan.strategy, player.age) - depth(plan, player.position) * 5;
}

/** Reprice promotions only at renewal. Signed wages and playing-time promises remain binding. */
export function assignRivalRoles(plan: RivalPlan): Player[] {
  const roster = [...plan.core, ...plan.committed];
  const rotation = createDefaultRotation({ ...plan.club, roster });
  const starters = new Set(rotation.filter(r => r.isStarter).map(r => r.playerId));
  const bench = roster.filter(p => !starters.has(p.id)).sort((a, b) => b.overall - a.overall);
  const rotationIds = new Set(bench.slice(0, 4).map(p => p.id));
  return plan.core.map(player => {
    const role = starters.has(player.id) ? 'Starter' : rotationIds.has(player.id) ? 'Rotation'
      : player.age <= 22 ? 'Prospect' : 'Depth';
    return { ...player, role, plannedMinutes: player.contract?.promisedMinutes };
  });
}

type Proposal = { plan: RivalPlan; player: Player; appeal: number; score: number };

function propose(plan: RivalPlan, market: FreeAgentEntry[], scout: ReturnType<typeof rivalAppearances>, seed: string) {
  const { club, strategy } = plan;
  if (plan.eligibleMarket) market = market.filter(entry => plan.eligibleMarket!.has(entry.player.id));
  const team = { ...club, roster: [...plan.core, ...plan.committed] };
  const reserve = wageReserve(plan, market);
  const remaining = plan.target - plan.core.length - 1;
  let best: Proposal | undefined;
  let leastShortfall = Infinity;
  let leastRequired = Infinity;
  for (const { player, departure } of market) {
    if (departure?.clubId === club.id || !positions.includes(player.position)) continue;
    const count = depth(plan, player.position);
    if (count >= 3 || getFreeAgentInterest(player, team) === 'Unlikely') continue;
    const contract = createFreeAgentContract(player, club, departure?.annualWage);
    const wage = contract.annualWage;
    if (!canAdd(plan, player.position, wage)) continue;
    // Prefer bids which can still fund a complete squad. In a thin market
    // choose the smallest shortfall, preserving the hard floor in canAdd.
    const shortfall = Math.max(0, wage + reserve(remaining, player) - plan.room);
    const required = shortfall === 0 ? 0 : Math.max(0, wage + reserve(requiredAfter(plan, player.position), player) - plan.room);
    if (required > leastRequired || (required === leastRequired && shortfall > leastShortfall)) continue;
    // Only public production, asking price, age and opportunity drive the shortlist.
    // The asking price comes from the same contract service as the managed team.
    const production = scout.production(departure?.clubId, player.id);
    const need = count === 0 ? 32 : count === 1 ? 14 : 0;
    const fit = ageFit(strategy, player.age);
    const averageRoom = plan.room / (plan.target - plan.core.length);
    const cost = Math.min(12, wage / averageRoom * (strategy === 'rebuild' ? 6 : 3));
    const opinion = careerRng('fit:' + seed + ':' + club.id + ':' + player.id)() * 4;
    const score = need + fit + production * (strategy === 'contend' ? 1.4 : 1) - cost + opinion;
    if (best && required === leastRequired && shortfall === leastShortfall && (best.score > score || (best.score === score && best.player.id < player.id))) continue;
    const minutes = count === 0 ? 28 : count === 1 ? 18 : 8;
    const appeal = minutes + club.reputation * .06 + Math.log2(wage / 50000) * 4;
    leastRequired = required;
    leastShortfall = shortfall;
    best = { plan, player: { ...player, contract }, appeal, score };
  }
  return best;
}

/** Simultaneous offers: the best role/pay/reputation package wins. Losing clubs can try again. */
export function recruitRivals(plans: RivalPlan[], market: FreeAgentEntry[], scout: ReturnType<typeof rivalAppearances>, seed: string) {
  const signed = new Set<string>();
  let available = market;
  while (available.length) {
    const offers = new Map<string, Proposal>();
    for (const plan of plans) {
      if (plan.core.length >= plan.target) continue;
      const bid = propose(plan, available, scout, seed);
      if (!bid) continue;
      const other = offers.get(bid.player.id);
      if (!other || other.appeal < bid.appeal || (other.appeal === bid.appeal && plan.club.id < other.plan.club.id)) {
        offers.set(bid.player.id, bid);
      }
    }
    if (!offers.size) break;
    for (const { plan, player } of offers.values()) {
      plan.core.push(player);
      plan.room -= player.contract!.annualWage;
      signed.add(player.id);
    }
    available = available.filter(({ player }) => !signed.has(player.id));
  }
  return signed;
}
