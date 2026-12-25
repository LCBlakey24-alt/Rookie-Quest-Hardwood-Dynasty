import { allStockClubs, competitions, leagueKeys, type LeagueKey } from '../data/competitions';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { agingEnabledAt } from './careerAging';
import { ageCareerPlayer, careerRng, generatedPersonName, playerRetiresThisOffseason } from './careerPipeline';
import { getPlayerContract } from './contracts';
import { iberianMembership } from './iberianPyramid';
import { seedShootingRatings } from './playerSkills';
import { entrantPortrait } from './portraitCohorts';
import { applyRivalRosters } from './rivalMarket';

export type TransferClub = {
  league: LeagueKey;
  /** Original wage baseline, before signings and departures. */
  base: Team;
  /** Current registration, including draft and free-agent additions. */
  club: Team;
};

const stock = new Map(allStockClubs.map(club => [club.id, club]));
const compare = new Intl.Collator('en').compare;

// Untouched leagues have no simulated fixtures. Age their opening players and
// fill vacated roles at the existing wage, without saving thousands of players.
// The first transfer fixes that club's core in rivalRosters. From then on it
// uses the ordinary rival development, retirement and recruitment lifecycle.
function projectSlot(source: Player, team: Team, history: CareerHistory, season: number): Player {
  const contract = getPlayerContract(source, team);
  let player = source;
  let arrival = 1;
  for (let year = 2; year <= season; year++) {
    const prospect = source.role === 'Prospect';
    if (!playerRetiresThisOffseason(player) && !(prospect && player.age >= 23)) {
      player = ageCareerPlayer(player,agingEnabledAt(history.agingCurveStartSeason,year));
      continue;
    }
    // Jump straight to the current replacement cycle, even in long careers.
    const tenure = prospect ? 3 : 8;
    arrival = season - ((season - year) % tenure);
    const id = 'world-' + source.id + '-' + arrival;
    const rng = careerRng((history.talentSeed ?? 0) + ':' + id);
    const overall = Math.max(50, source.overall + Math.floor(rng() * 9) - 4);
    player = seedShootingRatings({
      id, ...entrantPortrait(id, arrival, history.portraitCohort, id), name: generatedPersonName(rng),
      role: source.role, position: source.position, archetype: source.archetype,
      age: prospect ? 19 + Math.floor(rng() * 3) : 23 + Math.floor(rng() * 5),
      overall, potential: Math.min(99, overall + Math.floor(rng() * 6) + (prospect ? 8 : 1)),
      form: 70, morale: 70, fatigue: 0,
    });
    for (let s = arrival; s < season; s++) player = ageCareerPlayer(player,agingEnabledAt(history.agingCurveStartSeason,s+1));
    break;
  }
  const term = contract.yearsRemaining;
  const yearsRemaining = term - (season - arrival) % term;
  return { ...player, contract: { ...contract, yearsRemaining,
    status: player.role === 'Prospect' ? 'Youth Deal' : yearsRemaining === 1 ? 'Expiring' : 'Secure' } };
}

// Cache only the immutable, derived stock projections for one season. No saved
// roster or managed club is cached across decisions, imports or slot changes.
let projectionKey = '';
const projected = new Map<string, Team>();
function stockBase(team: Team, history: CareerHistory, season: number): Team {
  if (season <= 1 || history.rivalRosters?.[team.id]) return team;
  const cached = projected.get(team.id);
  if (cached) return cached;
  const projection = { ...team, roster: team.roster.map(p => projectSlot(p, team, history, season)) };
  projected.set(team.id, projection);
  return projection;
}

export function transferWorld(team: Team, history: CareerHistory, season: number, currentClubs: Team[] = []): TransferClub[] {
  const key = JSON.stringify([season, history.talentSeed, history.portraitCohort, history.agingCurveStartSeason]);
  if (key !== projectionKey) {
    projectionKey = key;
    projected.clear();
  }
  const current = new Map(currentClubs.map(club => [club.id, club]));
  const pyramid = iberianMembership(history.iberianPyramid, season);
  const entries = leagueKeys.flatMap(league => {
    const clubs = league === 'IBL' || league === 'IB2' ? pyramid[league].map(id => stock.get(id)!) : competitions[league].teams;
    const local = clubs.some(club => club.id === team.id);
    return clubs.map(club => {
      const base = current.get(club.id) ?? (local ? club : stockBase(club, history, season));
      const former = history.formerManagedClubs?.[club.id];
      return { league, base: former?.id === club.id && typeof former.name === 'string'
        ? { ...former, roster: base.roster } : base };
    }).sort((a, b) => compare(a.base.name, b.base.name) || compare(a.base.id, b.base.id));
  });
  const active = applyRivalRosters(entries.map(({ base }) => base.id === team.id ? team : base), history, season, team.id);
  return entries.map((entry, i) => ({ ...entry, club: active[i] }));
}
