import { recordedCourt } from '../game/replayArchive';
import { captureCameras, historicalCameraCapture } from '../game/broadcastEquipment';
import { reportClub } from '../game/matchPresentation';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import type { CourtGame } from './TacticalCourt';

export function savedCourtGame(result: SimulatedGameResult, teams: readonly Team[]): CourtGame | undefined {
  const court = recordedCourt(result);
  if (!court) return;
  const { game, frames, lines } = court;
  const home = teams.find(t => t.id === game.homeTeamId);
  const away = teams.find(t => t.id === game.awayTeamId);
  if (!home || !away) return;
  return {
    frames, lines, home:reportClub(home,game.presentation,'home'), away:reportClub(away,game.presentation,'away'),
    kits:game.kits, neutral:game.neutralVenue, grade:game.presentation?.grade, fittings:game.presentation?.fittings, cameraCapture:game.neutralVenue?captureCameras():historicalCameraCapture(game.presentation?.grade,game.presentation?.fittings?.cameras,game.presentation?.cameraCapture), rules:game.competitionRulesId, box:[...(game.homeBoxScore ?? []), ...(game.awayBoxScore ?? [])],
  };
}
