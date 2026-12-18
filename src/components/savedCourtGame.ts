import { courtFrames } from '../game/courtTape';
import { reportClub } from '../game/matchPresentation';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import type { CourtGame } from './TacticalCourt';

export function savedCourtGame(game: SimulatedGameResult, teams: readonly Team[]): CourtGame | undefined {
  const replay = game.liveReplay;
  if (!replay) return;
  const frames = courtFrames(replay.court,replay.lines);
  const home = teams.find(t => t.id === game.homeTeamId);
  const away = teams.find(t => t.id === game.awayTeamId);
  const final = frames.at(-1);
  if (!home || !away || !final || final.homeScore !== game.homeScore || final.awayScore !== game.awayScore) return;
  return {
    frames, lines:replay.lines, home:reportClub(home,game.presentation,'home'), away:reportClub(away,game.presentation,'away'),
    kits:game.kits, neutral:game.neutralVenue, rules:game.competitionRulesId, box:[...(game.homeBoxScore ?? []), ...(game.awayBoxScore ?? [])],
  };
}
