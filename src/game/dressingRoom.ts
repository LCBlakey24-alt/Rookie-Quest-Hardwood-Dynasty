import { managerTalkTrust } from './managerProfile';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { adultAtRecordedSeason,privatePlayerContactAllowed } from './youthContactPolicy';
import type { GMCommunications, GMMessage } from './gmCommunications';
import { offensiveRoles, preferredOffensiveRole, type OffensiveRole } from './playerSkills';
import { coachStyleResponse, preferenceLabel, persuasionApproaches, type StyleApproach } from './playerRoleFit';
import { careerRng } from './careerPipeline';

const personalities = [
  { name: 'Competitor', priority: 'minutes', description: 'Wants to earn a big role and notices quickly when minutes drop.',
    voice: 'I want to be out there when the game is close. How much time can I earn?' },
  { name: 'Planner', priority: 'security', description: 'Values a steady role and the security of a longer contract.',
    voice: 'My family needs to know where we’ll be next year. I’d like a clear plan.' },
  { name: 'Contender', priority: 'winning', description: 'Accepts a smaller role when the team is winning. Responds to a direct challenge.',
    voice: 'If the team is winning, I can live with fewer shots. Tell me how I can help.' },
  { name: 'Club loyalist', priority: 'loyalty', description: 'Values a close relationship with the GM and time to settle with teammates.',
    voice: 'I want to build something here. It helps to know you’re in my corner.' },
  { name: 'Self-starter', priority: 'minutes', description: 'Wants regular game time and a clear challenge to work towards.',
    voice: 'Practice only gets me so far. I need a chance against real opposition.' },
  { name: 'Team builder', priority: 'loyalty', description: 'Patient about playing time. Takes a personal interest in teammates.',
    voice: 'Give me someone to work with. I’d love us to get on the same page.' },
] as const;

export function playerPersonality(player: Pick<Player, 'id'>) {
  return personalities[Math.floor(careerRng('outlook:' + player.id)() * personalities.length)];
}

type Request = 'minutes' | 'broken';
type Member = {
  recent: number[];
  request?: Request;
  pledge?: { target: number; minutes: number[] };
  lastTalk?: number;
  lastReview?: number;
};
export type Partnership = { a: string; b: string; games: number; shared: number; season: number };
type EventKind = 'check-in' | 'challenge' | 'pledge' | 'kept' | 'missed' | 'request' | 'withdrawn' | 'paired' | 'bond' | 'split' | 'style-review';
type RoomEvent = {
  id: string; kind: EventKind; playerId: string; partnerId?: string; subject: string; body: string;
  season: number; game: number; trust: number; morale: number;
};
export type RoomState = {
  version: 1; clubId: string; season: number; tick: number; serial: number; fixtures: string[];
  players: Record<string, Member>; pairs: Partnership[]; events: RoomEvent[];
};
export type TalkAction = 'check-in' | 'challenge' | 'pledge' | 'paired';
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
export function playerTrust(history: Pick<CareerHistory, 'gmCommunications'>, id: string) {
  const value = history.gmCommunications?.trust?.[id];
  return Number.isFinite(value) ? clamp(value!, -30, 30) : 0;
}

export function roleTarget(p: Player) {
  const promise = p.contract?.promisedMinutes;
  if (promise !== undefined && Number.isInteger(promise) && promise >= 8 && promise <= 28) return promise;
  return p.role === 'Starter' ? 24 : p.role === 'Rotation' ? 16 : p.role === 'Depth' ? 8 : 6;
}
const validMinutes = (rows: number[]) => Array.isArray(rows) && rows.every(x => Number.isFinite(x) && x >= 0 && x <= 160);
const blank = (clubId: string, season: number): RoomState =>
  ({ version: 1, clubId, season, tick: 0, serial: 0, fixtures: [], players: {}, pairs: [], events: [] });

