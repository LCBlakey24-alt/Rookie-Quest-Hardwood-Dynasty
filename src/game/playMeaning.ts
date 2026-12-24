import { courtPlan, parts, playSummary, usablePlay, type Answer, type RecordedPlay } from './courtActions';
import { isNABLRules, regulationPeriods, type CompetitionRulesId } from './competitionRules';
import { foulOn, isPause, type CourtAction, type CourtFrame } from './courtTape';

// What a finished play was, and why it counted, in a manager's words. It reads the recorded plays up to this one and nothing
// after it, so it can never give a result away, and it adds no facts of its own. The hints name only things a manager can
// change during a match: the five on the floor, the defence, and the attacking and rebounding focus.

type Side = 'home' | 'away';
export type Meaning = {
  /** The play that was called, what the defence did about it and what was made of it. */
  call?: string;
  /** Why the manager should care. Most plays have none, and then nothing is said. */
  why?: string;
};
type About = { rules?: CompetitionRulesId; club: (side: Side) => string; nameOf: (id: string, side: Side) => string; /** The side the reader manages, if they do. */ mine?: Side };

const other = (side: Side): Side => side === 'home' ? 'away' : 'home';
/** Who had the ball. */
const attackOf = (a: CourtAction) => ['block', 'steal', 'foul'].includes(a.kind) || (a.kind === 'rebound' && !a.offensive) ? other(a.side) : a.side;
const taker = (a: CourtAction) => a.side === attackOf(a) ? a.playerId : a.secondaryId;
const tried = (a: CourtAction) => a.kind === 'make' || a.kind === 'miss' || a.kind === 'block';
/** Answers that are a pass. The one who threw it did them, and the rest were done by whoever took the shot. */
const passes = new Set<Answer>(['roll', 'pop', 'slip', 'swing', 'kick', 'shake', 'extra', 'dump', 'ahead', 'trailer']);
const nth = (n: number) => ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n] ?? n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

function callOf(action: CourtAction, play: RecordedPlay, surname: (id: string) => string) {
  const { name, look, answer, choice } = playSummary(play), plan = courtPlan(play.id), option = play.option === undefined ? undefined : plan.options[play.option];
  if (!option || !answer) return `${name}, ${action.kind === 'foul' ? 'stopped by a foul' : action.whistle ? 'ended by an offensive foul' : 'broken up before a shot'}.`;
  const who = (part: typeof parts[number]) => surname(play.five[parts.indexOf(part)]), doer = who(passes.has(option.id) ? option.from ?? option.by : option.by), reader = who(plan.reader);
  // Without knowing what the defence showed there is nothing to say about the choice.
  const did = !look || play.seen === undefined ? `${look ? look[0].toUpperCase() + look.slice(1) + '. ' : ''}${doer} ${answer}`
    : `${look[0].toUpperCase()}${look.slice(1)}. ${reader} ${play.seen ? 'read it' : 'did not see it'}${doer === reader ? '' : ','} and ${doer === reader ? '' : doer + ' '}${answer}`;
  return `${name}. ${did}.${choice === 'improvised' ? ' It was improvised.' : ''}`;
}

/** Every play so far with the score before it, or nothing if the recording has a gap and no count can be trusted. */
function history(frames: readonly CourtFrame[], position: number) {
  const rows: { frame: CourtFrame; lead: number; was: number }[] = [];
  let home = 0, away = 0;
  for (const frame of frames.slice(0, position + 1)) {
    const { action, homeScore, awayScore } = frame, points = action.points ?? 0, was = home - away;
    if (homeScore !== home + (action.side === 'home' ? points : 0) || awayScore !== away + (action.side === 'away' ? points : 0)) return;
    home = homeScore; away = awayScore;
    rows.push({ frame, lead: home - away, was });
  }
  return rows;
}

