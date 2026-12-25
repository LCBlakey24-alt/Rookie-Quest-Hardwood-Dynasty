import { createNablSchedule, nablClubs, nablConferences, type NABLConference } from '../data/nabl';
import { seededDrawKey } from './competitionRules';
import type { FixtureCalendarPurposeV1 } from './calendarEventPurpose';
import type { Fixture } from '../types/basketball';
import type { SimulatedGameResult } from './simulateGame';

export const MIDSEASON_CUP_VERSION = 1 as const;
export const MIDSEASON_CUP_NAME = 'NABL Winter Cup';
type CupStage = 'group' | 'quarterfinal' | 'semifinal' | 'championship';
export type CupFixture = Fixture & { cupVersion: 1; cupStage: CupStage; cupGroup?: string; countsForLeague: boolean; calendarPurpose: FixtureCalendarPurposeV1 };
export type PriorRecord = { wins: number; losses: number };
type History = Readonly<Partial<Record<string, PriorRecord>>>;
export type CupGroup = { id: string; conference: NABLConference; clubs: string[] };
export type CupPlan = { version: 1; season: number; groups: CupGroup[]; prior: History; fixed: Fixture[]; groupFixtures: CupFixture[] };
type Result = Pick<SimulatedGameResult, 'fixtureId' | 'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore' | 'winnerTeamId' | 'firstHalf' | 'secondHalf' | 'overtime' | 'overtimePeriods' | 'quarterScores'>;
type Row = { clubId: string; group: string; conference: NABLConference; played: number; wins: number; losses: number; regulationPoints: number; differential: number };
/** Metadata only on actual emitted fixtures. Filler fixtures remain ordinary
 * league entries, despite their IDs sharing the cup scheduler prefix. */
