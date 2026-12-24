import type { Player, Position, Standing, Team } from '../types/basketball';
import type { FreeAgentEntry } from '../types/careerSave';
import { appearedInBoxScore } from './boxScoreAppearance';
import { careerRng } from './careerPipeline';
import { createFreeAgentContract, getFreeAgentInterest } from './freeAgents';
import { freeAgentCareerTerms } from './freeAgentAmbition';
import {reviewPeakForecast} from './peakForecast';
import { developmentAfterGame } from './playerDevelopment';
import { createDefaultRotation } from './rotation';
import type { SimulatedGameResult,PlayerBoxScore } from './simulateGame';

export type RivalSeason = {
  standings: Standing[];
  games: SimulatedGameResult[];
  draft?: (club: Team) => Player[];
};

type RecordLine = { minutes: number[]; evidence:({fixtureId:string;line:PlayerBoxScore}|undefined)[]; production: number };
export type Strategy = 'rebuild' | 'balance' | 'contend';

export function recruitmentStrategy(row?: Standing): Strategy {
  if (!row || row.played < 5) return 'balance';
  const rate = row.wins / row.played;
  return rate >= .6 ? 'contend' : rate <= .4 ? 'rebuild' : 'balance';
}

/** Only final boxes count. A traded player may already have developed in the managed team. */
export function rivalAppearances(games: SimulatedGameResult[],forecastSeason?:number) {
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
        const line = lines.get(key) ?? { minutes: [], evidence:[], production: 0 };
        line.minutes.push(row.minutes);
        line.evidence.push(game.fixtureId?{fixtureId:game.fixtureId,line:row}:undefined);
        line.production += row.points + row.assists * 1.5 + row.rebounds;
        lines.set(key, line);
      }
    }
  }
  return {
    develop(club: Team, player: Player) {
      const line = lines.get(club.id + ':' + player.id);
      let next = player;
      for (const [index,minutes] of (line?.minutes??[]).entries()) {
        const evidence=line?.evidence[index];
        if(forecastSeason!==undefined&&evidence)next=reviewPeakForecast(next,{season:forecastSeason,...evidence});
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

function spendingLimit(plan: RivalPlan, required: number) {
  return required < plan.target - plan.core.length ? plan.room - required * coverFloor : 0;
}

export function canAdd(plan: RivalPlan, position: Position, wage: number) {
  return wage > 0 && wage <= spendingLimit(plan, requiredAfter(plan, position));
}

type Price = { id: string; wage: number };
const byPrice = (a: Price, b: Price) => a.wage - b.wage || a.id.localeCompare(b.id);
// Three is the depth limit. Keep a spare and the potential signing.
const priceCount = 5;

/** Price the remaining vacancies with the same contracts as actual offers.
 * Each position keeps one alternative where possible, as bids are simultaneous.
 * Never count the same cheap player for two slots or as their own replacement. */
export function wageReserve(plan: RivalPlan, market: FreeAgentEntry[]) {
  const team = { ...plan.club, roster: [...plan.core, ...plan.committed] };
  const prices = new Map(positions.map(pos => [pos, [] as Price[]]));
  for (const entry of market) {
    const {player,departure}=entry;
    const list = prices.get(player.position);
    if (!list || departure?.clubId === team.id || getFreeAgentInterest(player, team) === 'Unlikely') continue;
    const baseWage=createFreeAgentContract(player,team,departure?.annualWage).annualWage;
    const ambition=freeAgentCareerTerms(entry,team,18,baseWage);
    if(ambition.refusal)continue;
    const wage=baseWage+ambition.premium;
    if (wage > 0) list.push({ id: player.id, wage });
  }
  for (const list of prices.values()) {
    list.sort(byPrice);
    list.splice(priceCount);
  }
  return reserveFor(plan, prices);
}

function reserveFor(plan: RivalPlan, prices: Map<Position, Price[]>) {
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

type Quote = Price & { entry: FreeAgentEntry; production: number; opinion: number };

// With several hundred active clubs, asking for the same contract after every
// lost bid dominates the offseason. Quotes live for one auction only. The
// interest penalty starts at three players, when this position closes anyway.
function quoteMarket(plan: RivalPlan, market: FreeAgentEntry[], scout: ReturnType<typeof rivalAppearances>, seed: string) {
  const team = { ...plan.club, roster: [...plan.core, ...plan.committed] };
  const quotes = new Map(positions.map(pos => [pos, [] as Quote[]]));
  for (const entry of market) {
    const { player, departure } = entry;
    const list = quotes.get(player.position);
    if (!list || departure?.clubId === team.id || (plan.eligibleMarket && !plan.eligibleMarket.has(player.id))
      || getFreeAgentInterest(player, team) === 'Unlikely') continue;
    const baseWage=createFreeAgentContract(player,team,departure?.annualWage).annualWage;
    const ambition=freeAgentCareerTerms(entry,team,18,baseWage);
    if(ambition.refusal)continue;
    const wage=baseWage+ambition.premium;
    if (wage > 0) list.push({ id: player.id, entry, wage, production: scout.production(departure?.clubId, player.id),
      opinion: careerRng('fit:' + seed + ':' + team.id + ':' + player.id)() * 4 });
  }
  for (const list of quotes.values()) list.sort(byPrice);
  return quotes;
}

function propose(plan: RivalPlan, quotes: Map<Position, Quote[]>, signed: Set<string>): Proposal | undefined {
  const { club, strategy } = plan;
  // Refresh the cheapest alternatives before each simultaneous round.
  // Losing a bid can change a club's reserve even when its roster did not change.
  const prices = new Map<Position, Price[]>();
  for (const [position, list] of quotes) {
    let length = 0;
    for (const quote of list) if (!signed.has(quote.id)) list[length++] = quote;
    list.length = length;
    prices.set(position, list.slice(0, priceCount));
  }
  const reserve = reserveFor(plan, prices);
  const remaining = plan.target - plan.core.length - 1;
  const averageRoom = plan.room / (remaining + 1);
  let best: Quote | undefined;
  let bestScore = -Infinity;
  let leastShortfall = Infinity;
  let leastRequired = Infinity;
  for (const [position, list] of quotes) {
    const count = depth(plan, position);
    if (count >= 3 || !list.length) continue;
    const mandatory = requiredAfter(plan, position);
    const limit = spendingLimit(plan, mandatory);
    const need = count === 0 ? 32 : count === 1 ? 14 : 0;
    let fullCost = 0, minimumCost = 0;
    for (let i = 0; i < list.length; i++) {
      const { entry,entry:{player}, wage, production, opinion } = list[i];
      if (wage > limit) break;
      const ambition=freeAgentCareerTerms(entry,club,count===0?28:count===1?18:8,wage);
      if(ambition.refusal||ambition.warning)continue;
      // Beyond the cheapest five, every quote leaves the same alternatives.
      if (i <= priceCount) {
        fullCost = reserve(remaining, player);
        minimumCost = mandatory === remaining ? fullCost : reserve(mandatory, player);
      }
      const shortfall = Math.max(0, wage + fullCost - plan.room);
      const required = shortfall === 0 ? 0 : Math.max(0, wage + minimumCost - plan.room);
      if (required > leastRequired || (required === leastRequired && shortfall > leastShortfall)) {
        if (i >= priceCount) break;
        continue;
      }
      const fit = ageFit(strategy, player.age);
      const cost = Math.min(12, wage / averageRoom * (strategy === 'rebuild' ? 6 : 3));
      const score = need + fit + production * (strategy === 'contend' ? 1.4 : 1) - cost + opinion;
      if (best && required === leastRequired && shortfall === leastShortfall &&
        (bestScore > score || (bestScore === score && best.id < player.id))) continue;
      leastRequired = required;
      leastShortfall = shortfall;
      bestScore = score;
      best = list[i];
    }
  }
  if (!best) return;
  const { player } = best.entry;
  const count = depth(plan, player.position);
  const minutes = count === 0 ? 28 : count === 1 ? 18 : 8;
  const appeal = minutes + club.reputation * .06 + Math.log2(best.wage / 50000) * 4;
  const contract = createFreeAgentContract(player, club, best.wage);
  return { plan, player: { ...player, contract }, appeal, score: bestScore };
}

/** Simultaneous offers: the best role/pay/reputation package wins. Losing clubs can try again. */
export function recruitRivals(plans: RivalPlan[], market: FreeAgentEntry[], scout: ReturnType<typeof rivalAppearances>, seed: string) {
  const signed = new Set<string>();
  const bids = plans.filter(plan => plan.core.length < plan.target)
    .map(plan => ({ plan, quotes: quoteMarket(plan, market, scout, seed) }));
  while (signed.size < market.length) {
    const offers = new Map<string, Proposal>();
    for (const { plan, quotes } of bids) {
      if (plan.core.length >= plan.target) continue;
      const bid = propose(plan, quotes, signed);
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
  }
  return signed;
}
