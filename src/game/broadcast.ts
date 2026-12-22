import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';

type Split = { label: string; homeScore: number; awayScore: number };
export type Margin = { label: string; lead: number };

/** A lead at each recorded boundary. During playback only pass completed periods and the exposed scoreboard. */
export function margins(completed: Split[], current?: { label: string; home: number; away: number }) {
  let lead = 0;
  const points: Margin[] = completed.map(split => {
    lead += split.homeScore - split.awayScore;
    return { label: split.label, lead };
  });
  if (current) points.push({ label: current.label, lead: current.home - current.away });
  return points;
}

const total = (p: PlayerBoxScore) => p.points + p.rebounds + p.assists;

export function gameStar(game: SimulatedGameResult) {
  const box = game.homeTeamId === game.winnerTeamId ? game.homeBoxScore : game.awayBoxScore;
  // Stable box order breaks exact ties. Never reconstruct a full box from a shortlist.
  return box?.filter(p => p.teamId === game.winnerTeamId && total(p) > 0)
    .sort((a,b) => total(b) - total(a) || b.points - a.points || b.assists - a.assists)[0];
}

export function intervalRead(home: number, away: number, homeManaged: boolean) {
  const edge = homeManaged ? home - away : away - home;
  if (!edge) return 'Level at the break. Check foul trouble before you set the next rotation.';
  if (edge < 0) return `Down ${-edge}. A faster pace can give you more chances to close the gap, but opens the floor for both teams.`;
  return `Up ${edge}. A slower pace can limit possessions for both sides. Check your rotation before protecting the lead.`;
}

export const pressLines = {
  team: 'The players deserve the credit. Everyone had a job and they delivered.',
  work: 'We’ll watch the film together. There’s still plenty for us to sharpen.',
  own: 'I set the plan and I’ll take responsibility. We have to give our players better options.',
  focus: 'We’ll take a breath tonight and get back to work together tomorrow.',
};
export type PressLine = keyof typeof pressLines;
export function pressOptions(won: boolean): PressLine[] {
  return [won ? 'team' : 'own', 'work', 'focus'];
}
export function pressQuote(game: SimulatedGameResult, teamId: string) {
  const reply = game.pressReply;
  return reply && reply.teamId === teamId && pressOptions(game.winnerTeamId === teamId).includes(reply.line)
    ? (typeof reply.quote === 'string' && reply.quote.trim() && reply.quote.length <= 300 ? reply.quote : pressLines[reply.line])
    : undefined;
}
export function onRecord(game: SimulatedGameResult, teamId: string, line: PressLine) {
  if ((game.pressReply && pressQuote(game, game.pressReply.teamId)) || ![game.homeTeamId,game.awayTeamId].includes(teamId)
    || !pressOptions(game.winnerTeamId === teamId).includes(line)) return game;
  return { ...game, pressReply: { teamId, line } };
}