function cupPurpose(stage: CupStage, countsForLeague: boolean): FixtureCalendarPurposeV1 {
  const stageName = {group:'Group',quarterfinal:'Quarterfinal',semifinal:'Semifinal',championship:'Final'}[stage];
  return {version:1,purposes:[...(countsForLeague?[{kind:'league' as const}]:[]),{kind:'cup',label:MIDSEASON_CUP_NAME+' · '+stageName}]};
}
const groupNights = [3, 6, 9, 12, 15] as const;
const dynamicNights = [16, 17, 18] as const;
const key = (a: string, b: string) => [a, b].sort().join('|');
const ratio = (r?: PriorRecord) => r && r.wins + r.losses > 0 ? r.wins / (r.wins + r.losses) : 0;
const draw = (season: number, label: string, club: string) => seededDrawKey(season, 'winter-cup:' + label + ':' + club);
const legalPoints = (n: number) => Number.isSafeInteger(n) && n >= 0;
function checkResult(fixture: Fixture, result: Result) {
  if (result.fixtureId !== fixture.id || fixture.homeTeamId !== result.homeTeamId || fixture.awayTeamId !== result.awayTeamId
    || !legalPoints(result.homeScore) || !legalPoints(result.awayScore) || result.homeScore === result.awayScore
    || result.winnerTeamId !== (result.homeScore > result.awayScore ? fixture.homeTeamId : fixture.awayTeamId)) {
    throw new Error('Invalid settled Cup fixture ' + fixture.id);
  }
}
/** Versioned opt-in planning only: the existing 82-game career schedule is untouched. */
export function buildCupPlan(season: number, history: History = {}): CupPlan {
  if (!Number.isSafeInteger(season) || season < 1) throw new Error('Invalid Cup season');
  const prior: Record<string, PriorRecord> = {};
  for (const club of nablClubs) {
    const rec = history[club.id];
    if (rec) {
      if (!legalPoints(rec.wins) || !legalPoints(rec.losses) || rec.wins + rec.losses !== 82)
        throw new Error('Cup prior record must be a completed 82-game regular season');
      prior[club.id] = { ...rec };
    }
  }
  if (Object.keys(prior).length !== 0 && Object.keys(prior).length !== 30) throw new Error('Incomplete prior-season Cup draw records');
  const groups: CupGroup[] = [];
  for (const conference of nablConferences) {
    const ranked = nablClubs.filter(c => c.conference === conference).map(c => c.id)
      .sort((a, b) => ratio(prior[b]) - ratio(prior[a]) || draw(season, 'pot-rank', a) - draw(season, 'pot-rank', b) || a.localeCompare(b));
    const local = Array.from({ length: 3 }, (_, i): CupGroup => ({ id: conference + '-' + (i + 1), conference, clubs: [] }));
    for (let pot = 0; pot < 5; pot++) {
      const clubs = ranked.slice(pot * 3, pot * 3 + 3)
        .sort((a, b) => draw(season, 'pot-' + pot, a) - draw(season, 'pot-' + pot, b) || a.localeCompare(b));
      clubs.forEach((id, i) => local[i].clubs.push(id));
    }
    groups.push(...local);
  }
  const old = createNablSchedule(season);
  const used = new Set<string>();
  // Remove one home and away fixture per club (mutual interconference pairs).
  // Those slots will be filled by two outcome-dependent league fixtures each.
  // Choosing interconference pairs cannot remove a group match.
  const east = nablClubs.filter(c => c.conference === 'East');
  const west = nablClubs.filter(c => c.conference === 'West');
  function select(home: string, away: string) {
    const g = old.find(f => f.homeTeamId === home && f.awayTeamId === away && !used.has(f.id));
    if (!g) throw new Error('Missing source league fixture ' + home + '/' + away);
    used.add(g.id);
    return g;
  }
  east.forEach((c, index) => { const other = west[index]; select(c.id, other.id); select(other.id, c.id); });
  const groupFixtures: CupFixture[] = [];
  for (const group of groups) {
    // Round robin of five clubs plus a bye; orientation independently balances 2H/2A.
    let rotation = [...group.clubs, ''];
    for (let night = 0; night < 5; night++) {
      for (let j = 0; j < 3; j++) {
        const a = rotation[j], b = rotation[5 - j];
        if (!a || !b) continue;
        const firstHome = (group.clubs.indexOf(b) - group.clubs.indexOf(a) + 5) % 5 < 3;
        const fixture = select(firstHome ? a : b, firstHome ? b : a);
        groupFixtures.push({ ...fixture, round: groupNights[night], cupVersion: 1, cupStage: 'group', cupGroup: group.id, countsForLeague: true, calendarPurpose: cupPurpose('group',true) });
      }
      rotation = [rotation[0], rotation[5], ...rotation.slice(1, -1)];
    }
  }
  // Old round groups remain collision-free; insert Cup nights and reserve the three
  // distinct outcome rounds. Calendar mapping is still an integration gate.
  const byRound = new Map<number, Fixture[]>();
  for (const f of old) if (!used.has(f.id)) byRound.set(f.round, [...(byRound.get(f.round) ?? []), f]);
  const reserved = new Set<number>([...groupNights, ...dynamicNights]);
  let next = 1;
  const fixed: Fixture[] = [];
  for (const games of byRound.values()) {
    while (reserved.has(next)) next++;
    fixed.push(...games.map(f => ({ ...f, round: next })));
    next++;
  }
  fixed.push(...groupFixtures);
  fixed.sort((a, b) => a.round - b.round || a.id.localeCompare(b.id));
  return { version: MIDSEASON_CUP_VERSION, season, groups, prior, fixed, groupFixtures };
}
function resultIndex(fixtures: readonly Fixture[], results: readonly Result[]) {
  const expected = new Map(fixtures.map(f => [f.id, f]));
  const out = new Map<string, Result>();
  for (const r of results) {
    const f = r.fixtureId && expected.get(r.fixtureId);
    if (!f) continue;
    if (out.has(f.id)) throw new Error('Duplicate Cup settlement ' + f.id);
    checkResult(f, r);
    out.set(f.id, r);
  }
  return out;
}
/** Regulation-only scoring for tiebreaks; a tied regulation game still has a winner after overtime. */
export function regulationCupScore(result: Result) {
  const halves = result.firstHalf && result.secondHalf ? {
    homeScore: result.firstHalf.homeScore + result.secondHalf.homeScore,
    awayScore: result.firstHalf.awayScore + result.secondHalf.awayScore,
  } : undefined;
  const quarters = result.quarterScores && result.quarterScores.length >= 4 ? result.quarterScores.slice(0, 4).reduce((sum, p) =>
    ({ homeScore: sum.homeScore + p.homeScore, awayScore: sum.awayScore + p.awayScore }), { homeScore: 0, awayScore: 0 }) : undefined;
  if (halves && quarters && (halves.homeScore !== quarters.homeScore || halves.awayScore !== quarters.awayScore))
    throw new Error('Conflicting Cup regulation scores');
  const score = halves ?? quarters;
  const overtime = result.overtime ?? (result.overtimePeriods?.length ? result.overtimePeriods.reduce((sum, p) =>
    ({ homeScore: sum.homeScore + p.homeScore, awayScore: sum.awayScore + p.awayScore }), { homeScore: 0, awayScore: 0 }) : undefined);
  const points = score ?? (overtime ? { homeScore: result.homeScore - overtime.homeScore, awayScore: result.awayScore - overtime.awayScore } : undefined);
  // The new rules require actual scoring breakdown, never assume an old compact line did not go to OT.
  if (!points || !legalPoints(points.homeScore) || !legalPoints(points.awayScore)
    || points.homeScore > result.homeScore || points.awayScore > result.awayScore
    || ((points.homeScore !== result.homeScore || points.awayScore !== result.awayScore) && points.homeScore !== points.awayScore)
    || (overtime && (points.homeScore + overtime.homeScore !== result.homeScore || points.awayScore + overtime.awayScore !== result.awayScore)))
    throw new Error('Missing or invalid regulation evidence for Cup result');
  return points;
}
const subsequent = (plan: CupPlan, a: Row, b: Row) => b.wins - a.wins
  || b.differential - a.differential || b.regulationPoints - a.regulationPoints
  || ratio(plan.prior[b.clubId]) - ratio(plan.prior[a.clubId])
  || draw(plan.season, 'tie', a.clubId) - draw(plan.season, 'tie', b.clubId) || a.clubId.localeCompare(b.clubId);