function whyOf(rows: NonNullable<ReturnType<typeof history>>, { rules, club, nameOf, mine }: About): string | undefined {
  const { frame: { action: a, period }, lead, was } = rows.at(-1)!, attack = attackOf(a), sign = attack === 'home' ? 1 : -1, after = lead * sign, before = was * sign, points = a.points ?? 0;
  const surname = (id: string, side: Side) => nameOf(id, side).trim().split(/\s+/).at(-1)!, us = club(attack), closing = period >= regulationPeriods(rules) - 1;
  const actions = rows.map(row => row.frame.action), advice = (mineToo: Side, text: string) => mine === mineToo ? ' ' + text : '';
  if (points) {
    // The worst it has been for them since they were last level or ahead.
    let worst = 0;
    for (let i = rows.length - 1; i >= 0 && rows[i].was * sign < 0; i--) worst = Math.max(worst, -rows[i].was * sign);
    if (before < 0 && after > 0) {
      if (worst >= 6) return `${us} are back in front after trailing by ${worst}.`;
      let changes = 0, ahead = 0;
      for (const row of rows) { const now = Math.sign(row.lead); if (now && ahead && now !== ahead) changes++; if (now) ahead = now; }
      if (closing) return `${us} take the lead. It has changed hands ${changes === 1 ? 'once' : changes === 2 ? 'twice' : changes + ' times'}.`;
    }
    if (before < 0 && after === 0 && (worst >= 6 || closing)) return worst >= 6 ? `Level again. ${us} had trailed by ${worst}.` : `${us} draw level.`;
    if (closing && before === 0 && after > 0) return `${us} break the tie.`;
    let run = 0;
    for (let i = actions.length - 1; i >= 0; i--) { const { points: scored = 0, side } = actions[i]; if (scored && side !== attack) break; run += scored; }
    if (run >= 8) return `${us} have scored the last ${run} points.${advice(other(attack), 'You can change the defence or the five on the floor.')}`;
    if (closing && before <= -6 && after >= -5 && after < 0) return `${us} are within ${-after}.`;
    const most = Math.max(0, ...rows.slice(0, -1).map(row => row.lead * sign));
    for (const mark of [20, 10]) if (after >= mark && most < mark) return `${us} lead by ${mark === 10 ? 'ten or more' : 'twenty or more'} for the first time.`;
  }
  // Breaks, second chances and presses come from how the last trip ended, so no focus calls for them.
  const { play } = a, called = play && !['fastBreak', 'putback', 'pressBreak'].includes(play.id), plays = play?.option === undefined || play.id === 'putback' ? [] : actions.filter(x => tried(x) && attackOf(x) === attack && x.play?.id === play.id && x.play.option !== undefined);
  if (play && plays.length >= 4 && tried(a)) {
    const made = plays.filter(x => x.kind === 'make').length, name = playSummary(play).name;
    if (a.kind === 'make' && made / plays.length >= .7) return `${name} has worked ${made} times out of ${plays.length} for ${us}.${a.defence ? advice(other(attack), `Your defence was ${a.defence}.`) : ''}`;
    if (a.kind !== 'make' && made / plays.length <= .2) return `${name} has given ${us} ${made ? 'one basket' : 'nothing'} from ${plays.length} shots.${called ? advice(attack, 'A different attacking focus calls other plays.') : ''}`;
  }
  const whistled = foulOn(a);
  if (whistled) {
    const { side, id } = whistled, limit = isNABLRules(rules) ? 6 : 5, name = surname(id, side);
    const fouls = actions.filter(x => { const one = foulOn(x); return one?.side === side && one.id === id; }).length;
    if (fouls >= limit) return `That is ${name}’s ${nth(fouls)} foul, which is the limit.`;
    if (fouls === limit - 1) return `That is ${name}’s ${nth(fouls)} foul. One more is the limit.${advice(side, 'You may want to sit them.')}`;
    if (fouls === 3 && period < regulationPeriods(rules) / 2) return `${name} has three fouls before half-time.${advice(side, 'You may want to sit them.')}`;
    if (a.kind === 'foul') return;
  }
  if (a.kind === 'block' || a.kind === 'steal') {
    const count = actions.filter(x => x.kind === a.kind && x.side === a.side && x.playerId === a.playerId).length;
    if (a.kind === 'block') {
      const inside = actions.filter(x => tried(x) && attackOf(x) === attack && x.zone === 'rim'), made = inside.filter(x => x.kind === 'make').length;
      if (count < 3 && inside.length >= 8 && made / inside.length <= .4) return `${us} have made ${made} of ${inside.length} at the rim.`;
    }
    if (count >= 3) return `${surname(a.playerId, a.side)}’s ${nth(count)} ${a.kind} of the game.`;
  }
  if (a.kind === 'steal' || a.kind === 'turnover') {
    // Three trips in a row that ended without a shot.
    let row = 0;
    for (let i = actions.length - 1; i >= 0; i--) { const x = actions[i]; if (attackOf(x) !== attack || isPause(x)) continue; if (x.kind !== 'steal' && x.kind !== 'turnover') break; row++; }
    if (row >= 3) return `${us} have lost the ball ${row} times running.${advice(attack, 'A slower pace or another ball handler might help.')}`;
    return;
  }
  if (a.kind === 'rebound' && a.offensive) {
    const again = actions.filter(x => x.kind === 'rebound' && x.offensive && x.side === a.side).length;
    if (again >= 6 && again % 3 === 0) return `${us} have ${again} offensive rebounds.${advice(other(attack), 'Your rebounding focus can send more players to the boards.')}`;
    return;
  }
  const id = taker(a);
  if (!id) return;
  const name = surname(id, attack), shots = actions.filter(x => tried(x) && attackOf(x) === attack && taker(x) === id), made = shots.filter(x => x.kind === 'make');
  if (a.kind === 'freeThrows') {
    const line = actions.filter(x => x.kind === 'freeThrows' && x.side === attack && x.playerId === id), hit = line.reduce((n, x) => n + (x.points ?? 0), 0), of = line.reduce((n, x) => n + (x.attempts ?? 0), 0);
    return of >= 6 && hit / of <= .5 ? `${name} is ${hit} from ${of} at the line.` : undefined;
  }
  if (a.kind === 'make') {
    const threes = shots.filter(x => x.zone === 'corner' || x.zone === 'above'), hit = threes.filter(x => x.kind === 'make').length;
    if (points === 3 && hit >= 3 && hit / threes.length >= .5) return `${name} has ${hit} threes from ${threes.length}.${advice(other(attack), 'You can change the defence.')}`;
    const total = actions.reduce((n, x) => n + (x.side === attack && x.playerId === id ? x.points ?? 0 : 0), 0);
    for (const mark of [40, 30, 20]) if (total >= mark && total - points < mark) return `${name} is up to ${total} points.`;
    return;
  }
  if (shots.length >= 6 && made.length / shots.length <= .2) return `${name} is ${made.length} from ${shots.length} so far.${advice(attack, 'You can rest them or change who gets the ball.')}`;
}

/** What to say about the play at `position` once it is over. */
export function playMeaning(frames: readonly CourtFrame[], position: number, about: About): Meaning {
  const frame = frames[position];
  if (!frame || isPause(frame.action)) return {};
  const { action } = frame, attack = attackOf(action), play = usablePlay(action.play, frame[attack], frame[other(attack)]);
  const rows = history(frames, position), why = rows && whyOf(rows, about);
  return { ...(play && { call: callOf(action, play, id => about.nameOf(id, attack).trim().split(/\s+/).at(-1)!) }), ...(why && { why }) };
}

/** The last play before this one worth keeping in front of the manager while the next takes shape. A rebound gives way to the
 * shot it came from, unless there is something to say about the rebound itself. */
export function lastPlay(frames: readonly CourtFrame[], position: number, about: About) {
  for (let i = position - 1; i >= 0 && frames[i].period === frames[position]?.period; i--) {
    const { kind } = frames[i].action;
    if (isPause(frames[i].action)) continue;
    const meaning = playMeaning(frames, i, about);
    if (kind !== 'rebound' || meaning.why) return { frame: frames[i], position: i, meaning };
  }
}