// An optional, independently versioned log. Older saves start with existing trust intact.
export function roomState(comm: GMCommunications | undefined, team: Team, season: number): RoomState {
  const r = comm?.room;
  if (!r || r.version !== 1 || r.clubId !== team.id || !Number.isInteger(r.season) || r.season > season
    || !Number.isSafeInteger(r.tick) || !Number.isSafeInteger(r.serial)
    || !Array.isArray(r.fixtures) || !Array.isArray(r.events) || !Array.isArray(r.pairs)
    || !r.players || typeof r.players !== 'object') return blank(team.id, season);
  const present = new Map(team.roster.map(p => [p.id, p]));
  const players: RoomState['players'] = {};
  for (const [id, player] of present) {
    const row = r.players[id];
    if (!row || !validMinutes(row.recent)) continue;
    const pledge = row.pledge;
    players[id] = { recent: r.season === season ? row.recent.slice(-6) : [],
      request: (row.request === 'minutes' || row.request === 'broken') && !player.loan
        ? row.request : undefined,
      lastTalk: Number.isInteger(row.lastTalk) ? row.lastTalk : undefined,
      lastReview: Number.isInteger(row.lastReview) ? row.lastReview : undefined,
      pledge: pledge && validMinutes(pledge.minutes) && pledge.minutes.length < 3
        && Number.isFinite(pledge.target) && pledge.target > 0 && pledge.target <= 40 ? pledge : undefined };
  }
  const pairs = r.pairs.filter(pair => pair && present.has(pair.a) && present.has(pair.b)
    && pair.a !== pair.b && Number.isInteger(pair.games) && pair.games >= 0 && pair.games <= 3
    && Number.isInteger(pair.shared) && pair.shared >= 0 && pair.shared <= pair.games
    && Number.isInteger(pair.season) && (pair.games < 3 || pair.season >= season - 1));
  return { ...r, season, players, pairs, fixtures: r.season === season ? r.fixtures : [],
    events: r.events.filter(e => e && present.has(e.playerId) && (!e.partnerId || present.has(e.partnerId)) && typeof e.id === 'string' && typeof e.body === 'string'
      && typeof e.subject === 'string' && typeof e.kind === 'string' && Number.isInteger(e.game)
      && Number.isFinite(e.morale) && Number.isFinite(e.trust) && Number.isInteger(e.season)).slice(0, 32) };
}

export function transferRequested(history: CareerHistory, team: Team, season: number, playerId: string) {
  return Boolean(roomState(history.gmCommunications, team, season).players[playerId]?.request);
}

export function pruneRoom(history: CareerHistory, team: Team, season?: number): CareerHistory {
  const comm = history.gmCommunications;
  const renewalTalk = season !== undefined || !team.roster.some(p => p.id === history.renewalTalk?.playerId)
    ? undefined : history.renewalTalk;
  return { ...history, renewalTalk, ...(comm?.room && { gmCommunications: {
    ...comm, room: roomState(comm, team, season ?? comm.room.season) } }) };
}

export function roomMessages(history: CareerHistory, team: Team): GMMessage[] {
  const c = history.gmCommunications;
  if (!c?.room) return [];
  return roomState(c, team, c.room.season).events.filter(e =>
    ['kept', 'missed', 'request', 'withdrawn', 'bond', 'split'].includes(e.kind)).slice(0, 12).flatMap(e => {
    const player = team.roster.find(p => p.id === e.playerId);
    return player&&adultAtRecordedSeason(player,c.room!.season,e.season) ? [{ id: e.id, channel: 'Email' as const, sender: player.name,
      date: 'Season ' + e.season + ' · Game ' + e.game, subject: e.subject, body: e.body, meetingLink: player.id }] : [];
  });
}

export const activePair = (room: RoomState, id: string) =>
  room.pairs.find(link => link.games < 3 && (link.a === id || link.b === id));
export const otherMember = (pair: Partnership, id: string) => pair.a === id ? pair.b : pair.a;
export function canPair(room: RoomState, a: Player, b: Player) {
  return a.id !== b.id && a.contract?.yearsRemaining !== 0 && b.contract?.yearsRemaining !== 0
    && !a.injury && !b.injury && !activePair(room, a.id) && !activePair(room, b.id)
    && !room.pairs.some(p => p.season === room.season && (p.a === a.id && p.b === b.id || p.b === a.id && p.a === b.id));
}
export function talkCooldown(room: RoomState, playerId: string) {
  const row = room.players[playerId];
  if (row?.request && !row.pledge) return 0;
  return Math.max(0, (row?.lastTalk ?? -3) + 3 - room.tick);
}

function changes(team: Team, comm: GMCommunications | undefined, room: RoomState, game: number) {
  const trust = { ...comm?.trust };
  const roster = [...team.roster];
  function adjust(id: string, t: number, m: number) {
    const index = roster.findIndex(p => p.id === id);
    const prior = playerTrust({ gmCommunications: { trust } }, id);
    const old = roster[index].morale;
    trust[id] = clamp(prior + t, -30, 30);
    roster[index] = { ...roster[index], morale: clamp(old + m, 40, 99) };
    return { trust: trust[id] - prior, morale: roster[index].morale - old };
  }
  function record(id: string, kind: EventKind, subject: string, body: string, t = 0, m = 0, partnerId?: string) {
    const change = t || m ? adjust(id, t, m) : { trust: 0, morale: 0 };
    room.serial++;
    const event: RoomEvent = { id: ['room', team.id, room.season, room.serial].join('-'),
      season: room.season, game, playerId: id, partnerId, kind, subject, body, ...change };
    room.events = [event, ...room.events].slice(0, 32);
  }
  return { record, adjust, finish: () => ({ team: { ...team, roster }, communications: { ...comm, room, trust } }) };
}

