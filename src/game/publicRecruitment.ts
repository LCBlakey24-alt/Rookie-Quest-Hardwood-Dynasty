import type { ArchivedPlayerStint, SeasonResultArchive } from '../types/careerSave';
import { appearedInBoxScore } from './boxScoreAppearance';
import { shotZones } from './playerSkills';
import { isPlayInGame } from './competitionRules';
import type { SimulatedGameResult } from './simulateGame';

export type PublicRecruitmentGames = {
  season: number;
  league: SimulatedGameResult[];
  playoffs: SimulatedGameResult[];
  playIn?: SimulatedGameResult[];
};

const phases = ['league', 'playIn', 'playoffs'] as const;
export type PublicRecruitmentLine = ArchivedPlayerStint & { season: number; phase: typeof phases[number] };
export const publicPhaseLabels = { league: 'League', playIn: 'Play-in', playoffs: 'Playoffs' };

/** Historical scoreboards and top-performer snippets are not evidence of appearances. */
export function publicBoxScoreStints(games: SimulatedGameResult[], ids: ReadonlySet<string>, excludeClub?: string) {
  const totals = new Map<string, ArchivedPlayerStint>();
  const fixtures = new Set<string>();
  for (const game of games) {
    if (game.fixtureId && fixtures.has(game.fixtureId)) continue;
    if (game.fixtureId) fixtures.add(game.fixtureId);
    for (const [clubId, box] of [[game.homeTeamId, game.homeBoxScore], [game.awayTeamId, game.awayBoxScore]] as const) {
      if (clubId === excludeClub) continue;
      const appeared = new Set<string>();
      for (const row of box ?? []) {
        if (row.teamId !== clubId || !ids.has(row.playerId) || appeared.has(row.playerId) || !appearedInBoxScore(row)
          || ![row.minutes, row.points, row.rebounds, row.assists].every((value) => Number.isFinite(value) && value >= 0)) continue;
        appeared.add(row.playerId);
        const key = `${clubId}:${row.playerId}`;
        const total = totals.get(key) ?? { teamId: clubId, playerId: row.playerId, clubName: row.teamName || clubId,
          games: 0, minutes: 0, points: 0, assists: 0, rebounds: 0 };
        total.games++; total.minutes += row.minutes; total.points += row.points;
        total.assists += row.assists; total.rebounds += row.rebounds;
        const zones = row.shooting?.zones;
        if (zones && shotZones.every(key => {
          const pair = zones[key];
          return Array.isArray(pair) && pair.length === 2 && pair.every(v => Number.isInteger(v) && v >= 0) && pair[0] <= pair[1];
        })) {
          const sample = total.shootingSample ?? { games: 0, made: 0, attempts: 0, threesMade: 0, threes: 0 };
          for (const key of shotZones) {
            sample.made += zones[key][0]; sample.attempts += zones[key][1];
          }
          sample.threesMade += zones.corner[0] + zones.above[0];
          sample.threes += zones.corner[1] + zones.above[1];
          sample.games++;
          total.shootingSample = sample;
        }
        totals.set(key, total);
      }
    }
  }
  return [...totals.values()];
}

export function publicRecruitmentIndex(archives: SeasonResultArchive[], ids: ReadonlySet<string>, current?: PublicRecruitmentGames) {
  const stints = new Map<string, PublicRecruitmentLine>();
  const record = (season: number, phase: PublicRecruitmentLine['phase'], row: ArchivedPlayerStint) => {
    if (!row || !ids.has(row.playerId) || !Number.isInteger(row.games) || row.games <= 0
      || ![row.minutes, row.points, row.rebounds, row.assists].every((value) => Number.isFinite(value) && value >= 0)) return;
    stints.set(`${season}:${phase}:${row.teamId}:${row.playerId}`, { ...row, season, phase });
  };
  for (const archive of archives) for (const phase of phases) {
    for (const row of archive.publicFreeAgentPlayers?.[phase] ?? []) record(archive.seasonNumber, phase, row);
    for (const row of archive.otherTradeStints?.[phase] ?? []) record(archive.seasonNumber, phase, row);
    for (const row of archive.managedClubPlayers?.[phase] ?? []) {
      record(archive.seasonNumber, phase, { ...row, clubName: 'Managed club' });
    }
  }
  if (current) {
    const playIn = current.playIn ?? current.playoffs.filter(isPlayInGame);
    const playoffs = current.playIn ? current.playoffs : current.playoffs.filter((game) => !isPlayInGame(game));
    for (const phase of phases) {
      for (const row of publicBoxScoreStints(phase === 'league' ? current.league : phase === 'playIn' ? playIn : playoffs, ids)) {
        record(current.season, phase, row);
      }
    }
  }
  const result: Record<string, PublicRecruitmentLine[]> = Object.create(null);
  for (const line of [...stints.values()].sort((a, b) => b.season - a.season || phases.indexOf(a.phase) - phases.indexOf(b.phase) || b.games - a.games)) {
    (result[line.playerId] ??= []).push(line);
  }
  return result;
}
