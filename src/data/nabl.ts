import { seededDrawKey } from '../game/competitionRules';
import { nablIdentity } from './nablIdentity';
import { clubCrestImage } from '../game/clubCrests';
import { seedShootingRatings } from '../game/playerSkills';
import type { Fixture, Player, Team } from '../types/basketball';

export const nablConferences = ['East', 'West'] as const;
export type NABLConference = typeof nablConferences[number];
// Each club is [city, nickname, id, scoreboard code, colour]. The id is saved in careers and never shown; the code is only shown.
const divisions = [
  ['Atlantic', [
    ['Boston', 'Foundry', 'bos', 'BOF', '#1A827A'], ['New York', 'Sentinels', 'nyk', 'NYS', '#2563EB'],
    ['Brooklyn', 'Switchbacks', 'brk', 'BKS', '#8B5CF6'], ['Philadelphia', 'Keystones', 'phi', 'PHK', '#D0405D'], ['Toronto', 'Northwind', 'tor', 'TON', '#B93AA4'],
  ]],
  ['Central', [
    ['Chicago', 'Railhawks', 'chi', 'CHR', '#D35424'], ['Cleveland', 'Forge', 'cle', 'CLF', '#B88130'],
    ['Detroit', 'Riveters', 'det', 'DTR', '#2563AE'], ['Indianapolis', 'Apex', 'ind', 'INA', '#8C5DD1'], ['Milwaukee', 'Harborlights', 'mil', 'MLH', '#29896B'],
  ]],
  ['Southeast', [
    ['Atlanta', 'Flight', 'atl', 'ATF', '#B569D7'], ['Charlotte', 'Crown', 'cha', 'CLC', '#188A98'],
    ['Miami', 'Riptide', 'mia', 'MIR', '#DC477E'], ['Orlando', 'Comets', 'orl', 'OCM', '#5B7DF1'], ['Washington', 'District', 'was', 'WSD', '#4164AF'],
  ]],
  ['Northwest', [
    ['Denver', 'Summit', 'den', 'DNS', '#8F61CD'], ['Minneapolis', 'Frost', 'min', 'MNF', '#419DC1'],
    ['Oklahoma City', 'Outriders', 'okc', 'OKO', '#CB632C'], ['Portland', 'Evergreens', 'por', 'PTE', '#22856A'], ['Salt Lake City', 'Canyons', 'slc', 'SLC', '#A65839'],
  ]],
  ['Pacific', [
    ['San Francisco', 'Fogline', 'sfo', 'SFF', '#216AA0'], ['Los Angeles', 'Goldrush', 'lag', 'LAG', '#BA8A23'],
    ['Los Angeles', 'Neon', 'lan', 'LAN', '#BA4BC0'], ['Phoenix', 'Mirage', 'phx', 'PXM', '#DD652E'], ['Sacramento', 'Redwoods', 'sac', 'SCR', '#31855A'],
  ]],
  ['Southwest', [
    ['Dallas', 'Crosswinds', 'dal', 'DLC', '#3A77AB'], ['Houston', 'Launch', 'hou', 'HSL', '#BA415B'],
    ['Memphis', 'Bluff', 'mem', 'MMB', '#4E85CF'], ['New Orleans', 'Brass', 'nol', 'NOB', '#B48131'], ['San Antonio', 'Alamos', 'sat', 'SAA', '#377B80'],
  ]],
] as const;

export const nablClubs = divisions.flatMap(([division, clubs], i) => clubs.map(([city, nickname, slot, shortName, primaryColor], j) =>
  ({ id: `nabl-${slot}`, city, nickname, shortName, primaryColor, division,
    conference: nablConferences[Math.floor(i / 3)], divisionIndex: i, slot: j })));
const clubIndex = new Map(nablClubs.map((club) => [club.id, club]));
export const getNablClub = (id: string) => clubIndex.get(id);
const given = ['Adrian', 'Amari', 'Bennett', 'Calvin', 'Damon', 'Desmond', 'Elias', 'Emery', 'Felix', 'Griffin', 'Harlan', 'Isaiah', 'Jaden', 'Jamal', 'Jonah', 'Kareem', 'Kellan', 'Leon', 'Lorenzo', 'Malik', 'Marcel', 'Micah', 'Nolan', 'Omar', 'Quentin', 'Rafael', 'Reuben', 'Ronan', 'Soren', 'Tariq'];
const family = ['Avery', 'Baxter', 'Cross', 'Dalton', 'Ellison', 'Foster', 'Graves', 'Harper', 'Ives', 'Jensen', 'Kerr', 'Lang', 'McCrae', 'Nash', 'Okafor', 'Price', 'Quinn', 'Rhodes', 'Sutton', 'Travers', 'Ulmer', 'Vance', 'Walker', 'Young', 'Zeller', 'Reyes', 'DaCosta', 'Marchand', 'Banks', 'Parker', 'Allen'];
const positions = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
const archetypes = ['Floor General', 'Sharpshooter', 'Two-Way Wing', 'Stretch Big', 'Rim Protector', 'Sixth Man',
  'Slasher', 'Lockdown Defender', 'Glass Cleaner', 'Playmaking Big', 'Veteran Leader', 'Raw Prospect'] as const;

