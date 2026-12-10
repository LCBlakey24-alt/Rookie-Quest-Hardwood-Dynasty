import { competitions, fixturesForLeague, leagueKeys, type LeagueKey } from '../data/competitions';
import type { Player, Position, Team } from '../types/basketball';
import { seededDrawKey } from './competitionRules';
import { defaultTactics } from './tactics';
import { playerSkills, type OffensiveRole } from './playerSkills';
import { resolveGameRotation } from './rotation';
import { createSeededRng } from './rng';
import { startMatch, finishMatch, type MatchAtBreak } from './simulateGame';
import { LATEST_POSSESSION_ENGINE } from './possessionEngine';

export const soloDrills = ['finish', 'pass', 'corner', 'perimeter', 'defensiveBoard'] as const;
export type SoloDrill = typeof soloDrills[number];
export const soloPositions: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
const archetypes: Record<Position, Player['archetype']> = {
  PG: 'Floor General', SG: 'Sharpshooter', SF: 'Two-Way Wing', PF: 'Stretch Big', C: 'Rim Protector',
};

type SoloGame = { fixtureId: string; drill: SoloDrill; role: OffensiveRole; homeScore: number; awayScore: number;
  minutes: number; points: number; rebounds: number; assists: number };
export type SoloSeason = { league: LeagueKey; clubId: string; games: SoloGame[] };
export type SoloCareer = { version: 1; id: string; seed: number; name: string; league: LeagueKey; clubId: string;
  position: Position; number: string; face: number; games: SoloGame[]; history?: SoloSeason[];
  halftime?: { fixtureId: string; drill: SoloDrill; role: OffensiveRole; match: MatchAtBreak } };

export function soloSeasonNumber(career: SoloCareer) {
  return (career.history?.length ?? 0) + 1;
}

export function seasonClubFixtures(club: Pick<SoloSeason, 'league' | 'clubId'>, season: number) {
  return fixturesForLeague(club.league, season).filter(g => g.homeTeamId === club.clubId || g.awayTeamId === club.clubId);
}

export function soloFixtures(career: SoloCareer) {
  return seasonClubFixtures(career, soloSeasonNumber(career));
}

export function soloPlayer(career: SoloCareer, practice?: SoloDrill): Player {
  const allGames = [...(career.history ?? []).flatMap(season => season.games), ...career.games];
  const player: Player = { id: 'solo-' + career.id, name: career.name, age: 18 + soloSeasonNumber(career), position: career.position,
    archetype: archetypes[career.position], overall: Math.min(83, 66 + Math.floor(allGames.length / 4)),
    potential: 88, role: 'Rotation', morale: 75, form: 70, plannedMinutes: Math.min(28, 14 + Math.floor(allGames.length / 2)) };
  const skills = playerSkills(player);
  for (const game of allGames) skills[game.drill] = Math.min(99, skills[game.drill] + 1);
  if (practice) skills[practice] = Math.min(99, skills[practice] + 1);
  return { ...player, skills };
}

type SoloOffer = { team: Team; league: LeagueKey; kind: 'Renewal' | 'League move' | 'New league'; minutes: number; starter: boolean };

export function soloOffers(career: SoloCareer): SoloOffer[] {
  if (career.halftime || career.games.length !== soloFixtures(career).length || !career.games.length) return [];
  const player = soloPlayer(career);
  const key = career.seed + '/' + soloSeasonNumber(career);
  function project(team: Team, league: LeagueKey, kind: SoloOffer['kind']): SoloOffer {
    const rotation = resolveGameRotation({ ...team, roster: [...team.roster, player] });
    const entry = rotation.find(row => row.playerId === player.id)!;
    return { team, league, kind, minutes: entry.minutes, starter: entry.isStarter };
  }
  function bestFit(league: LeagueKey, kind: SoloOffer['kind']) {
    return competitions[league].teams.filter(t => t.id !== career.clubId).map(t => project(t, league, kind))
      .sort((a, b) => b.minutes - a.minutes || Number(b.starter) - Number(a.starter)
        || seededDrawKey(key, a.team.id) - seededDrawKey(key, b.team.id))[0];
  }
  const otherLeagues = leagueKeys.filter(league => league !== career.league);
  const destination = otherLeagues[seededDrawKey(key, 'overseas') % otherLeagues.length];
  const current = competitions[career.league].teams.find(t => t.id === career.clubId)!;
  return [project(current, career.league, 'Renewal'), bestFit(career.league, 'League move'), bestFit(destination, 'New league')];
}

export function signSoloOffer(career: SoloCareer, clubId: string): SoloCareer {
  const offer = soloOffers(career).find(o => o.team.id === clubId);
  if (!offer) return career;
  const completed = { league: career.league, clubId: career.clubId, games: career.games };
  return { ...career, history: [...(career.history ?? []), completed], clubId: offer.team.id, league: offer.league, games: [] };
}