// The caller passes the serial it displayed so an old button cannot act on a later decision.
export function holdTalk(team: Team, history: CareerHistory, season: number, game: number, id: string, action: TalkAction,
  serial: number, canPlay: boolean, partnerId?: string) {
  const p = team.roster.find(x => x.id === id);
  const room = roomState(history.gmCommunications, team, season);
  if (!p || !privatePlayerContactAllowed(p) || serial !== room.serial || room.season !== season) return null;
  const row = room.players[id] ?? { recent: [] };
  const tx = changes(team, history.gmCommunications, room, game);
  const outlook = playerPersonality(p);
  if (action === 'paired') {
    const mate = team.roster.find(x => x.id === partnerId);
    if (!canPlay || !mate || !canPair(room, p, mate)) return null;
    room.pairs = [...room.pairs, { a: id, b: mate.id, season, games: 0, shared: 0 }];
    tx.record(id, 'paired', 'Partnership started', 'I’ll work with ' + mate.name + ' over our next three games.', 0, 0, mate.id);
  } else {
    if (row.pledge || talkCooldown(room, id) || (row.request && action !== 'pledge')) return null;
    row.lastTalk = room.tick;
    if (action === 'pledge') {
      if (!canPlay || p.injury || p.contract?.yearsRemaining === 0) return null;
      const target = roleTarget(p);
      row.pledge = { target, minutes: [] };
      tx.record(id, 'pledge', 'Role agreed', 'I’ll hold you to ' + target + ' minutes a game over the next three games I’m fit for.');
    } else if (action === 'check-in') {
      const close = outlook.priority === 'loyalty' || outlook.priority === 'security';
      tx.record(id, 'check-in', 'You listened', close ? 'Knowing you’ve got my back makes a difference. Thanks for hearing me out.'
        : 'Thanks for checking in. What matters to me now is how we play.', managerTalkTrust(history.managerProfile, close ? 3 : 1), close ? 2 : 1);
    } else if (action === 'challenge') {
      const keen = outlook.priority === 'minutes' || outlook.priority === 'winning';
      tx.record(id, 'challenge', 'A frank conversation', keen ? 'You want me to fight for my spot? Give me the matchup. I’m ready.'
        : 'I was looking for a clear plan. That sounded like a warning.', managerTalkTrust(history.managerProfile, keen ? 2 : -2), keen ? 3 : -1);
    } else return null;
    room.players[id] = row;
  }
  const next = tx.finish();
  return { team: next.team, history: { ...history, gmCommunications: next.communications } };
}

/** One real conversation, sharing the existing room cooldown and serial
 * across all topics. Does not rewrite a player's skill-generating archetype. */
export function discussOffensiveStyle(team:Team,history:CareerHistory,season:number,game:number,id:string,target:OffensiveRole,
  approach:StyleApproach,serial:number) {
  const player=team.roster.find(p=>p.id===id),room=roomState(history.gmCommunications,team,season);
  if(!player||!privatePlayerContactAllowed(player)||player.contract?.yearsRemaining===0||serial!==room.serial||!offensiveRoles.includes(target)||
    !Object.hasOwn(persuasionApproaches,approach)||target===preferredOffensiveRole(player))return null;
  const row=room.players[id]??{recent:[]};
  if(row.request||row.pledge||talkCooldown(room,id))return null;
  const response=coachStyleResponse(player,target,approach,playerPersonality(player).priority,playerTrust(history,id),season,game,serial);
  const tx=changes(team,history.gmCommunications,room,game);
  const preferred=preferenceLabel(preferredOffensiveRole(player)),proposed=preferenceLabel(target);
  row.lastTalk=room.tick;
  room.players[id]=row;
  const body=response.accepted ? `I’ll embrace the ${proposed} style. It doesn’t change what I’m good at; I have to execute it on court.`
    : `I hear the suggestion, but I still prefer ${preferred}. I’m not convinced ${proposed} is right for me.`;
  tx.record(id,'style-review',response.accepted?'Style accepted':'Style declined',body,response.trust,response.morale);
  const next=tx.finish();
  const roster=response.accepted?next.team.roster.map(p=>p.id===id?{...p,offensivePreference:{version:1 as const,role:target}}:p):next.team.roster;
  return {team:{...next.team,roster},history:{...history,gmCommunications:next.communications},response};
}

