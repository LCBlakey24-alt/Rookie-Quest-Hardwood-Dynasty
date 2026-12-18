import { isPlayInGame, seededDrawKey } from './competitionRules';
import { courtFrames } from './courtTape';
import { discardOlderLiveReplay } from './liveCoaching';
import { compressText, decompressText } from './savePacking';
import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';

// This limit is in addition to the current season. Optional film must never
// displace the permanent result archive or require unpacking a whole career.
export const REPLAY_ARCHIVE_LIMIT = 120;
const archiveLimit = 3 * 1024 * 1024;
const packedLimit = 256 * 1024;
const decodedLimit = 1024 * 1024;

export type PackedRecording = { version: 1; season: number; data: string; check: number };
export type ArchivedRecording = {
  season: number;
  phase: 'Regular season' | 'Play-In' | 'Playoffs';
  game: SimulatedGameResult;
};

const validId = (id: string) => typeof id === 'string' && id.trim().length > 0;
const score = (value: number) => Number.isSafeInteger(value) && value >= 0;

function validPeriods(rows: SimulatedGameResult['quarterScores']) {
  return rows === undefined || (Array.isArray(rows) && rows.every(row => row && score(row.homeScore) && score(row.awayScore)));
}

function validResult(game: SimulatedGameResult) {
  return validId(game.homeTeamId) && validId(game.awayTeamId) && game.homeTeamId !== game.awayTeamId &&
    (game.fixtureId === undefined || validId(game.fixtureId)) &&
    validPeriods(game.quarterScores) && validPeriods(game.overtimePeriods) &&
    score(game.homeScore) && score(game.awayScore) && game.homeScore !== game.awayScore &&
    game.winnerTeamId === (game.homeScore > game.awayScore ? game.homeTeamId : game.awayTeamId);
}

function validPacket(packet?: PackedRecording): packet is PackedRecording {
  return packet?.version === 1 && Number.isSafeInteger(packet.season) && packet.season > 0 &&
    typeof packet.data === 'string' && packet.data.length > 0 && packet.data.length <= packedLimit &&
    Number.isSafeInteger(packet.check);
}

// Detect corruption and recordings attached to the wrong result, including
// repeated matchups and seasons. Some legacy fixtures have no fixture ID.
function checksum(game: SimulatedGameResult, season: number, data: string) {
  return seededDrawKey(JSON.stringify([season, game.fixtureId, game.homeTeamId, game.awayTeamId,
    game.homeScore, game.awayScore, game.winnerTeamId, game.competitionRulesId, game.neutralVenue,
    game.quarterScores, game.overtimePeriods, game.kits]), data);
}

/** Cheap library filter. Only decode a recording when it is actually opened. */
export function hasRecording(game: SimulatedGameResult) {
  return !!game.liveReplay?.court || (validPacket(game.recording) && validResult(game));
}

// The same two clubs can play the same fixture ID again next season. Keep
// the match report even when its optional film belongs to a different season.
export function restoreSeasonResults(results: SimulatedGameResult[], season: number) {
  for (const game of results) {
    if (game?.recording !== undefined && (!validPacket(game.recording) || game.recording.season !== season ||
      game.liveReplay || !validResult(game))) delete game.recording;
  }
  return results;
}

function roster(box: PlayerBoxScore[], id: string, points: number) {
  if (!Array.isArray(box) || box.some(p => p?.teamId !== id || !validId(p.playerId) || !score(p.points) ||
    typeof p.playerName !== 'string') || box.reduce((total, p) => total + p.points, 0) !== points) return;
  return new Set(box.map(p => p.playerId));
}

function usableFrames(game: SimulatedGameResult) {
  const replay = game.liveReplay;
  if (!replay || !Array.isArray(replay.lines) || !replay.lines.every(line => typeof line === 'string')) return;
  if (game.winnerTeamId !== undefined && !validResult(game)) return;
  const frames = courtFrames(replay.court, replay.lines);
  const last = frames.at(-1);
  if (!last || last.homeScore !== game.homeScore || last.awayScore !== game.awayScore) return;
  if (replay.periods !== undefined && (!Number.isSafeInteger(replay.periods) || last.period >= replay.periods)) return;
  // Legacy clips could lack a box. New recordings must match both original
  // rosters, even if a player has since transferred to the opposing club.
  if (game.homeBoxScore || game.awayBoxScore || game.recording) {
    const home = roster(game.homeBoxScore ?? [], game.homeTeamId, game.homeScore);
    const away = roster(game.awayBoxScore ?? [], game.awayTeamId, game.awayScore);
    if (!home || !away || frames.some(frame =>
      frame.home.some(id => !home.has(id)) || frame.away.some(id => !away.has(id)))) return;
  }
  return frames;
}

