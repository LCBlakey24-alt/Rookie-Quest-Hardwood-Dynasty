import type { CourtFrame } from './courtTape';
import type { SimulatedGameResult } from './simulateGame';
import { recordedCourt } from './replayArchive';
import { regulationPeriods } from './competitionRules';

export type SocialClipSource = 'club' | 'fan';
export type SocialHighlight = {
  id: string;
  source: SocialClipSource;
  result: SimulatedGameResult;
  frameIndex: number;
  playerName: string;
  headline: string;
  homeScore: number;
  awayScore: number;
};

const momentName = (frame: CourtFrame) => {
  const { action } = frame;
  if (action.kind === 'make') return action.points === 3 ? 'Three-pointer' : action.finish?.toLowerCase().includes('dunk') ? 'Dunk' : 'Basket';
  if (action.kind === 'block') return 'Block';
  if (action.kind === 'steal') return 'Steal';
  return undefined;
};

function weight(frame: CourtFrame, rules: SimulatedGameResult['competitionRulesId']) {
  const { action } = frame;
  const margin = action.side === 'home' ? frame.homeScore - frame.awayScore : frame.awayScore - frame.homeScore;
  const late = frame.period >= regulationPeriods(rules) - 1 && frame.beat !== undefined && frame.beat.to <= 120;
  const clutch = late && Math.min(Math.abs(margin), Math.abs(margin - (action.points ?? 0))) <= 5;
  return (clutch ? 10 : 0) + (action.kind === 'block' ? 5 : action.kind === 'steal' ? 4 : action.finish?.toLowerCase().includes('dunk') ? 5 : action.points === 3 ? 3 : 1);
}

/** A small season-local selection of verified court events. Never derives footage from a box score or sampled news. */
export function socialHighlights(games: readonly SimulatedGameResult[], teamId: string, source: SocialClipSource, season: number): SocialHighlight[] {
  const clips: SocialHighlight[] = [];
  const recent = games.filter(game => game.homeTeamId === teamId || game.awayTeamId === teamId).slice(-3).reverse();
  for (const result of recent) {
    // The caller supplies this season's settled games; reject cross-season archived packets.
    if (result.recording && result.recording.season !== season) continue;
    const tape = recordedCourt(result);
    if (!tape) continue;
    const side = result.homeTeamId === teamId ? 'home' : 'away';
    const candidates = tape.frames.filter(frame => momentName(frame)
      && (source === 'fan' || frame.action.side === side))
      .map(frame => ({
        frame,
        row: (frame.action.side === 'home' ? tape.game.homeBoxScore : tape.game.awayBoxScore)
          ?.find(row => row.playerId === frame.action.playerId)
      }))
      .filter(candidate => !!candidate.row?.playerName.trim())
      .sort((a,b) => weight(b.frame, result.competitionRulesId) - weight(a.frame, result.competitionRulesId)
        || b.frame.index - a.frame.index);
    const selected = candidates[0];
    if (!selected?.row) continue;
    const { frame, row } = selected;
    const headline = momentName(frame)! + ' · ' + row.playerName;
    const id = [season, result.fixtureId ?? '', result.homeTeamId, result.awayTeamId, result.homeScore, result.awayScore, source, frame.index].join(':');
    if (!clips.some(clip => clip.id === id)) clips.push({ id, source, result, frameIndex: frame.index,
      playerName: row.playerName, headline, homeScore: frame.homeScore, awayScore: frame.awayScore });
  }
  return clips;
}
