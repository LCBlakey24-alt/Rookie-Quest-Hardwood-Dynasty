import { getNablClub, nablConferences, type NABLConference } from '../data/nabl';
import type { Fixture, Standing } from '../types/basketball';
import type { SimulatedGameResult } from './simulateGame';
import type { PlayoffSeed } from './playoffs';

const pct = (wins: number, played: number) => played ? wins / played : 0;

export function nablTables(standings: Standing[], results: SimulatedGameResult[] = []) {
  function versus(id: string, opponents: Set<string>) {
    const games = results.filter((g) => (g.homeTeamId === id && opponents.has(g.awayTeamId))
      || (g.awayTeamId === id && opponents.has(g.homeTeamId)));
    return pct(games.filter((g) => g.winnerTeamId === id).length, games.length);
  }
  const byRecord = (a: Standing, b: Standing) => b.winPercentage - a.winPercentage || b.pointDifference - a.pointDifference || a.teamId.localeCompare(b.teamId);
  return Object.fromEntries(nablConferences.map((conference) => {
    const rows = standings.filter((row) => getNablClub(row.teamId)?.conference === conference).sort(byRecord);
    if (rows.some((row) => row.played < 82)) return [conference, rows];
    const leagueLeaders = (side: NABLConference) => {
      const ordered = standings.filter((r) => getNablClub(r.teamId)?.conference === side).sort(byRecord);
      return new Set(ordered.filter((r) => r.winPercentage >= (ordered[9]?.winPercentage ?? 1)).map((r) => r.teamId));
    };
    const ownEligible = leagueLeaders(conference);
    const otherEligible = leagueLeaders(conference === 'East' ? 'West' : 'East');
    const conferenceIds = new Set(rows.map((row) => row.teamId));
    const divisionIds = (r: Standing) => new Set(rows.filter((other) => getNablClub(other.teamId)?.division === getNablClub(r.teamId)?.division).map((r) => r.teamId));
    function breakTie(group: Standing[], useLeaders: boolean, leaders: Set<string>): Standing[] {
      if (group.length < 2) return group;
      const tied = new Set(group.map((r) => r.teamId));
      const leader = (r: Standing) => useLeaders ? Number(leaders.has(r.teamId)) : 0;
      const head = (r: Standing) => versus(r.teamId, tied);
      const sharedDivision = group.every((r) => getNablClub(r.teamId)?.division === getNablClub(group[0].teamId)?.division);
      const criteria = [
        ...(group.length === 2 ? [head, leader] : [leader, head]),
        (r: Standing) => sharedDivision ? versus(r.teamId, divisionIds(r)) : 0,
        (r: Standing) => versus(r.teamId, conferenceIds),
        (r: Standing) => versus(r.teamId, ownEligible),
        ...(group.length === 2 ? [(r: Standing) => versus(r.teamId, otherEligible)] : []),
        (r: Standing) => r.pointDifference,
      ];
      for (const criterion of criteria) {
        const buckets = new Map<number, Standing[]>();
        for (const row of group) {
          const score = criterion(row);
          buckets.set(score, [...(buckets.get(score) ?? []), row]);
        }
        if (buckets.size > 1) return [...buckets.entries()].sort(([a], [b]) => b - a)
          .flatMap(([, same]) => breakTie(same, useLeaders, leaders));
      }
      return [...group].sort((a, b) => a.teamId.localeCompare(b.teamId));
    }
    function rank(group: Standing[], useLeaders: boolean, leaders: Set<string>) {
      const records = new Map<number, Standing[]>();
      for (const row of group) records.set(row.wins, [...(records.get(row.wins) ?? []), row]);
      return [...records.entries()].sort(([a], [b]) => b - a).flatMap(([, tied]) => breakTie(tied, useLeaders, leaders));
    }
    const divs = [...new Set(rows.map((r) => getNablClub(r.teamId)?.division))];
    const leaders = new Set(divs.flatMap((div) => rank(rows.filter((r) => getNablClub(r.teamId)?.division === div), false, new Set()).slice(0, 1).map((r) => r.teamId)));
    return [conference, rank(rows, true, leaders)];
  })) as Record<NABLConference, Standing[]>;
}

type Series = { id: string; label: string; home: PlayoffSeed; away: PlayoffSeed; wins: [number, number]; winner?: PlayoffSeed };
type Postseason = { next: Fixture[]; round: string; series: Series[]; champion: PlayoffSeed | null; runnerUp: PlayoffSeed | null };