// One pass after a managed fixture, including batched simulations and resumed games.
// Only the team sheet before tip-off knows who was medically available.
export function settleRoom(before: Team, after: Team, comm: GMCommunications | undefined, season: number,
  game: number, fixtureId: string, minutes: ReadonlyMap<string, number>, won: boolean,
  intervalEffects: Readonly<Record<string, {morale: number; trust: number}>> = {}) {
  const r = roomState(comm, after, season);
  if (!fixtureId || r.fixtures.includes(fixtureId)) return { team: after, communications: comm };
  r.tick++;
  r.fixtures = [...r.fixtures, fixtureId].slice(-160);
  const tx = changes(after, comm, r, game);
  const eligible = new Map<string, number>();
  for (const p of before.roster) {
    if (p.injury || p.contract?.yearsRemaining === 0 || !after.roster.some(x => x.id === p.id)) continue;
    const actual = minutes.get(p.id) ?? 0;
    if (!Number.isFinite(actual) || actual < 0 || actual > 160) continue;
    eligible.set(p.id, actual);
    const row: Member = r.players[p.id] ?? { recent: [] };
    row.recent = [...row.recent, actual].slice(-6);
    r.players[p.id] = row;
    const style = playerPersonality(p).priority;
    if (row.pledge) {
      const target = row.pledge.target;
      const sample = [...row.pledge.minutes, actual];
      row.pledge = { target, minutes: sample };
      if (sample.length < 3) continue;
      row.pledge = undefined;
      row.lastReview = r.tick;
      const avg = sample.reduce((sum, n) => sum + n, 0) / 3;
      const read = 'I averaged ' + Number(avg.toFixed(1)) + ' minutes over three games. We agreed on ' + target + '. ';
      if (avg >= target) {
        const asked = Boolean(row.request);
        row.request = undefined;
        tx.record(p.id, asked ? 'withdrawn' : 'kept', asked ? 'Transfer request withdrawn' : 'You kept your word',
          read + (asked ? 'I want to stay. Please take my name off the list.' : 'Thanks for giving me that run. I know I can count on you.'),
          style === 'loyalty' ? 6 : 5, 3);
      } else {
        const leave = !p.loan && (Boolean(row.request) || avg < target * .75 || style === 'minutes'
          || playerTrust({ gmCommunications: comm }, p.id) < 0);
        if (leave) row.request = 'broken';
        tx.record(p.id, leave ? 'request' : 'missed', leave ? 'Transfer request' : 'About my minutes',
          read + (leave ? 'I’m asking for a move. If you want me to stay, show me my role can change.'
            : 'I’m disappointed. I need you to follow through next time.'), leave ? -6 : -3, leave ? -4 : -2);
      }
      continue;
    }
    // Serious, sustained lack of opportunity, distinct from an isolated DNP.
    if (row.request || (row.lastReview !== undefined && r.tick - row.lastReview < 5)) continue;
    const patient = style === 'loyalty' || playerTrust({ gmCommunications: comm }, p.id) >= 5;
    const wait = patient ? 6 : style === 'minutes' || p.contract?.promisedMinutes ? 4 : 5;
    const run = row.recent.slice(-wait);
    const target = roleTarget(p);
    if (run.length < wait || (won && style === 'winning' && run.some(n => n > 0))
      || run.some(n => n >= target * .6) || run.reduce((s, n) => s + n, 0) >= wait * target * .4) continue;
    if (p.loan) {
      row.lastReview = r.tick;
      tx.record(p.id, 'missed', 'My loan minutes',
        'I came here to play. My loan ends this season and I’m running out of games. Can we talk about the rotation?', -3, -2);
      continue;
    }
    row.request = 'minutes';
    tx.record(p.id, 'request', 'Transfer request',
      'I’ve played ' + Number(run.reduce((s, n) => s + n, 0).toFixed(1)) + ' minutes across my last ' + wait
      + ' games when fit. I want to move somewhere I can play. Can we discuss it?', -3, -2);
  }

  r.pairs = r.pairs.map(link => {
    if (link.games >= 3 || !eligible.has(link.a) || !eligible.has(link.b)) return link;
    const shared = eligible.get(link.a)! >= 5 && eligible.get(link.b)! >= 5;
    const next = { ...link, games: link.games + 1, shared: link.shared + Number(shared) };
    if (next.games < 3) return next;
    const success = next.shared >= 2;
    const partner = after.roster.find(p => p.id === link.b)!;
    const frequency = ['none of our three games', 'one of our three games', 'two of our three games', 'all three games'][next.shared];
    const body = partner.name + ' and I both played at least five minutes in ' + frequency + '. '
      + (success ? 'It’s getting easier to read each other. Keep us in the rotation.' : 'We still need more game time to build a connection.');
    tx.record(link.a, success ? 'bond' : 'split', success ? 'Finding a rhythm' : 'Too little time together',
      body, success ? 2 : 0, success ? 2 : 0, link.b);
    if (success) tx.adjust(link.b, 2, 2);
    return next;
  });
  // A talk is recorded during the game but lasting effects settle only once,
  // behind the same historical fixture guard as minutes and dressing-room events.
  for (const [id, effect] of Object.entries(intervalEffects)) if (eligible.has(id)) {
    tx.adjust(id, clamp(effect.trust, -2, 2), clamp(effect.morale, -3, 3));
  }
  return tx.finish();
}
