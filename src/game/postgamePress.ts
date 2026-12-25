import { privatePlayerContactAllowed } from './youthContactPolicy';
import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';
import { onRecord, pressLines, pressOptions, type PressLine } from './broadcast';
import { appearedInBoxScore } from './boxScoreAppearance';
import { seededDrawKey } from './competitionRules';
import type { ClubBook } from './clubStory';

export const mediaProfiles = [
  { label: 'Team first', clue: 'Wants the players doing the quiet work to get credit too.' },
  { label: 'Film student', clue: 'Likes an honest breakdown of what the team can improve.' },
  { label: 'Private', clue: 'Prefers personal feedback away from the cameras.' },
  { label: 'Big stage', clue: 'Responds to public backing, especially after a tough result.' },
] as const;
export function mediaProfile(id: string) {
  return mediaProfiles[seededDrawKey('press-profile', id) % mediaProfiles.length];
}

export type PressNote = {
  id: string; season: number; game: number; clubId: string; opponent: string; score: string;
  question: string; quote: string;
  reaction?: { playerId: string; playerName: string; change: number; message: string; adultContactVerified?:true };
};
export function pressNotes(history: CareerHistory): PressNote[] {
  const archive = history.gmCommunications?.press;
  if (archive?.version !== 1 || !Array.isArray(archive.notes)) return [];
  return archive.notes.filter(n => n && typeof n.id === 'string' && Number.isSafeInteger(n.season)
    && Number.isSafeInteger(n.game) && [n.clubId, n.opponent, n.score, n.question, n.quote].every(v => typeof v === 'string')
    && (!n.reaction || (Number.isFinite(n.reaction.change)
      && [n.reaction.playerId, n.reaction.playerName, n.reaction.message].every(v => typeof v === 'string')))).slice(0, 24);
}

const contribution = (p: PlayerBoxScore) => p.points + p.rebounds + p.assists;
export function pressPlayer(game: SimulatedGameResult, team: Team) {
  const box = game.homeTeamId === team.id ? game.homeBoxScore : game.awayTeamId === team.id ? game.awayBoxScore : undefined;
  return box?.filter(p => p.teamId === team.id && appearedInBoxScore(p) && contribution(p) > 0)
    .sort((a, b) => contribution(b) - contribution(a) || b.points - a.points)[0];
}

type Angle = 'team' | 'film' | 'player';
function response(playerId: string, angle: Angle) {
  const reactions = {
    'Team first': {
      team: [2, 'Thanks for talking about the whole group. The guys who set those screens heard you.'],
      film: [0, 'I’ll bring the guys in early so we can run through those clips together.'],
      player: [-1, 'Appreciate it, but I had a lot of help out there. Give the others a shout next time?'],
    },
    'Film student': {
      team: [0, 'Heard the interview. Can we still watch a couple of possessions tomorrow?'],
      film: [2, 'Exactly what I was thinking. I’ve got two plays marked to watch with you.'],
      player: [1, 'Thanks for the backing. I’ll go through the tape and see what I can repeat.'],
    },
    Private: {
      team: [2, 'Thanks for keeping the focus on the group. I’d rather talk one to one.'],
      film: [1, 'I’d like that. Easier to talk through it with the film in front of us.'],
      player: [-2, 'I know you meant well. Can we keep my feedback in the room next time?'],
    },
    'Big stage': {
      team: [0, 'Glad the team got a mention. I’m ready for more responsibility too.'],
      film: [0, 'I’ll see you in the film room. I want to be trusted with the big possessions.'],
      player: [2, 'Just saw the interview. Hearing you back me like that means a lot.'],
    },
  } as const;
  return reactions[mediaProfile(playerId).label][angle];
}

function statLine(player: PlayerBoxScore) {
  const stats = [
    { value: player.points, unit: 'point' },
    { value: player.assists, unit: 'assist' },
    { value: player.rebounds, unit: 'rebound' },
  ];
  const doubles = stats.filter(s => s.value >= 10);
  if (doubles.length === 3) return 'a triple-double';
  const headline = doubles.length ? doubles : [stats.reduce((a, b) => a.value >= b.value ? a : b)];
  return headline.map(({ value, unit }) => `${value} ${unit}${value === 1 ? '' : 's'}`).join(' and ');
}