export function recordedCourt(game: SimulatedGameResult) {
  try {
    if (!game.liveReplay) {
      const packet = game.recording;
      if (!validPacket(packet) || !validResult(game) || checksum(game, packet.season, packet.data) !== packet.check) return;
      const { liveReplay, homeBoxScore, awayBoxScore, topPerformers } = JSON.parse(decompressText(packet.data, decodedLimit));
      if (!Array.isArray(topPerformers)) return;
      game = { ...game, liveReplay, homeBoxScore, awayBoxScore, topPerformers };
    }
    const frames = usableFrames(game);
    if (frames && game.liveReplay) return { game, frames, lines: game.liveReplay.lines };
  } catch {
    // Damaged or unsupported optional film should not prevent reading a report.
    return;
  }
}

export function readRecording(game: SimulatedGameResult) {
  return recordedCourt(game)?.game;
}

/** One-time compaction when a more recent live match replaces the raw feed. */
export function compactRecording(game: SimulatedGameResult, season: number): SimulatedGameResult {
  if (!game.liveReplay) return game;
  const summary = discardOlderLiveReplay(game);
  try {
    if (!game.homeBoxScore || !game.awayBoxScore || !usableFrames(game)) return summary;
    const { liveReplay, homeBoxScore, awayBoxScore, topPerformers } = game;
    const data = compressText(JSON.stringify({ liveReplay, homeBoxScore, awayBoxScore, topPerformers }), decodedLimit, 6);
    if (data.length > packedLimit) return summary;
    return { ...summary, recording: { version: 1, season, data, check: checksum(game, season, data) } };
  } catch {
    return summary;
  }
}

// Retain only public match details. Full box scores are in the packet alongside
// the original events, not repeated as uncompressed season history.
function archiveGame(game: SimulatedGameResult): SimulatedGameResult {
  const { homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId, fixtureId, neutralVenue, competitionRulesId,
    kits, presentation, quarterScores, overtimePeriods, matchupLabel, summary, recording } = game;
  return { homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId, fixtureId, neutralVenue, competitionRulesId,
    kits, presentation, quarterScores, overtimePeriods, matchupLabel, summary, recording, topPerformers: [] };
}

export function normaliseRecordingArchive(value: unknown, currentSeason: number): ArchivedRecording[] {
  if (!Array.isArray(value)) return [];
  const archive: ArchivedRecording[] = [];
  let bytes = 0;
  for (const row of value) {
    if (!row || !['Regular season', 'Play-In', 'Playoffs'].includes(row.phase) ||
      !validPacket(row.game?.recording) || row.game.recording.season !== row.season ||
      row.season >= currentSeason || !validResult(row.game)) continue;
    bytes += row.game.recording.data.length;
    if (bytes > archiveLimit) break;
    archive.push({ season: row.season, phase: row.phase, game: archiveGame(row.game) });
    if (archive.length >= REPLAY_ARCHIVE_LIMIT) break;
  }
  return archive;
}

export function seasonRecordings(season: number, regular: SimulatedGameResult[], postseason: SimulatedGameResult[]): ArchivedRecording[] {
  const rows: ArchivedRecording[] = [];
  for (const game of regular) {
    if (hasRecording(game)) rows.push({ season, phase: 'Regular season', game });
  }
  for (const game of postseason) {
    if (hasRecording(game)) rows.push({ season, phase: isPlayInGame(game) ? 'Play-In' : 'Playoffs', game });
  }
  return rows.reverse();
}

export function archiveRecordings(season: number, regular: SimulatedGameResult[], postseason: SimulatedGameResult[],
  previous: ArchivedRecording[] = []) {
  const rows = seasonRecordings(season, regular, postseason)
    .map(row => ({ ...row, game: compactRecording(row.game, season) }));
  return normaliseRecordingArchive([...rows, ...previous], season + 1);
}
