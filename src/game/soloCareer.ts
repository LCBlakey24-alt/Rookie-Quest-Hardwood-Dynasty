import { competitions, fixturesForLeague, type LeagueKey } from '../data/competitions';
import type { Player, Position, Team } from '../types/basketball';
import { seededDrawKey } from './competitionRules';
import { defaultTactics } from './tactics';
import { playerSkills, type OffensiveRole } from './playerSkills';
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
export type SoloCareer = { version: 1; id: string; seed: number; name: string; league: LeagueKey; clubId: string;
  position: Position; number: string; face: number; games: SoloGame[];
  halftime?: { fixtureId: string; drill: SoloDrill; role: OffensiveRole; match: MatchAtBreak } };

export function soloFixtures(career: SoloCareer) {
  return fixturesForLeague(career.league, 1).filter(g => g.homeTeamId === career.clubId || g.awayTeamId === career.clubId);
}

export function soloPlayer(career: SoloCareer, practice?: SoloDrill): Player {
  const player: Player = { id: 'solo-' + career.id, name: career.name, age: 19, position: career.position,
    archetype: archetypes[career.position], overall: Math.min(83, 66 + Math.floor(career.games.length / 4)),
    potential: 88, role: 'Rotation', morale: 75, form: 70, plannedMinutes: Math.min(28, 14 + Math.floor(career.games.length / 2)) };
  const skills = playerSkills(player);
  for (const game of career.games) skills[game.drill] = Math.min(99, skills[game.drill] + 1);
  if (practice) skills[practice] = Math.min(99, skills[practice] + 1);
  return { ...player, skills };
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
    rng: createSeededRng(seededDrawKey(String(career.seed), fixture.id)),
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
  const result = finishMatch(adjusted, createSeededRng(seededDrawKey(career.seed, fixtureId + '/second-half')));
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
      const schedule = soloFixtures(c);
      if (!c.games.every((g, i) => g.fixtureId === schedule[i]?.id && soloDrills.includes(g.drill)
        && [g.minutes, g.points, g.rebounds, g.assists, g.homeScore, g.awayScore].every(Number.isFinite))) continue;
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
