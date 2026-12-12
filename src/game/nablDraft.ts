import type { NablLotteryWeights } from './nablCouncil';
import { nablInternationalProspects } from '../data/nablInternationalProspects';
import { nablDraftEntry, type EntryPath } from './nablEntryRules';
import type { CareerPortraits } from './careerPortraits';
import { collegeTeams } from '../data/collegeTeams';
import type { Player, Standing, Team } from '../types/basketball';
import { collegeCandidates, collegeOverview, collegeScheduleFor, type CollegeSeason } from './collegeCompetition';
import { seededDrawKey } from './competitionRules';
import { nablPostseason, nablTables } from './nablPostseason';
import { createSeededRng } from './rng';
import type { SimulatedGameResult } from './simulateGame';

export type NABLDraftProspect = {
  player: Player;
  school: string;
  classYear: number;
  declaredEarly: boolean;
  entryPath?: EntryPath;
  appearances: number;
  points: number;
  rebounds: number;
  assists: number;
};
export type NABLDraftPick = { number: number; round: 1 | 2; teamId: string };
export type NABLDraftSelection = NABLDraftPick & { playerId: string };
export type NABLDraftState = {
  season: number;
  entryRules?: 'source-v1';
  lotteryWeights?: NablLotteryWeights;
  prospects: NABLDraftProspect[];
  order: NABLDraftPick[];
  selections: NABLDraftSelection[];
};
type DraftHistory = Pick<NABLDraftState, 'season' | 'selections'> & { entryDepartures?: readonly string[] };
type DraftContext = {
  portraits?: CareerPortraits;
  season: number;
  seed: number;
  standings: Standing[];
  regularResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  collegeSeason: CollegeSeason | undefined;
  previousDrafts?: readonly DraftHistory[];
  lotteryWeights?: NablLotteryWeights;
};

const numberFor = (history: DraftHistory | undefined, id: string) =>
  history?.selections.find((row) => row.teamId === id && row.round === 1)?.number ?? Infinity;

// NABL uses its own seeded tie draws and a constrained weighted draw, inspired by the
// 2027 pro lottery. No traded picks, pick protections, or league discipline are simulated.
function draftOrder(context: DraftContext): NABLDraftPick[] | null {
  const { seed, season, standings, regularResults, playoffResults, previousDrafts } = context;
  if (standings.length !== 30 || new Set(standings.map((s) => s.teamId)).size !== 30
      || standings.some((row) => row.played !== 82)) return null;
  const tables = nablTables(standings, regularResults);
  const post = nablPostseason(tables, playoffResults, regularResults);
  if (!post.champion || !post.runnerUp) return null;
  const eliminated78 = new Set<string>();
  for (const series of post.series) {
    if (!/^[01]-78$/.test(series.id)) continue;
    const loser = series.winner === series.home ? series.away : series.home;
    eliminated78.add(loser.standing.teamId);
  }
  const tie = (id: string) => seededDrawKey(`${seed}:${season}:draft-tie`, id);
  const reverse = [...standings].sort((a, b) => a.winPercentage - b.winPercentage || tie(a.teamId) - tie(b.teamId) || a.teamId.localeCompare(b.teamId));
  const nonPlayIn = new Set([tables.East, tables.West].flatMap((table) => table.slice(10).map((row) => row.teamId)));
  const relegated = new Set(reverse.filter((row) => nonPlayIn.has(row.teamId)).slice(0, 3).map((row) => row.teamId));
  const seeds910 = [tables.East, tables.West].flatMap((table) => table.slice(8, 10).map((row) => row.teamId));
  const lotteryEligible = new Set([...nonPlayIn, ...seeds910, ...eliminated78]);
  const pool = reverse.filter((row) => lotteryEligible.has(row.teamId)).map(({teamId}) => ({
    teamId,
    weight: context.lotteryWeights === 'equal-weight-trial' || eliminated78.has(teamId) ? 1 : nonPlayIn.has(teamId) && !relegated.has(teamId) ? 3 : 2,
  }));
  if (pool.length !== 16) return null;
  const last = previousDrafts?.find((draft) => draft.season === season - 1);
  const penultimate = previousDrafts?.find((draft) => draft.season === season - 2);
  const rng = createSeededRng(seededDrawKey(`${seed}:${season}`, 'NABL draft lottery'));
  const lottery: string[] = [];
  while (pool.length) {
    const pick = lottery.length + 1;
    const owed = pool.filter(({teamId}) => relegated.has(teamId));
    const allowed = pool.filter(({teamId}) =>
      (pick + owed.length <= 12 || !owed.length || relegated.has(teamId))
      && (pick !== 1 || numberFor(last, teamId) !== 1)
      && (pick > 5 || numberFor(last, teamId) > 5 || numberFor(penultimate, teamId) > 5));
    if (!allowed.length) return null;
    let draw = rng() * allowed.reduce((sum, row) => sum + row.weight, 0);
    const winner = allowed.find((row) => (draw -= row.weight) < 0)!;
    lottery.push(winner.teamId);
    pool.splice(pool.indexOf(winner), 1);
  }
  const nonLotteryOrder = reverse.map((r) => r.teamId).filter((id) => !lotteryEligible.has(id));
  const order = [...lottery, ...nonLotteryOrder, ...[...lottery].reverse(), ...nonLotteryOrder];
  return order.map((teamId, i) => ({teamId, number: i + 1, round: i < 30 ? 1 : 2}));
}

