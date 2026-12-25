import { playerPersonality, playerTrust } from './dressingRoom';
import type { GMCommunications } from './gmCommunications';
import type { Player, Team } from '../types/basketball';
import type { PlayerBoxScore } from './simulateGame';

export const talkOptions = {
  skip: { label: 'Skip talk', line: 'Let the players reset on their own.' },
  praise: { label: 'Praise', line: 'That is the standard. Keep it up.' },
  reassure: { label: 'Reassure', line: 'Stay calm. I trust you to put this right.' },
  focus: { label: 'Tactical focus', line: 'Stay disciplined. Execute the plan one possession at a time.' },
  challenge: { label: 'Challenge', line: 'Show me what you can do. Raise the intensity.' },
  stern: { label: 'Stern criticism', line: 'That is not good enough. I expect a response.' },
} as const;
export type IntervalTone = keyof typeof talkOptions;
export type IntervalReaction = { playerId: string; morale: number; trust: number; sharpness: number };
export type IntervalTalk = { afterPeriod: number; tone: IntervalTone; reactions: IntervalReaction[] };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function intervalEvidence(ownScore: number, opponentScore: number, rows: readonly PlayerBoxScore[], theirRows: readonly PlayerBoxScore[]) {
  const turnovers = (players: readonly PlayerBoxScore[]) => players.reduce((sum, p) => sum + (p.shooting?.turnovers ?? 0), 0);
  const margin = ownScore - opponentScore;
  const ownTurnovers = turnovers(rows), opponentTurnovers = turnovers(theirRows);
  const recommended: IntervalTone = margin >= 8 ? 'praise' : margin <= -8 ? 'reassure' :
    ownTurnovers > opponentTurnovers + 1 ? 'focus' : 'challenge';
  return { margin, ownTurnovers, opponentTurnovers, recommended };
}

export function intervalReaction(p: Player, tone: IntervalTone, margin: number, trust: number, row?: PlayerBoxScore): IntervalReaction {
  const priority = playerPersonality(p).priority;
  const competitive = priority === 'winning' || priority === 'minutes';
  const supportive = priority === 'loyalty' || priority === 'security';
  // Keep team result context, playing involvement, and relationship distinct.
  const struggled = (row?.shooting?.turnovers ?? 0) >= 2;
  const involved = (row?.minutes ?? 0) > 0 || row?.appeared === true;
  let reaction = 0;
  switch (tone) {
    case 'praise': reaction = margin >= 0 ? (competitive && margin < 4 ? 1 : 2) : competitive ? -1 : 0; break;
    case 'reassure': reaction = supportive ? 2 : margin < 0 || struggled ? 1 : 0; break;
    case 'focus': reaction = priority === 'security' || struggled ? 2 : 1; break;
    case 'challenge': reaction = competitive ? 2 : trust >= 5 ? 1 : -1; break;
    case 'stern': reaction = margin <= -5 && competitive && trust >= 0 ? 1 : -2; break;
  }
  if (tone !== 'skip') {
    if (trust <= -10 && (tone === 'challenge' || tone === 'stern')) reaction--;
    if (!involved && priority === 'minutes' && (tone === 'praise' || tone === 'challenge')) reaction--;
  }
  const morale = clamp(reaction, -3, 2);
  return { playerId: p.id, morale, trust: Math.sign(morale), sharpness: morale * .008 };
}

export function makeIntervalTalk(team: Team, afterPeriod: number, tone: IntervalTone, margin: number,
  rows: readonly PlayerBoxScore[], communications?: GMCommunications): IntervalTalk {
  return { afterPeriod, tone, reactions: tone === 'skip' ? [] : team.roster.filter(p => !p.injury && p.contract?.yearsRemaining !== 0)
    .map(p => intervalReaction(p, tone, margin, playerTrust({gmCommunications: communications}, p.id), rows.find(row => row.playerId === p.id))) };
}

/** Only the latest completed interval affects its following period; the edge fades within that period. */
export function intervalSharpness(talks: readonly IntervalTalk[] | undefined, period: number, minute: number, duration: number) {
  const talk = talks?.find(row => row.afterPeriod === period - 1);
  if (!talk || !talk.reactions.length) return undefined;
  const factor = Math.max(0, 1 - minute / Math.max(1, duration * .75));
  return Object.fromEntries(talk.reactions.map(row => [row.playerId, row.sharpness * factor]));
}

/** Aggregate lasting feedback once per fixture; repeated breaks cannot stack unlimited morale. */
export function intervalSettlement(talks: readonly IntervalTalk[] = []) {
  const totals: Record<string, {morale: number; trust: number}> = {};
  for (const talk of talks) for (const row of talk.reactions) {
    const prior = totals[row.playerId] ?? { morale: 0, trust: 0 };
    totals[row.playerId] = { morale: prior.morale + row.morale, trust: prior.trust + row.trust };
  }
  return Object.fromEntries(Object.entries(totals).map(([id,row]) =>
    [id, { morale: clamp(row.morale, -3, 3), trust: clamp(row.trust, -2, 2) }]));
}

export function describeIntervalTalk(talk: IntervalTalk) {
  if (talk.tone === 'skip') return 'Skipped · no effect';
  const positive = talk.reactions.filter(p => p.morale > 0).length;
  const negative = talk.reactions.filter(p => p.morale < 0).length;
  const neutral = talk.reactions.length - positive - negative;
  return `${positive} encouraged · ${neutral} neutral · ${negative} unsettled`;
}

export function validIntervalTalks(value: unknown, team: Team, completedPeriods: number) {
  if (!Array.isArray(value) || value.length > completedPeriods) return false;
  const ids = new Set(team.roster.filter(p => !p.injury && p.contract?.yearsRemaining !== 0).map(p => p.id));
  const periods = new Set<number>();
  return value.every((talk: IntervalTalk) => {
    if (!talk || !Number.isSafeInteger(talk.afterPeriod) || talk.afterPeriod < 0 || talk.afterPeriod >= completedPeriods ||
      periods.has(talk.afterPeriod) || !Object.hasOwn(talkOptions, talk.tone) || !Array.isArray(talk.reactions)) return false;
    periods.add(talk.afterPeriod);
    if (talk.tone === 'skip') return talk.reactions.length === 0;
    return talk.reactions.length === ids.size && new Set(talk.reactions.map(r => r?.playerId)).size === ids.size &&
      talk.reactions.every(r => r && ids.has(r.playerId) && Number.isInteger(r.morale) && r.morale >= -3 && r.morale <= 2 &&
        r.trust === Math.sign(r.morale) && r.sharpness === r.morale * .008);
  });
}