function fixtureSeed(career: SoloCareer, fixtureId: string) {
  // Original season-one saves may already be at halftime with the original seed.
  const season = soloSeasonNumber(career);
  return seededDrawKey(career.seed, season === 1 ? fixtureId : season + '/' + fixtureId);
}

export function startSoloFixture(career: SoloCareer, drill: SoloDrill, role: OffensiveRole): SoloCareer {
  const fixture = soloFixtures(career)[career.games.length];
  if (!fixture || career.halftime) return career;
  const competition = competitions[career.league];
  const rookie = soloPlayer(career, drill);
  function teamFor(id: string): Team {
    const team = competition.teams.find(t => t.id === id)!;
    return id === career.clubId ? { ...team, roster: [...team.roster, rookie] } : team;
  }
  const home = fixture.homeTeamId === career.clubId;
  const tactics = { ...defaultTactics, playerRoles: { [rookie.id]: role } };
  const match = startMatch(teamFor(fixture.homeTeamId), teamFor(fixture.awayTeamId), {
    homeTactics: home ? tactics : undefined, awayTactics: home ? undefined : tactics,
    competitionRulesId: competition.id, neutralVenue: fixture.neutralVenue, engineVersion: LATEST_POSSESSION_ENGINE,
    rng: createSeededRng(fixtureSeed(career, fixture.id)),
  });
  return { ...career, halftime: { fixtureId: fixture.id, drill, role, match } };
}

export function finishSoloFixture(career: SoloCareer, role: OffensiveRole): SoloCareer {
  if (!career.halftime) return career;
  const { match, fixtureId, drill } = career.halftime;
  const rookieId = 'solo-' + career.id;
  const home = match.home.team.id === career.clubId;
  const side = home ? 'home' : 'away';
  const tactics = { ...match[side].tactics, playerRoles: { ...match[side].tactics.playerRoles, [rookieId]: role } };
  const adjusted = { ...match, [side]: { ...match[side], tactics } };
  const result = finishMatch(adjusted, createSeededRng(fixtureSeed(career, fixtureId + '/second-half')));
  const line = (home ? result.homeBoxScore : result.awayBoxScore)?.find(entry => entry.playerId === rookieId);
  const game = { fixtureId, drill, role, homeScore: result.homeScore, awayScore: result.awayScore,
    minutes: line?.minutes ?? 0, points: line?.points ?? 0, rebounds: line?.rebounds ?? 0, assists: line?.assists ?? 0 };
  return { ...career, halftime: undefined, games: [...career.games, game] };
}

export const soloSavePrefix = 'hardwood-solo-v1:';
export function listSoloCareers(): SoloCareer[] {
  const careers: SoloCareer[] = [];
  for (const key of Object.keys(localStorage).filter(k => k.startsWith(soloSavePrefix)).sort().reverse()) {
    try {
      const c = JSON.parse(localStorage.getItem(key)!) as SoloCareer;
      if (c?.version !== 1 || key !== soloSavePrefix + c.id || !Object.hasOwn(competitions, c.league)
        || !competitions[c.league].teams.some(t => t.id === c.clubId) || !soloPositions.includes(c.position)
        || typeof c.name !== 'string' || !Number.isInteger(c.seed) || !/^\d{1,2}$/.test(c.number)
        || !Number.isInteger(c.face) || c.face < 0 || c.face >= 6 || !Array.isArray(c.games)) continue;
      if (c.history !== undefined && !Array.isArray(c.history)) continue;
      const validSeason = (entry: SoloSeason, year: number, complete: boolean) => {
        if (!Object.hasOwn(competitions, entry.league) || !competitions[entry.league].teams.some(t => t.id === entry.clubId)
          || !Array.isArray(entry.games)) return false;
        const fixtures = seasonClubFixtures(entry, year);
        return (!complete || entry.games.length === fixtures.length) && entry.games.length <= fixtures.length
          && entry.games.every((g, i) => g.fixtureId === fixtures[i].id && soloDrills.includes(g.drill)
            && [g.minutes, g.points, g.rebounds, g.assists, g.homeScore, g.awayScore].every(Number.isFinite));
      };
      if (!validSeason(c, soloSeasonNumber(c), false) || (c.history && !c.history.every((entry, i) => validSeason(entry, i + 1, true)))) continue;
      const schedule = soloFixtures(c);
      if (c.halftime && (c.halftime.fixtureId !== schedule[c.games.length]?.id || !c.halftime.match?.firstHalf
        || !soloDrills.includes(c.halftime.drill) || !c.halftime.match.home?.team || !c.halftime.match.away?.team)) continue;
      careers.push(c);
    } catch { /* A damaged slot does not hide the other players. */ }
  }
  return careers;
}

export function saveSoloCareer(next: SoloCareer, previous?: SoloCareer) {
  const key = soloSavePrefix + next.id;
  const prior = localStorage.getItem(key);
  if (prior !== (previous ? JSON.stringify(previous) : null)) throw new Error('This player was updated elsewhere. Reopen the career to continue.');
  localStorage.setItem(key, JSON.stringify(next));
}
