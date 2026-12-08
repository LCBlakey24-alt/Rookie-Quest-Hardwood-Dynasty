import type { Player, Position, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import { ageCareerPlayer, careerRng, generatedPersonName, playerRetiresThisOffseason } from './careerPipeline';
import { entrantPortrait } from './portraitCohorts';
import { getPlayerContract, getTeamAnnualWages, MIN_ROSTER_SIZE } from './contracts';
import { isNABLRules } from './competitionRules';
import { seedShootingRatings } from './playerSkills';

const positions: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
const types = ['Floor General', 'Sharpshooter', 'Two-Way Wing', 'Stretch Big', 'Rim Protector'] as const;
const recruitFloor = 27000;

export function rivalCoreRoster(history: CareerHistory, club: Team) {
  const roster = history.rivalRosters?.[club.id];
  return Array.isArray(roster) && roster.length >= MIN_ROSTER_SIZE && roster.length <= 14 && roster.every((p) =>
    p && typeof p.id === 'string' && typeof p.name === 'string' && positions.includes(p.position) &&
    [p.age, p.overall, p.potential, p.form, p.morale].every(Number.isFinite)) ? roster : club.roster;
}

export function rivalWageBudget(club: Team) {
  return getTeamAnnualWages(club) + 45000 + club.reputation * 750;
}

export function rollRivalClubsForward(history: CareerHistory, clubs: Team[], managed: Team, season: number): CareerHistory {
  if ((history.rivalRollover?.season ?? 0) >= season) return history;
  const rosterMap: NonNullable<CareerHistory['rivalRosters']> = {};
  const report = { season, retired: 0, renewed: 0, signings: 0, released: 0 };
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
    const aged = { ...ageCareerPlayer(player), fatigue: 0 };
    const contract = getPlayerContract(player, club);
    if (deal.endsAfter < season) { leaveClub(aged, club, contract.annualWage); return []; }
    const yearsRemaining = deal.endsAfter - season + 1;
    return [{ ...deal, player: { ...aged, contract: { ...contract, yearsRemaining, status: yearsRemaining === 1 ? 'Expiring' as const : 'Secure' as const } } }];
  });
  const used = new Set([...managedIds, ...deals.map(({ player }) => player.id)]);
  for (const club of clubs) {
    if (club.id === managed.id) continue;
    const rng = careerRng(`rival-roster:${history.talentSeed ?? 0}:${club.id}:${season}`);
    const core = rivalCoreRoster(history, club);
    const signings = deals.filter(({ teamId, startsIn }) => teamId === club.id && startsIn <= season);
    const overlays = signings.map(({ player }) => player);
    const budget = rivalWageBudget(club);
    const target = Math.max(MIN_ROSTER_SIZE, Math.min(club.roster.length, 14 - overlays.length));
    let payroll = overlays.reduce((sum, p) => sum + getPlayerContract(p, club).annualWage, 0);
    const next: Player[] = [];
    const expiring: { player: Player; wage: number }[] = [];
    for (const player of core) {
      if (used.has(player.id)) { pool.delete(player.id); continue; }
      if (playerRetiresThisOffseason(player)) { report.retired++; pool.delete(player.id); continue; }
      const aged = { ...ageCareerPlayer(player), fatigue: 0 };
      const contract = getPlayerContract(player, club);
      if (contract.yearsRemaining <= 1) { expiring.push({ player: aged, wage: contract.annualWage }); continue; }
      const yearsRemaining = contract.yearsRemaining - 1;
      next.push({ ...aged, contract: { ...contract, yearsRemaining, status: yearsRemaining === 1 ? 'Expiring' : 'Secure' } });
      used.add(player.id);
      payroll += contract.annualWage;
    }
    const depth = (position: Position) => next.filter((p) => p.position === position).length + overlays.filter((p) => p.position === position).length;
    for (const { player, wage } of expiring.sort((a, b) => b.player.overall - a.player.overall || a.player.id.localeCompare(b.player.id))) {
      const retention = (depth(player.position) === 0 ? .92 : depth(player.position) === 1 ? .76 : .42)
        - (player.age >= 34 ? .18 : 0) + (player.overall >= 76 ? .12 : 0);
      const reserved = Math.max(0, target - next.length - 1) * recruitFloor;
      if (!used.has(player.id) && next.length < target && payroll + wage + reserved <= budget && rng() < retention) {
        const yearsRemaining = player.age >= 33 ? 1 : 2;
        next.push({ ...player, contract: { annualWage: wage, yearsRemaining, status: yearsRemaining === 1 ? 'Expiring' : 'Secure' } });
        payroll += wage;
        used.add(player.id);
        report.renewed++;
      } else leaveClub(player, club, wage);
    }
    for (let index = 1; next.length < target; index++) {
      const position = [...positions].sort((a, b) => depth(a) - depth(b))[0];
      const id = `rival-${club.id}-${season}-${index}`;
      if (used.has(id) || pool.has(id)) continue;
      // NABL core emergency replacements are fictional previously eligible
      // veterans; the real new-prospect route is the separate draft.
      const age = isNABLRules(history.competitionRulesId) ? 24 + Math.floor(rng() * 9) : 19 + Math.floor(rng() * 14);
      const primary = !next.some((p) => p.position === position && p.role === 'Starter');
      const overall = Math.max(57, Math.min(85, Math.round(52 + club.reputation * .22 + rng() * 13 + (primary ? 3 : -1))));
      const potential = Math.min(92, overall + (age <= 23 ? 6 + Math.floor(rng() * 11) : 2 + Math.floor(rng() * 5)));
      const reserved = (target - next.length - 1) * recruitFloor;
      const annualWage = Math.max(recruitFloor, Math.min(primary ? 135000 : 80000,
        1000 * Math.round((overall - 36) * (primary ? 2.7 : 1.55)), budget - payroll - reserved));
      const yearsRemaining = age <= 24 ? 3 : 2;
      next.push(seedShootingRatings({
        id, name: generatedPersonName(rng), ...entrantPortrait(id, season, history.portraitCohort, id), age, position, overall, potential,
        role: primary ? 'Starter' : age <= 21 ? 'Prospect' : 'Rotation', archetype: types[positions.indexOf(position)],
        morale: 70, form: 70, fatigue: 0, contract: { annualWage, yearsRemaining, status: 'Secure' },
      }));
      used.add(id);
      payroll += annualWage;
      report.signings++;
    }
    rosterMap[club.id] = next;
  }
  return { ...history, rivalRosters: rosterMap, rivalSignings: deals, rivalRollover: report,
    freeAgentMarket: [...pool.values()].filter(({ player }) => !used.has(player.id)) };
}