export function nablPostseason(tables: ReturnType<typeof nablTables>, results: SimulatedGameResult[], regular: SimulatedGameResult[] = []): Postseason {
  if (nablConferences.some((side) => tables[side].length !== 15)) {
    return { next: [], round: 'Not ready', series: [], champion: null, runnerUp: null };
  }
  const games = new Map(results.map((g) => [g.fixtureId, g]));
  const series: Series[] = [];
  let next: Fixture[] = [];
  let round = '';
  function pair(id: string, a: PlayoffSeed, b: PlayoffSeed, bestOf: 1 | 7, number: number) {
    const row: Series = { id, label: round, home: a, away: b, wins: [0, 0] };
    series.push(row);
    for (let i = 0; i < bestOf; i++) {
      const fixtureId = `nabl-post-${id}-${i + 1}`;
      const hosts = [0, 1, 4, 6].includes(i) ? [a, b] : [b, a];
      const completed = games.get(fixtureId);
      if (!completed) {
        next.push({ id: fixtureId, round: number, homeTeamId: hosts[0].standing.teamId, awayTeamId: hosts[1].standing.teamId });
        break;
      }
      const winner = completed.winnerTeamId === a.standing.teamId ? 0 : 1;
      if (++row.wins[winner] === (bestOf === 1 ? 1 : 4)) {
        row.winner = winner === 0 ? a : b;
        break;
      }
    }
    return row;
  }
  const seeds = nablConferences.map((side) => tables[side].map((standing, index) => ({ standing, seed: index + 1 })));
  const pending = (): Postseason => ({ next, round, series, champion: null, runnerUp: null });
  round = 'Play-In · Opening games';
  const opening = seeds.map((s, i) => [pair(`${i}-78`, s[6], s[7], 1, 1), pair(`${i}-910`, s[8], s[9], 1, 1)]);
  if (next.length) return pending();
  round = 'Play-In · Final seed';
  const qualifier = opening.map(([top, bottom], i) =>
    pair(`${i}-8`, top.winner === top.home ? top.away : top.home, bottom.winner!, 1, 2));
  if (next.length) return pending();
  const qualified = seeds.map((s, i) => [...s.slice(0, 6),
    { ...opening[i][0].winner!, seed: 7 }, { ...qualifier[i].winner!, seed: 8 }]);
  const higher = (a: PlayoffSeed, b: PlayoffSeed) => a.seed < b.seed ? [a, b] as const : [b, a] as const;
  round = 'First Round';
  const first = qualified.map((s, side) => [[0, 7], [3, 4], [1, 6], [2, 5]].map(([a, b], i) => pair(`${side}-r1-${i}`, s[a], s[b], 7, 3)));
  if (next.length) return pending();
  round = 'Conference Semifinals';
  const semis = first.map((rows, side) => [0, 2].map((i) => pair(`${side}-r2-${i}`, ...higher(rows[i].winner!, rows[i + 1].winner!), 7, 4)));
  if (next.length) return pending();
  round = 'Conference Finals';
  const conferences = semis.map(([a, b], i) => pair(`${i}-r3`, ...higher(a.winner!, b.winner!), 7, 5));
  if (next.length) return pending();
  round = 'NABL Finals';
  const wonDivision = (seed: PlayoffSeed) => {
    const info = getNablClub(seed.standing.teamId)!;
    return Number(tables[info.conference].find((row) => getNablClub(row.teamId)?.division === info.division)?.teamId === seed.standing.teamId);
  };
  const headToHead = (a: PlayoffSeed, b: PlayoffSeed) => {
    const aId = a.standing.teamId, bId = b.standing.teamId;
    return regular.filter((g) => (g.homeTeamId === aId && g.awayTeamId === bId) || (g.homeTeamId === bId && g.awayTeamId === aId))
      .reduce((balance, g) => balance + (g.winnerTeamId === aId ? -1 : 1), 0);
  };
  const finalists = conferences.map((r) => r.winner!).sort((a, b) => b.standing.winPercentage - a.standing.winPercentage
    || headToHead(a, b) || wonDivision(b) - wonDivision(a) || b.standing.pointDifference - a.standing.pointDifference || a.standing.teamId.localeCompare(b.standing.teamId));
  next = [];
  const final = pair('finals', finalists[0], finalists[1], 7, 6);
  return { next, round, series, champion: final.winner ?? null,
    runnerUp: final.winner ? (final.winner === final.home ? final.away : final.home) : null };
}