export const nablTeams: Team[] = nablClubs.map((club, index) => {
  const reputation = 64 + seededDrawKey(club.id, 'reputation') % 22;
  const [secondaryColor, tertiaryColor] = nablIdentity[club.id];
  const name = `${club.city} ${club.nickname}`;
  return {
    ...club, name, nation: club.city === 'Toronto' ? 'Canada' : 'United States',
    secondaryColor, tertiaryColor, reputation, foundedYear: 1965 + (index * 11) % 39,
    identity: `${club.conference} Conference · ${club.division} Division`, championships: reputation >= 79 ? (index % 4) + 1 : 0,
    historicPlayers: [], legacyStory: `${club.city} competes in the ${club.division} Division.`,
    playStyle: ['Balanced Team Basketball', 'Transition Scoring', 'Star-led Half Court', 'Three-Point Heavy', 'Defence and Rebounding'][index % 5],
    record: { wins: 0, losses: 0 }, logoUrl: clubCrestImage({ ...club, name, secondaryColor }),
    roster: Array.from({ length: 12 }, (_, i): Player => {
      const id = `${club.id}-p${i + 1}`;
      const draw = (field: string) => seededDrawKey(id, field);
      const overall = (i < 5 ? 75 : i < 10 ? 68 : 65) + Math.floor((reputation - 64) / 4) + draw('rating') % 8;
      const age = i === 11 ? 19 + draw('age') % 3 : i === 10 ? 32 + draw('age') % 4 : 22 + draw('age') % 10;
      return seedShootingRatings({ id, name: `${given[(index * 7 + i * 11) % given.length]} ${family[(index * 13 + (i + 1) * 17) % family.length]}`,
        age, position: positions[i % 5], role: i < 5 ? 'Starter' : i < 10 ? 'Rotation' : i === 10 ? 'Depth' : 'Prospect',
        archetype: archetypes[i], overall, potential: Math.min(96, overall + (age < 24 ? 6 + draw('upside') % 8 : age < 30 ? 1 + draw('upside') % 4 : 0)),
        morale: 67 + draw('morale') % 15, form: 66 + draw('form') % 13 });
    }),
  };
});

/** 2 vs each opponent, 2 extra vs division, 1 or 2 extra vs conference. Venue-balanced 41/41. */
export function createNablSchedule(season = 1): Fixture[] {
  const pairs: Array<Array<[string, string]>> = [];
  let rotation = nablClubs.map(({ id }) => id);
  for (let n = 0; n < 29; n++) {
    const round: [string, string][] = Array.from({ length: 15 }, (_, j) => {
      const pair: [string, string] = [rotation[j], rotation[29 - j]];
      return n % 2 ? [pair[1], pair[0]] : pair;
    });
    pairs.push(round);
    rotation = [rotation[0], rotation[29], ...rotation.slice(1, -1)];
  }
  const normal = [...pairs, ...pairs.map((round) => round.map(([h, a]): [string, string] => [a, h]))];
  const extra: Array<[string, string]> = [];
  for (const a of nablClubs) for (const b of nablClubs) {
    if (a.id === b.id || a.conference !== b.conference) continue;
    if (a.divisionIndex === b.divisionIndex) extra.push([a.id, b.id]);
    else if ((a.divisionIndex % 3 + 1) % 3 === b.divisionIndex % 3) {
      extra.push([a.id, b.id]);
      if ((b.slot - a.slot + 5 + season % 5) % 5 < 3) extra.push([b.id, a.id]);
    }
  }
  const bonus: typeof pairs = [];
  const occupied: Set<string>[] = [];
  for (const pair of extra) {
    let round = occupied.findIndex((used) => !used.has(pair[0]) && !used.has(pair[1]));
    if (round < 0) { round = bonus.length; bonus.push([]); occupied.push(new Set()); }
    bonus[round].push(pair); occupied[round].add(pair[0]); occupied[round].add(pair[1]);
  }
  if (season % 2 === 0) normal.reverse();
  const combined = normal.flatMap((round, i) => [
    round, ...bonus.slice(Math.floor(i * bonus.length / normal.length), Math.floor((i + 1) * bonus.length / normal.length)),
  ]);
  return combined.flatMap((games, i) => games.map(([homeTeamId, awayTeamId], j) =>
    ({ id: `nabl-s${season}-r${i + 1}-g${j + 1}`, round: i + 1, homeTeamId, awayTeamId })));
}