export function cupGroupTables(plan: CupPlan, results: readonly Result[]) {
  const settled = resultIndex(plan.groupFixtures, results);
  return plan.groups.map(group => {
    const rows: Row[] = group.clubs.map(clubId => ({ clubId, group: group.id, conference: group.conference, played: 0, wins: 0, losses: 0, regulationPoints: 0, differential: 0 }));
    const byId = new Map(rows.map(row => [row.clubId, row]));
    const games = plan.groupFixtures.filter(f => f.cupGroup === group.id);
    for (const f of games) {
      const r = settled.get(f.id);
      if (!r) continue;
      const p = regulationCupScore(r);
      for (const [id, own, other] of [[f.homeTeamId, p.homeScore, p.awayScore], [f.awayTeamId, p.awayScore, p.homeScore]] as const) {
        const row = byId.get(id)!;
        row.played++; row.regulationPoints += own; row.differential += own - other;
        if (r.winnerTeamId === id) row.wins++; else row.losses++;
      }
    }
    // Tie-only head-to-head mini-table avoids a nontransitive pair comparator.
    const ranks: Row[] = [];
    for (const wins of [...new Set(rows.map(r => r.wins))].sort((a,b) => b-a)) {
      const tied = rows.filter(r => r.wins === wins);
      const ids = new Set(tied.map(r => r.clubId));
      const h2h = new Map(tied.map(r => [r.clubId, 0]));
      for (const game of games) if (ids.has(game.homeTeamId) && ids.has(game.awayTeamId)) {
        const result = settled.get(game.id);
        if (result) h2h.set(result.winnerTeamId, h2h.get(result.winnerTeamId)! + 1);
      }
      ranks.push(...tied.sort((a,b) => h2h.get(b.clubId)! - h2h.get(a.clubId)! || subsequent(plan,a,b)));
    }
    return { group, rows: ranks };
  });
}
export function cupQualifiers(plan: CupPlan, results: readonly Result[]) {
  const tables = cupGroupTables(plan, results);
  if (tables.some(t => t.rows.some(r => r.played !== 4))) return null;
  return nablConferences.map(conference => {
    const local = tables.filter(t => t.group.conference === conference);
    const winners = local.map(t => t.rows[0]).sort((a,b) => subsequent(plan,a,b));
    const wildcard = local.map(t => t.rows[1]).sort((a,b) => subsequent(plan,a,b))[0];
    return { conference, seeds: [...winners, wildcard].map(r => r.clubId), remaining: local.flatMap(t => t.rows).filter(r => !winners.includes(r) && r !== wildcard).sort((a,b) => subsequent(plan,a,b)).map(r => r.clubId) };
  });
}
function cupGame(plan: CupPlan, stage: Exclude<CupStage,'group'>, suffix: string, homeTeamId: string, awayTeamId: string, round: number): CupFixture {
  return { id: 'nabl-cup-v1-s' + plan.season + '-' + suffix, homeTeamId, awayTeamId, round, cupVersion: 1, cupStage: stage,
    countsForLeague: stage !== 'championship', calendarPurpose:cupPurpose(stage,stage !== 'championship'), ...(stage === 'championship' ? { neutralVenue: true as const } : {}) };
}
function filler(plan: CupPlan, suffix: string, homeTeamId: string, awayTeamId: string, round: number): Fixture {
  return { id: 'nabl-cup-v1-s' + plan.season + '-league-' + suffix, homeTeamId, awayTeamId, round };
}
type Pair = [string,string];
function matchRemaining(ids: string[], fixed: readonly Fixture[], forbidden: ReadonlySet<string>): Pair[] {
  function search(remaining: string[]): { cost: number; pairs: Pair[] } | undefined {
    if (!remaining.length) return { cost: 0, pairs: [] };
    const [a, ...others] = remaining;
    let best: { cost: number; pairs: Pair[] } | undefined;
    for (const b of others) {
      if (forbidden.has(key(a,b))) continue;
      const tail = search(others.filter(x => x !== b));
      if (!tail) continue;
      // Prefer opponents otherwise facing each other three times.
      const cost = tail.cost + Math.abs(3 - fixed.filter(g => key(g.homeTeamId,g.awayTeamId) === key(a,b)).length);
      if (!best || cost < best.cost) best = { cost, pairs: [[a,b], ...tail.pairs] };
    }
    return best;
  }
  const result = search(ids);
  if (!result) throw new Error('Unable to fill remaining Cup league slots');
  return result.pairs;
}
function nonqualifierFill(plan: CupPlan, east: string[], west: string[]) {
  // Two cross-conference games total, distinct bottom teams; the other twenty stay in-conference.
  const first: Pair[] = [[east[10],west[10]], ...matchRemaining(east.slice(0,10),plan.fixed,new Set()), ...matchRemaining(west.slice(0,10),plan.fixed,new Set())];
  const exclude = new Set(first.map(([a,b]) => key(a,b)));
  const second: Pair[] = [[east[9],west[9]], ...matchRemaining(east.filter((_,i) => i !== 9),plan.fixed,exclude), ...matchRemaining(west.filter((_,i) => i !== 9),plan.fixed,exclude)];
  // Union of two distinct perfect matchings forms even cycles; orient each cycle
  // to give every nonqualifier exactly one home and one away fixture.
  const adjacency = new Map<string,{other:string;night:number}[]>();
  [first,second].forEach((pairs,night) => pairs.forEach(([a,b]) => {
    adjacency.set(a,[...(adjacency.get(a) ?? []),{other:b,night}]);
    adjacency.set(b,[...(adjacency.get(b) ?? []),{other:a,night}]);
  }));
  const visited = new Set<string>(), out: Fixture[] = [];
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    let current = start;
    while (!visited.has(current)) {
      visited.add(current);
      const edge = adjacency.get(current)!.find(e => !visited.has(e.other)) ?? adjacency.get(current)!.find(e => e.other === start)!;
      out.push(filler(plan,'nonqual-'+out.length,current,edge.other,dynamicNights[edge.night]));
      current = edge.other;
    }
  }
  return out;
}
/** Derive only the fixtures whose prerequisites are actually settled; no simulated duplicate scores. */
export function cupSchedule(plan: CupPlan, results: readonly Result[], championshipResults: readonly Result[] = []) {
  const qualified = cupQualifiers(plan, results);
  if (!qualified) return { regular: plan.fixed, championship: undefined, champion: undefined, complete: false };
  const quarters: CupFixture[] = qualified.flatMap(q => [
    cupGame(plan,'quarterfinal',q.conference+'-q1',q.seeds[0],q.seeds[3],dynamicNights[0]),
    cupGame(plan,'quarterfinal',q.conference+'-q2',q.seeds[1],q.seeds[2],dynamicNights[0]),
  ]);
  const regular = [...plan.fixed,...quarters,...nonqualifierFill(plan,qualified[0].remaining,qualified[1].remaining)];
  const settledQ = resultIndex(quarters, results);
  const semis: CupFixture[] = [];
  for (const q of qualified) {
    const games = quarters.filter(f => f.id.includes('-'+q.conference+'-'));
    const a = settledQ.get(games[0].id), b = settledQ.get(games[1].id);
    if (!a || !b) continue;
    const winners = [a.winnerTeamId,b.winnerTeamId].sort((x,y) => q.seeds.indexOf(x)-q.seeds.indexOf(y));
    const losses = games.map((f,i) => f.homeTeamId === [a,b][i].winnerTeamId ? f.awayTeamId : f.homeTeamId);
    semis.push(cupGame(plan,'semifinal',q.conference+'-semi',winners[0],winners[1],dynamicNights[1]));
    // Same-conference quarterfinal losers use their second reserved league game.
    const host = games[0].awayTeamId === losses[0] ? losses[0] : losses[1];
    regular.push(filler(plan,q.conference+'-quarter-losers',host,losses.find(id => id !== host)!,dynamicNights[1]));
  }
  regular.push(...semis);
  regular.sort((a,b) => a.round-b.round || a.id.localeCompare(b.id));
  const settledS = resultIndex(semis, results);
  const east = semis.find(f => f.id.includes('-East-')), west = semis.find(f => f.id.includes('-West-'));
  const eastWinner = east && settledS.get(east.id)?.winnerTeamId;
  const westWinner = west && settledS.get(west.id)?.winnerTeamId;
  const championship = eastWinner && westWinner ? cupGame(plan,'championship','final',eastWinner,westWinner,dynamicNights[2]) : undefined;
  // The Cup final is deliberately separate. A caller cannot sneak its score into league results.
  if (championship && results.some(r => r.fixtureId === championship.id)) throw new Error('Cup championship must be settled outside league results');
  const final = championship && resultIndex([championship],championshipResults).get(championship.id);
  return { regular, championship, champion: final?.winnerTeamId, complete: !!final };
}
