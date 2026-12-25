import { adultAtRecordedSeason } from './youthContactPolicy';
import type { GMClock, GMMessage } from './gmCommunications';
import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';
import { clockLabel, type CalendarMode } from './managerRoutine';

export type MediaReply = 'private' | 'correction' | 'none';
export type MediaCase = {
  season: number; playerId: string; playerName: string; staffName: string; verified?: true; adultContactVerified?:true;
  decision?: { reply: MediaReply; trust: number };
};

export function openCampMediaCase(history: CareerHistory, team: Team, season: number, staffName: string): CareerHistory {
  if (history.mediaCase) return history;
  const records = Array.isArray(history.campResults) ? history.campResults : [];
  const report = records.find((row) => row?.season === season - 1 && row.status === 'no-show' && row.fee > 0);
  const player = report && team.roster.find(({ id }) => id === report.playerId);
  if (!player || !report || !adultAtRecordedSeason(player,season,report.season)) return history;
  return { ...history, mediaCase: { season, playerId: player.id, playerName: player.name, staffName, adultContactVerified:true } };
}

export function visibleMediaCase(history: CareerHistory, clock: GMClock) {
  const item = history.mediaCase;
  if (!item || typeof item.playerName !== 'string' || typeof item.staffName !== 'string' || typeof item.playerId !== 'string'
    || !Number.isInteger(item.season) || item.season < 2) return undefined;
  return clock.season > item.season || (clock.season === item.season && (clock.day >= 2 || clock.clubGamesPlayed > 0)) ? item : undefined;
}

/** Legacy protected media cases remain saved but are not shown as a new
 * story or a private-contact prompt. Verified former adult cases remain archival. */
export function visibleAdultMediaCase(history:CareerHistory,team:Team,clock:GMClock){
  const item=visibleMediaCase(history,clock);if(!item)return;
  const player=team.roster.find(p=>p.id===item.playerId);
  if(player?adultAtRecordedSeason(player,clock.season,item.season-1):item.adultContactVerified===true)return item;
}
/** The story breaks on the third step of the build-up to the season's first game. */
export const mediaDate = (item: Pick<MediaCase, 'season'>, mode: CalendarMode = 'weekly') =>
  clockLabel({ season: item.season, day: 2, clubGamesPlayed: 0 }, mode);

export function mediaTip(item: MediaCase, mode: CalendarMode = 'weekly'): GMMessage {
  return { id: `camp-media-${item.season}`, mediaLink: true, channel: 'Email', sender: item.staffName,
    subject: 'A post about the missed camp', date: mediaDate(item, mode),
    body: `A fan account has posted a cropped photo and a local reporter has picked it up. We know ${item.playerName} missed camp. The photo alone doesn’t tell us where they were that day.` };
}

export function verifyMediaCase(history: CareerHistory, clock: GMClock): CareerHistory {
  const item = visibleMediaCase(history, clock);
  return item && !item.verified && !item.decision ? { ...history, mediaCase: { ...item, verified: true } } : history;
}

export function resolveMediaCase(history: CareerHistory, team: Team, clock: GMClock, reply: MediaReply): CareerHistory {
  const item = visibleMediaCase(history, clock);
  if (!item || item.decision || !['private', 'correction', 'none'].includes(reply) || (reply === 'correction' && !item.verified)) return history;
  const player=team.roster.find(({id})=>id===item.playerId);
  if (reply !== 'none'&&!adultAtRecordedSeason(player,clock.season,item.season-1)) return history;
  // A private check-in earns trust. A named public correction addresses the evidence,
  // but this player would rather not be named in an official statement.
  const delta = reply === 'private' ? 2 : reply === 'correction' ? -1 : 0;
  const communications = history.gmCommunications ?? {};
  const previous = communications.trust?.[item.playerId];
  const prior = Number.isFinite(previous) ? previous! : 0;
  const trust = Math.max(-30, Math.min(30, prior + delta));
  return { ...history, mediaCase: { ...item, decision: { reply, trust: trust - prior } },
    ...(delta ? { gmCommunications: { ...communications, trust: { ...communications.trust, [item.playerId]: trust } } } : {}) };
}