export function startDraft(context: DraftContext): NABLDraftState | null {
  const { season, seed, collegeSeason, previousDrafts } = context;
  if (collegeSeason?.season !== season || previousDrafts?.some((draft) => draft.season === season)) return null;
  const order = draftOrder(context);
  if (!order) return null;
  const departures = previousDrafts?.flatMap(draft => [...new Set([
    ...draft.selections.map(row => row.playerId), ...(draft.entryDepartures ?? []),
  ])].map(playerId => ({ playerId, season: draft.season })));
  const schools = collegeTeams(season, seed, departures, context.portraits);
  if (!collegeOverview(schools, collegeScheduleFor(schools, season), collegeSeason.games).champion) return null;
  const previouslySelected = new Set(departures?.map(({ playerId }) => playerId));
  const prospects: NABLDraftProspect[] = [];
  for (const row of collegeCandidates(schools, collegeSeason.games)) {
    const { classYear, entrySeason, ...player } = row.player;
    if (previouslySelected.has(player.id)) continue;
    // Performance influences a fictional decision to declare, not the eligibility rule.
    const likelyToDeclare = classYear < 4 && player.potential >= 88 && row.points >= Math.max(1, row.appearances) * 8
      && seededDrawKey(seed + ':' + season, player.id) % 3 === 0;
    const path = nablDraftEntry({ ageInDraftYear: player.age, fullProSeasonsSinceSchool: season - entrySeason + 1,
      attendedUSCollege: true, finishedUSHighSchool: true, usCollegeClassGraduated: classYear === 4,
      hasRemainingCollegeEligibility: classYear < 4, declaredDaysBefore: likelyToDeclare ? 64 : undefined,
      withdrew: seededDrawKey(seed + ':' + season, player.id + ':withdraw') % 7 === 0 });
    if (!path) continue;
    prospects.push({ player, school: row.school.name, classYear, declaredEarly: path === 'college-early', entryPath: path,
      appearances: row.appearances, points: row.points, rebounds: row.rebounds, assists: row.assists });
  }
  for (const row of nablInternationalProspects(season, seed, context.portraits)) {
    if (previouslySelected.has(row.player.id)) continue;
    const path = nablDraftEntry({ ageInDraftYear: row.player.age, yearsPlayingWhileBasedOutsideUS: 3,
      attendedUSCollege: false, finishedUSHighSchool: false, declaredDaysBefore: row.declaredDaysBefore, withdrew: row.withdrew });
    if (!path) continue;
    prospects.push({ player: row.player, school: row.origin + ' · Overseas pathway', classYear: 0,
      declaredEarly: path === 'international-early', entryPath: path, appearances: 0, points: 0, rebounds: 0, assists: 0 });
  }
  if (prospects.length < order.length) return null;
  return { season, entryRules: 'source-v1', ...(context.lotteryWeights === 'equal-weight-trial' ? { lotteryWeights: context.lotteryWeights } : {}),
    prospects, order, selections: [] };
}