export function pressBrief(game: SimulatedGameResult, team: Team, opponent: Team, book: ClubBook) {
  const player = pressPlayer(game, team);
  const won = game.winnerTeamId === team.id;
  const series = book.against(opponent);
  const previous = series.games.at(-2);
  const home = game.homeTeamId === team.id;
  const scored = home ? game.homeScore : game.awayScore;
  const allowed = home ? game.awayScore : game.homeScore;
  const margin = Math.abs(scored - allowed);
  const result = won ? 'win' : 'loss';
  const subject = player?.playerName;
  const line = player && statLine(player);
  const question = previous && previous.won !== won
    ? `A different result against ${opponent.name} this time. What changed since that ${previous.scored}–${previous.conceded} game?`
    : margin <= 3 ? `Just ${margin === 1 ? 'one point' : margin + ' points'} in it. What do you take from a finish that tight?`
    : won && book.streak >= 3 ? `That’s ${book.streak} wins in a row. What’s keeping this group together?`
    : player ? `${subject} finished with ${line}. How do you rate that performance after today’s ${margin}-point ${result}?`
    : `What’s your message after this ${margin}-point ${result} against ${opponent.name}?`;
  const angles: Record<PressLine, Angle> = { team: 'team', own: 'team', work: 'film', focus: 'player' };
  const film = previous && allowed !== previous.conceded
    ? allowed < previous.conceded
      ? `We held them to ${allowed} after giving up ${previous.conceded} last time. I want to show the group what worked on defence.`
      : `They scored ${allowed - previous.conceded} more than last time. I want to go through our defensive coverage with the group.`
    : won ? 'I want us to study the possessions we controlled. That’s what we need to repeat.'
      : `We gave up ${allowed} points. We’ll sit down together and review the defensive film.`;
  const quotes: Record<PressLine, string> = {
    team: previous && !previous.won ? 'We learned from the last meeting. Every player gave us something different tonight.'
      : margin <= 3 ? 'Everyone had a job in that finish. I’d give the whole group credit for staying together.'
      : pressLines.team,
    own: margin <= 3 ? 'I’ll take responsibility for the plan down the stretch. We have to give the group better options.' : pressLines.own,
    work: film,
    focus: player ? `${subject} gave us ${line}. ${won ? 'That deserves the spotlight tonight.' : 'I want everyone to know I back that effort.'}` : pressLines.focus,
  };
  return { player, question, score: scored + '–' + allowed, series,
    answers: pressOptions(won).map(line => ({ line, angle: angles[line], text: quotes[line] })) };
}

// One answer per completed club game. The immutable result holds the public
// quote. Only the manager's private phone retains recent player reactions.
export function takeQuestion(history: CareerHistory, season: number, team: Team, opponent: Team,
  game: SimulatedGameResult, book: ClubBook, line: PressLine) {
  if (!(game.homeTeamId === team.id && game.awayTeamId === opponent.id)
    && !(game.homeTeamId === opponent.id && game.awayTeamId === team.id)) return;
  const gameNumber = book.meetings.filter(m => m.season === season).length;
  const id = `club-tv-${team.id}-${season}-${gameNumber}`;
  const notes = pressNotes(history);
  const last = book.meetings.at(-1);
  const brief = pressBrief(game, team, opponent, book);
  const answer = brief.answers.find(a => a.line === line);
  if (!answer || !last || !gameNumber || last.opponent !== opponent.id || last.season !== season
    || brief.score !== last.scored + '–' + last.conceded || notes.some(n => n.id === id)) return;
  const recorded = onRecord(game, team.id, line);
  if (recorded === game || !recorded.pressReply) return;
  const { player } = brief;
  const comm = history.gmCommunications;
  const note: PressNote = { id, season, game: gameNumber, clubId: team.id, opponent: opponent.name,
    score: brief.score, question: brief.question, quote: answer.text };
  let trust = comm?.trust;
  if (player && team.roster.some(p => p.id === player.playerId && p.name === player.playerName && privatePlayerContactAllowed(p))) {
    const { playerId, playerName } = player;
    const [delta, message] = response(playerId, answer.angle);
    const old = trust?.[playerId];
    const before = Number.isFinite(old) ? old! : 0;
    const value = Math.max(-30, Math.min(30, before + delta));
    note.reaction = { playerId, playerName, message, adultContactVerified:true, change: value - before };
    trust = { ...trust, [playerId]: value };
  }
  const next: CareerHistory = { ...history, gmCommunications: { ...comm, trust,
    press: { version: 1, notes: [note, ...notes.slice(0, 23)] } } };
  return { history: next, game: { ...recorded, pressReply: { ...recorded.pressReply, quote: answer.text } } };
}
