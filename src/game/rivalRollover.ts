import { openingClubBudget } from './clubBudgets';
import { openingReputation } from './clubReputation';
import { allStockClubs, competitions, leagueKeys } from '../data/competitions';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import { agingEnabledAt } from './careerAging';
import { ageCareerPlayer, careerRng, generatedPersonName, playerRetiresThisOffseason } from './careerPipeline';
import { entrantPortrait } from './portraitCohorts';
import { coverName, usesNewNames } from './peopleNames';
import { createRenewedContract, getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { MAX_RECOMMENDED_ROSTER_SIZE } from './freeAgents';
import { isNABLRules, NABL_RULES } from './competitionRules';
import { seedShootingRatings } from './playerSkills';
import { availableMarket } from './freeAgentMarket';
import { testingFreeAgency } from './transferAgents';
import { assignRivalRoles, canAdd, coverFloor, depth, positions, recruitRivals, recruitmentStrategy, requiredAfter, retentionScore, rivalAppearances, wageReserve,
  type RivalPlan, type RivalSeason } from './rivalPlanning';

const nablIds = new Set(competitions.NABL.teams.map(c => c.id));
const clubRules = new Map(leagueKeys.flatMap(key => competitions[key].teams.map(c => [c.id, competitions[key].id] as const)));
const types = ['Floor General', 'Sharpshooter', 'Two-Way Wing', 'Stretch Big', 'Rim Protector'] as const;

export function rivalCoreRoster(history: CareerHistory, club: Team) {
  const roster = history.rivalRosters?.[club.id];
  return Array.isArray(roster) && roster.length >= MIN_ROSTER_SIZE && roster.length <= 14 && roster.every((p) =>
    p && typeof p.id === 'string' && typeof p.name === 'string' && positions.includes(p.position) &&
    [p.age, p.overall, p.potential, p.form, p.morale].every(Number.isFinite)) ? roster : club.roster;
}

export function rivalWageBudget(club: Team, history?: CareerHistory) {
  // Callers hold a rival either as it opened or as it stands today. Both must get one answer, or a signing that one
  // screen approves would put the club over the limit another screen applies.
  club = { ...club, reputation: openingReputation(club) };
  const ordinary = getTeamAnnualWages(club) + 45000 + club.reputation * 750;
  // Use the club's opening board backing for all recruitment and renewal
  // decisions. Its existing contracts may outlive the visible transfer log
  // or a stay in a higher division. Older careers retain their original cap.
  const rules = clubRules.get(club.id);
  if (history?.clubBudgetVersion !== 1 || !rules) return ordinary;
  return Math.max(ordinary, openingClubBudget(club, rules).limit);
}

export function rollRivalClubsForward(history: CareerHistory, clubs: Team[], managed: Team, season: number, completed?: RivalSeason): CareerHistory {
  if ((history.rivalRollover?.season ?? 0) >= season) return history;
  // Keep foreign registrations once a deal has made a league relevant.
  // Only touched clubs join the annual process, with their original payroll
  // baseline. Sorting later ensures the order of deals does not break ties.
  const domestic = new Set(clubs.map(club => club.id));
  const foreign = allStockClubs.filter(club => !domestic.has(club.id) && history.rivalRosters?.[club.id]
    && rivalCoreRoster(history, club) === history.rivalRosters[club.id]);
  clubs = [...clubs, ...foreign];
  const foreignNabl = new Set(foreign.filter(club => nablIds.has(club.id)).map(club => club.id));
  const rosterMap: NonNullable<CareerHistory['rivalRosters']> = {};
  const report = { season, retired: 0, renewed: 0, signings: 0, released: 0,
    marketSignings: 0, coverSignings: 0, developed: 0, rebuilding: 0, contending: 0 };
  const scout = rivalAppearances(completed?.games ?? [],history.peakForecastVersion===1?season-1:undefined);
  const plans: RivalPlan[] = [];
  const expiring = new Map<string, Player[]>();
  function advance(club: Team, player: Player): Player {
    const developed = scout.develop(club, player);
    if (developed.overall > player.overall) report.developed++;
    // Lock the original price before development changes an uncontracted stock rating.
    return { ...ageCareerPlayer(developed,agingEnabledAt(history.agingCurveStartSeason,season)), fatigue: 0, contract: getPlayerContract(player, club) };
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
  // No club gets to budget with players a later club has not released yet.
  const openingMarket = availableMarket(history, managed).filter(entry => !used.has(entry.player.id)
    && entry.departure?.clubId !== managed.id && pool.has(entry.player.id));
  const openingNabl = foreignNabl.size ? availableMarket({ ...history, competitionRulesId: NABL_RULES.id,
    freeAgentMarket: openingMarket }, managed) : openingMarket;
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

    const minimum = Math.max(MIN_ROSTER_SIZE, next.length);
    const room = rivalWageBudget(club, history) - getTeamAnnualWages({ ...club, roster: [...next, ...committed] });
    const plan: RivalPlan = { club, strategy, core: next, committed, room, target: minimum, required: minimum };
    const reserve = wageReserve(plan, foreignNabl.has(club.id) ? openingNabl : openingMarket);
    // Treat rookies as active players when planning depth. Always leave enough
    // room for the normal playing squad, eight core players and each position.
    const required = (extra: number) => Math.max(minimum, club.roster.length - committed.length - extra);
    for (const rookie of domestic.has(club.id) ? completed?.draft?.(club) ?? [] : []) {
      if (committed.length + minimum >= MAX_RECOMMENDED_ROSTER_SIZE) break;
      const contract = getPlayerContract(rookie, club);
      const missing = positions.filter(p => !depth(plan, p) && p !== rookie.position).length;
      const vacancies = Math.max(required(1) - next.length, missing);
      if (used.has(rookie.id) || contract.annualWage + reserve(vacancies, rookie) > plan.room
        || next.length + committed.length + vacancies + 1 > MAX_RECOMMENDED_ROSTER_SIZE) continue;
      committed.push(rookie);
      used.add(rookie.id);
      plan.room -= contract.annualWage;
      // Register exactly the funded pick before placing any remaining rights.
      deals.push({ teamId: club.id, player: rookie, startsIn: season, endsAfter: season + contract.yearsRemaining - 1, source: 'draft' });
    }
    // The last player at a position may have been on an extra deal that expired.
    const complete = next.length + positions.filter(p => !depth(plan, p)).length;
    const capacity = Math.min(Math.max(club.roster.length, complete), MAX_RECOMMENDED_ROSTER_SIZE - committed.length);
    const affordable = next.length + Math.floor(plan.room / coverFloor);
    const target = Math.max(minimum, Math.min(capacity, affordable));
    plan.target = target;
    plan.required = Math.min(target, required(0));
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
      // Let the first player at a position take precedence over optional
      // depth. Price additional renewals against a full bench.
      const places = depth(plan, player.position) ? target - next.length - 1 : requiredAfter(plan, player.position);
      if (draw < confidence && canAdd(plan, player.position, contract.annualWage)
        && contract.annualWage + reserve(places, player) <= plan.room) {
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
  // A foreign NABL office cannot approach a prospect who still needs
  // draft clearance, even though the managed league allows that signing.
  if (foreignNabl.size) {
    const eligible = new Set(availableMarket({ ...history, competitionRulesId: NABL_RULES.id,
      rivalRosters: {}, rivalSignings: deals, freeAgentMarket: market }, managed).map(({ player }) => player.id));
    for (const plan of plans) if (foreignNabl.has(plan.club.id)) plan.eligibleMarket = eligible;
  }
  // These players can still take rival offers through the normal opening-week
  // process. The next offseason does not reserve them again.
  const waiting = testingFreeAgency(market, season, history.talentSeed ?? 0);
  const signed = recruitRivals(plans, market.filter(entry => !waiting.has(entry.player.id)), scout,
    (history.talentSeed ?? 0) + ':' + season);
  report.marketSignings = signed.size;
  signed.forEach(id => used.add(id));

  // Cover signings take the next unused names of the season, counted across the whole league.
  const namedCohort = usesNewNames(history.portraitCohort, season) ? history.portraitCohort : undefined;
  let covers = 0;
  let named: Set<string> | undefined;
  const namesInUse = () => named ??= new Set([...managed.roster, ...plans.flatMap(plan => [...plan.core, ...plan.committed]),
    ...deals.map(deal => deal.player), ...[...pool.values()].map(entry => entry.player)].map(player => player.name));
  for (const plan of plans) {
    const { club, core: next, target } = plan;
    const rng = careerRng(`rival-roster:${history.talentSeed ?? 0}:${club.id}:${season}`);
    // A market bid can deepen the bench. Only generate a player if the club
    // would otherwise fall short of its normal squad or lack a position.
    const missing = positions.filter(pos => !depth(plan, pos)).length;
    const needed = Math.min(target, Math.max(plan.required, next.length + missing));
    for (let index = 1; next.length < needed; index++) {
      const position = [...positions].sort((a, b) => depth(plan, a) - depth(plan, b))[0];
      const id = `rival-${club.id}-${season}-${index}`;
      if (used.has(id) || pool.has(id)) continue;
      // NABL core emergency replacements are fictional previously eligible
      // veterans; the real new-prospect route is the separate draft.
      const nabl = domestic.has(club.id) ? isNABLRules(history.competitionRulesId) : foreignNabl.has(club.id);
      const age = nabl ? 24 + Math.floor(rng() * 9) : 19 + Math.floor(rng() * 14);
      const primary = depth(plan, position) === 0;
      // Last-resort cover is priced as depth, not a source of inexpensive stars.
      const reserved = (needed - next.length - 1) * coverFloor;
      const annualWage = Math.max(coverFloor, 1000 * Math.floor(Math.min(primary ? 75000 : 55000, plan.room - reserved) / 1000));
      const overall = Math.round(48 + club.reputation * .1 + (annualWage - coverFloor) / 5000 + rng() * 6);
      const potential = Math.min(85, overall + (age <= 23 ? 6 + Math.floor(rng() * 9) : 2 + Math.floor(rng() * 5)));
      const yearsRemaining = age <= 24 ? 2 : 1;
      // The first generator still draws, so later signings are the same whichever name is used.
      const drawn = generatedPersonName(rng);
      const name = namedCohort ? coverName(namedCohort, season, covers++, namesInUse()) : drawn;
      if (namedCohort) namesInUse().add(name);
      next.push(seedShootingRatings({
        id, name, ...entrantPortrait(id, season, history.portraitCohort, id), age, position, overall, potential,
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
