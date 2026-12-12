import { createSeasonFixtures } from '../data/fixtures';
import { formatForNationalKey, type NationalKey } from '../data/nationalFormats';
import type { Fixture } from '../types/basketball';

type Pair = [string, string];
function placeRounds(games: Pair[]) {
  const rounds: Pair[][] = [];
  const used: Set<string>[] = [];
  for (const game of games) {
    let pos = used.findIndex((set) => !set.has(game[0]) && !set.has(game[1]));
    if (pos < 0) { pos = used.length; used.push(new Set()); rounds.push([]); }
    used[pos].add(game[0]); used[pos].add(game[1]); rounds[pos].push(game);
  }
  return rounds;
}

function regularDraw(ids: string[], loops: number) {
  const fixtures = createSeasonFixtures(ids);
  const rounds: Pair[][] = Array.from({ length: (ids.length-1)*2 }, () => []);
  for (const f of fixtures) rounds[f.round-1].push([f.homeTeamId, f.awayTeamId]);
  return Array.from({length:loops}, () => rounds).flat();
}

function cyclicHome(group: string[]) {
  const games: Pair[] = [];
  const n = group.length, half = Math.floor((n-1)/2);
  for(let i=0;i<n;i++) {
    for(let j=1;j<=half;j++) games.push([group[i],group[(i+j)%n]]);
    if(n%2===0 && i<n/2) games.push([group[i],group[i+n/2]]);
  }
  return games;
}

export function nationalSchedule(key: NationalKey, season: number, base: string[], lastStandings?: readonly string[]): Fixture[] {
  const rule = formatForNationalKey(key);
  const shift = (season-1) % base.length;
  const ids = [...base.slice(shift), ...base.slice(0,shift)];
  let rounds = regularDraw(ids, rule.schedule === 'korea' ? 3 : rule.schedule === 'four' ? 2 : 1);
  let extra: Pair[] = [];
  if (rule.schedule === 'china') {
    const ranked = lastStandings?.filter((id) => base.includes(id)) ?? [];
    const ranking = new Set(ranked).size === base.length ? ranked : base;
    const groups: string[][] = [[],[],[],[]];
    ranking.forEach((id, i) => groups[Math.floor(i/4)%2 === 0 ? i%4 : 3-i%4].push(id));
    for (const group of groups) for (const host of group) for (const guest of group) {
      if (host !== guest) extra.push([host,guest]);
    }
  } else if (rule.schedule === 'oceania') {
    extra = cyclicHome(ids);
    for (let i=0;i<ids.length;i++) for(let d=1;d<=3;d++) extra.push([ids[i],ids[(i+d)%ids.length]]);
  } else if (rule.schedule === 'japan') {
    const rotated = (group: string[]) => [...group.slice(shift%13), ...group.slice(0,shift%13)];
    const east = rotated(base.slice(0,13)), west = rotated(base.slice(13));
    const domestic: Pair[] = [];
    for (const group of [east,west]) {
      for (const h of group) for (const a of group) if (a!==h) domestic.push([h,a]);
      domestic.push(...cyclicHome(group));
    }
    // Intradivision byes are scheduling slots, not missing fixtures.
    rounds = placeRounds(domestic);
    for(let i=0;i<13;i++) for(let offset=0;offset<13;offset++) {
      const e = east[i], w = west[(i+offset)%13];
      extra.push(offset<6 ? [e,w] : [w,e]);
      if(offset!==0 && offset!==6) extra.push(offset<6 ? [w,e] : [e,w]);
    }
  }
  const bonus = placeRounds(extra);
  const groups = rounds.flatMap((round,i) => [round, ...bonus.slice(
    Math.floor(i*bonus.length/rounds.length), Math.floor((i+1)*bonus.length/rounds.length))]);
  return groups.flatMap((games,i) => games.map(([homeTeamId,awayTeamId],j) => ({
    id:`${key.toLowerCase()}-s${season}-r${i+1}-g${j+1}`, round:i+1, homeTeamId, awayTeamId,
  })));
}
