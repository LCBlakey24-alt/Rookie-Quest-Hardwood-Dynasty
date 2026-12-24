import type { Fixture } from '../types/basketball';
import type { SoloSeason } from './soloCareer';

export type FormStat = 'points' | 'rebounds' | 'assists' | 'minutes';

// Solo saves validate the completed games against the fixture order. Exclude
// any game at halftime and start a fresh comparison each time a player signs.
export function soloForm({ clubId, games }: SoloSeason, fixtures: Fixture[], stat: FormStat) {
  if (!games.length) return null;
  const first = Math.max(0, games.length - 5);
  const recent = games.slice(first);
  const results = recent.map((game, index) => {
    const fixture = fixtures[first + index];
    const home = fixture.homeTeamId === clubId;
    const ours = home ? game.homeScore : game.awayScore;
    const theirs = home ? game.awayScore : game.homeScore;
    return { game, ours, theirs, won: ours > theirs, opponentId: home ? fixture.awayTeamId : fixture.homeTeamId };
  });
  // Compare the values as displayed, avoiding differences such as +0.0.
  const average = (sample: SoloSeason['games']) =>
    Number((sample.reduce((sum, game) => sum + game[stat], 0) / sample.length).toFixed(1));
  const seasonAverage = average(games);
  const recentAverage = average(recent);
  return {
    results, seasonAverage, recentAverage,
    difference: first ? Number((recentAverage - seasonAverage).toFixed(1)) : null,
    scale: Math.max(1, seasonAverage, ...recent.map(game => game[stat])),
  };
}