function cpuValue(prospect: NABLDraftProspect, club: Team | undefined, pickedAtPosition: number, pick: number) {
  const { player, points, rebounds, assists, appearances } = prospect;
  const [first, second] = (club?.roster ?? []).filter((row) => row.position === player.position)
    .map((row) => row.overall).sort((a,b) => b - a);
  const need = Math.max(0, (84 - (first ?? 60)) * 0.29 + (75 - (second ?? 60)) * 0.35 - pickedAtPosition * 11);
  const production = (points + 0.55 * rebounds + 0.7 * assists) / Math.max(1, appearances);
  const variation = (seededDrawKey(`${club?.id ?? 'nabl'}:${pick}`, player.id) % 100) / 40;
  return player.overall * 0.58 + player.potential * 0.42 + production * 0.33 + need + variation;
}

export const draftComplete = (state: NABLDraftState) =>
  state.order.length === 60 && state.selections.length === state.order.length;

/** Applies one valid human submission, then resolves CPU picks up to the next human turn. */
export function advanceDraft(state: NABLDraftState, managedTeamId: string, clubs: readonly Team[], managedCandidateId?: string): NABLDraftState {
  const selections = [...state.selections];
  const available = new Map(state.prospects.map((row) => [row.player.id, row]));
  const byTeam = new Map(clubs.map((row) => [row.id, row]));
  const selectedPositions = new Map<string, number>();
  const positionKey = (id: string, row: NABLDraftProspect) => `${id}:${row.player.position}`;
  for (const selection of selections) {
    const prospect = available.get(selection.playerId);
    if (!prospect) continue;
    available.delete(selection.playerId);
    const key = positionKey(selection.teamId, prospect);
    selectedPositions.set(key, (selectedPositions.get(key) ?? 0) + 1);
  }

  // Don't queue a human action before their turn or accept a duplicate/missing prospect.
  if (managedCandidateId !== undefined
      && (state.order[selections.length]?.teamId !== managedTeamId || !available.has(managedCandidateId))) return state;

  for (const pick of state.order.slice(selections.length)) {
    let prospect: NABLDraftProspect | undefined;
    if (pick.teamId === managedTeamId) {
      if (!managedCandidateId) break;
      prospect = available.get(managedCandidateId);
      managedCandidateId = undefined;
    } else {
      const club = byTeam.get(pick.teamId);
      let best = -Infinity;
      for (const row of available.values()) {
        const score = cpuValue(row, club, selectedPositions.get(positionKey(pick.teamId, row)) ?? 0, pick.number);
        if (score > best || (score === best && (!prospect || row.player.id < prospect.player.id))) {
          best = score;
          prospect = row;
        }
      }
    }
    if (!prospect) break;
    selections.push({ ...pick, playerId: prospect.player.id });
    available.delete(prospect.player.id);
    const key = positionKey(pick.teamId, prospect);
    selectedPositions.set(key, (selectedPositions.get(key) ?? 0) + 1);
  }
  return selections.length === state.selections.length ? state : { ...state, selections };
}

/** A simplified fictional signing scale, not the NBA's CBA. Apply only at the next-season roster handoff. */
export function draftRookie(state: NABLDraftState, selection: NABLDraftSelection): Player | undefined {
  if (!state.selections.some((row) => row.number === selection.number && row.playerId === selection.playerId
      && row.teamId === selection.teamId && row.round === selection.round)) return undefined;
  const prospect = state.prospects.find((row) => row.player.id === selection.playerId);
  if (!prospect) return undefined;
  const firstRound = selection.round === 1;
  return { ...prospect.player, age: prospect.player.age + (state.entryRules ? 0 : 1), role: 'Prospect', developmentProgress: 0,
    contract: { annualWage: firstRound ? 140000 - (selection.number - 1) * 2000 : 66000,
      yearsRemaining: firstRound ? 2 : 1, status: firstRound ? 'Secure' : 'Expiring' } };
}
