import type { Player, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import { ageCareerPlayer, careerRng, generatedPersonName, playerRetiresThisOffseason } from './careerPipeline';
import { entrantPortrait } from './portraitCohorts';
import { createRenewedContract, getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { isNABLRules } from './competitionRules';
import { seedShootingRatings } from './playerSkills';
import { availableMarket } from './freeAgentMarket';
import { assignRivalRoles, canAdd, coverFloor, depth, positions, recruitRivals, recruitmentStrategy, retentionScore, rivalAppearances,
  type RivalPlan, type RivalSeason } from './rivalPlanning';

const types = ['Floor General', 'Sharpshooter', 'Two-Way Wing', 'Stretch Big', 'Rim Protector'] as const;

export function rivalCoreRoster(history: CareerHistory, club: Team) {
  const roster = history.rivalRosters?.[club.id];
  return Array.isArray(roster) && roster.length >= MIN_ROSTER_SIZE && roster.length <= 14 && roster.every((p) =>
    p && typeof p.id === 'string' && typeof p.name === 'string' && positions.includes(p.position) &&
    [p.age, p.overall, p.potential, p.form, p.morale].every(Number.isFinite)) ? roster : club.roster;
}

export function rivalWageBudget(club: Team) {
  return getTeamAnnualWages(club) + 45000 + club.reputation * 750;
}

export function rollRivalClubsForward(history: CareerHistory, clubs: Team[], managed: Team, season: number, completed?: RivalSeason): CareerHistory {
  if ((history.rivalRollover?.season ?? 0) >= season) return history;
  const rosterMap: NonNullable<CareerHistory['rivalRosters']> = {};
  const report = { season, retired: 0, renewed: 0, signings: 0, released: 0,
    marketSignings: 0, coverSignings: 0, developed: 0, rebuilding: 0, contending: 0 };
  const scout = rivalAppearances(completed?.games ?? []);
  const plans: RivalPlan[] = [];
  const expiring = new Map<string, Player[]>();
  function advance(club: Team, player: Player): Player {
    const developed = scout.develop(club, player);
    if (developed.overall > player.overall) report.developed++;
    // Lock the original price before development changes an uncontracted stock rating.
    return { ...ageCareerPlayer(developed), fatigue: 0, contract: getPlayerContract(player, club) };
  }
  function considerRenewal(club: Team, player: Player) {
    const candidates = expiring.get(club.id) ?? [];
    candidates.push(player);
    expiring.set(club.id, candidates);
  }
  const managedIds = new Set(managed.roster.map((player) => player.id));
  const pool = new Map((history.freeAgentMarket ?? []).filter((entry) => !entry.rivalDepartureSeason ||
    season - entry.rivalDepartureSeason < 3).map((entry) => [entry.player.id, entry]));
  function leaveClub(player: Player, club: Team, annualWage: number) {
    report.released++;
    if (!managedIds.has(player.id)) pool.set(player.id, {
      player: { ...player, contract: undefined, nextSeasonContract: undefined, plannedMinutes: undefined },
      rivalDepartureSeason: season,
      departure: { club: club.name, clubId: club.id, kind: 'Expired', annualWage },
    } satisfies FreeAgentEntry);
  }
  const clubsById = new Map(clubs.map((club) => [club.id, club]));
  const deals = (Array.isArray(history.rivalSignings) ? history.rivalSignings : []).flatMap((deal) => {
    const club = clubsById.get(deal?.teamId);
    const player = deal?.player;
    if (!club || !player?.id || club.id === managed.id || managedIds.has(player.id)) return [];
    if (deal.startsIn >= season && deal.endsAfter >= season) return [deal];
    if (playerRetiresThisOffseason(player)) { report.retired++; pool.delete(player.id); return []; }
    const aged = advance(club, player);
    const contract = getPlayerContract(player, club);
    if (deal.endsAfter < season) { considerRenewal(club, aged); return []; }
    const yearsRemaining = deal.endsAfter - season + 1;
    return [{ ...deal, player: { ...aged, contract: { ...contract, yearsRemaining, status: yearsRemaining === 1 ? 'Expiring' as const : 'Secure' as const } } }];
  });
  const used = new Set([...managedIds, ...deals.map(({ player }) => player.id)]);
  for (const club of [...clubs].sort((a, b) => a.id.localeCompare(b.id))) {
    if (club.id === managed.id) continue;
    const strategy = recruitmentStrategy(completed?.standings.find(row => row.teamId === club.id));
    if (strategy === 'rebuild') report.rebuilding++;
    if (strategy === 'contend') report.contending++;
    const committed = deals.filter(deal => deal.teamId === club.id && deal.startsIn <= season).map(deal => deal.player);
    const next: Player[] = [];
    for (const player of rivalCoreRoster(history, club)) {
      if (used.has(player.id)) { pool.delete(player.id); continue; }
      if (playerRetiresThisOffseason(player)) { report.retired++; pool.delete(player.id); continue; }
      const aged = advance(club, player);
      const contract = getPlayerContract(player, club);
      const yearsRemaining = contract.yearsRemaining - 1;
      if (!player.nextSeasonContract && yearsRemaining < 1) { considerRenewal(club, aged); continue; }
      next.push({ ...aged, nextSeasonContract: undefined, contract: player.nextSeasonContract
        ?? { ...contract, yearsRemaining, status: yearsRemaining === 1 ? 'Expiring' : 'Secure' } });
      used.add(player.id);
    }

    // Protect existing wages, reserve affordable draft choices in signing order and leave
    // at least eight core players, even after temporary deals end.
    let room = rivalWageBudget(club) - getTeamAnnualWages({ ...club, roster: [...next, ...committed] });
    const minimum = Math.max(MIN_ROSTER_SIZE, next.length);
    for (const rookie of completed?.draft?.(club) ?? []) {
      if (committed.length + minimum >= 14) break;
      const wage = getPlayerContract(rookie, club).annualWage;
      if (used.has(rookie.id) || wage + (minimum - next.length) * coverFloor > room) continue;
      committed.push(rookie);
      used.add(rookie.id);
      room -= wage;
    }
    const target = Math.max(minimum, Math.min(club.roster.length, 14 - committed.length, next.length + Math.floor(room / coverFloor)));
    const plan = { club, strategy, core: next, committed, room, target };
    plans.push(plan);
    const candidates = expiring.get(club.id) ?? [];
    const score = (p: Player) => retentionScore(plan, p, scout.production(club.id, p.id));
    // Re-evaluate needs after each signature. A second centre is less important than a first guard.
    while (candidates.length) {
      candidates.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
      const player = candidates.shift()!;
      const contract = createRenewedContract(player, club);
      const confidence = Math.max(.12, Math.min(.97, .65 + (score(player) - 67) * .025));
      const draw = careerRng(`renew:${history.talentSeed ?? 0}:${club.id}:${season}:${player.id}`)();
      if (used.has(player.id)) continue;
      if (draw < confidence && canAdd(plan, player.position, contract.annualWage)) {
        next.push({ ...player, contract });
        plan.room -= contract.annualWage;
        used.add(player.id);
        report.renewed++;
      } else leaveClub(player, club, getPlayerContract(player, club).annualWage);
    }
  }

  // Check eligibility against next year's rosters, not the departing players' old registrations.
  const market = availableMarket({ ...history, rivalRosters: {}, rivalSignings: deals,
    freeAgentMarket: [...pool.values()] }, managed).filter(entry => !used.has(entry.player.id)
      // The manager's own departures still go through the first-week counter-offer window.
      && entry.departure?.clubId !== managed.id
      && (completed || entry.rivalDepartureSeason !== season));
  const signed = recruitRivals(plans, market, scout, (history.talentSeed ?? 0) + ':' + season);
  report.marketSignings = signed.size;
  signed.forEach(id => used.add(id));

  for (const plan of plans) {
    const { club, core: next, target } = plan;
    const rng = careerRng(`rival-roster:${history.talentSeed ?? 0}:${club.id}:${season}`);
    for (let index = 1; next.length < target; index++) {
      const position = [...positions].sort((a, b) => depth(plan, a) - depth(plan, b))[0];
      const id = `rival-${club.id}-${season}-${index}`;
      if (used.has(id) || pool.has(id)) continue;
      // NABL core emergency replacements are fictional previously eligible
      // veterans; the real new-prospect route is the separate draft.
      const age = isNABLRules(history.competitionRulesId) ? 24 + Math.floor(rng() * 9) : 19 + Math.floor(rng() * 14);
      const primary = depth(plan, position) === 0;
      // Last-resort cover is priced as depth, not a source of inexpensive stars.
      const reserved = (target - next.length - 1) * coverFloor;
      const annualWage = Math.max(coverFloor, 1000 * Math.floor(Math.min(primary ? 75000 : 55000, plan.room - reserved) / 1000));
      const overall = Math.round(48 + club.reputation * .1 + (annualWage - coverFloor) / 5000 + rng() * 6);
      const potential = Math.min(85, overall + (age <= 23 ? 6 + Math.floor(rng() * 9) : 2 + Math.floor(rng() * 5)));
      const yearsRemaining = age <= 24 ? 2 : 1;
      next.push(seedShootingRatings({
        id, name: generatedPersonName(rng), ...entrantPortrait(id, season, history.portraitCohort, id), age, position, overall, potential,
        role: primary ? 'Starter' : age <= 21 ? 'Prospect' : 'Rotation', archetype: types[positions.indexOf(position)],
        morale: 70, form: 70, fatigue: 0, contract: { annualWage, yearsRemaining, status: yearsRemaining === 1 ? 'Expiring' : 'Secure' },
      }));
      used.add(id);
      plan.room -= annualWage;
      report.coverSignings++;
    }
    rosterMap[club.id] = assignRivalRoles(plan);
  }
  report.signings = report.marketSignings + report.coverSignings;
  return { ...history, rivalRosters: rosterMap, rivalSignings: deals, rivalRollover: report,
    freeAgentMarket: [...pool.values()].filter(({ player }) => !used.has(player.id)) };
}
