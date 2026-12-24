import { allStockClubs, competitions, firstOpeningName, originalOpeningRoster, leagueKeys, type LeagueKey } from '../data/competitions';
import { freeAgents } from '../data/freeAgents';
import type { CareerPortraits } from './careerPortraits';
import { seededDrawKey } from './competitionRules';
import { createSeededRng } from './rng';

/**
 * Names for people who arrive after a career starts.
 *
 * The first generators drew a given name and a family name at random, so two different people
 * regularly shared a full name. A career whose cohort carries `namesFrom` names every later arrival
 * from the lists below instead: each kind of arrival owns its own block of one fixed list and takes
 * a different position in it, so no two can match, and no list holds a name the old generators or
 * the stock rosters can produce. Nobody already in a save is renamed, and ids never change.
 *
 * These lists are part of every such career. College rosters, draft boards and academy intakes are
 * recomputed from them each time, so adding, removing or reordering an entry, or changing a stock
 * roster, renames people in existing careers. test/people-names.test.mjs pins the lists for that
 * reason; a deliberate change needs a new marker on the cohort instead.
 */

/** The first generators' lists. Old careers and every existing person's name still come from these. */
export const legacyGiven = ['Amari','Jalen','Elliot','Theo','Kian','Malachi','Jordan','Kobe','Micah','Isaiah','Rory','Luca','Callan','Toby','Owen','Hugo','Myles','Elijah','Avery','Levi','Harvey','Rio','Taylor','Nico'];
export const legacyFamily = ['Bennett','Ellison','Dawson','Okoye','Shaw','Morgan','Reed','Clarke','Parker','Nwosu','Griffin','Gibson','Boone','Eze','Kerr','Hale','Stewart','Reyes','Fletcher','Harrison','West','Carter','Lennox','Rowe'];
export const legacyCollegeGiven = 'Aaron|Adrian|Amari|Andre|Ashton|Blake|Brandon|Bryce|Caleb|Cam|Carter|Cedric|Cole|Damon|Darius|Devin|Eli|Elijah|Evan|Felix|Griffin|Isaac|Jamal|Jalen|Jared|Jeremy|Jonah|Jordan|Julian|Kendrick|Kyle|Leon|Malik|Marcus|Micah|Miles|Nate|Nolan|Omar|Parker|Quincy|Rafael|Reed|Riley|Samir|Tariq|Theo|Trent|Tyler|Victor|Zane'.split('|');
export const legacyCollegeFamily = 'Adams|Allen|Avery|Banks|Baxter|Bennett|Boone|Brooks|Calder|Carter|Cross|Davis|Dawson|Ellis|Emery|Finch|Ford|Foster|Gaines|Graves|Hall|Harris|Hayes|Hill|Holt|Irwin|James|King|Lane|Lewis|Mason|Mills|Moore|Nash|Owens|Parker|Perry|Reed|Reyes|Rhodes|Robins|Shaw|Scott|Stone|Taylor|Turner|Vance|West|White|Young|York'.split('|');

const generalGiven = [...legacyGiven, ...'Finley|Jude|Kai|Lewis|Zach|Ellis|Kofi|Emeka|Rhys|Ewan|Marlon|Declan|Idris|Joel|Mason|Noah|Oscar|Reece|Sami|Ezra|Hamza|Lamar|Niall|Omari|Silas|Milo|Arlo|Kwame|Jamie|Cody|Moses|Tobias'.split('|')];
const generalFamily = [...legacyFamily, ...'Adeyemi|Ashby|Balogun|Barlow|Bello|Brennan|Chambers|Coleman|Corbett|Danso|Dempsey|Farrow|Finnegan|Hartley|Holloway|Jarvis|Kamara|Keane|Langley|Lockwood|Marlowe|Mensah|Milburn|Oakley|Osei|Pemberton|Quigley|Radford|Renshaw|Sesay|Sinclair|Sterling|Thorne|Underwood|Vaughan|Wainwright|Whitlock|Winter|Yeboah|Fofana'.split('|')];
const collegeGiven = [...legacyCollegeGiven, ...'Alonzo|Antoine|Austin|Brady|Brock|Clayton|Colby|Corey|Dalton|Dante|Donovan|Drew|Emmett|Gavin|Hayden|Hunter|Ian|Jace|Javon|Josiah|Kaden|Keegan|Keith|Lamont|Landon|Lance|Logan|Lucas|Marshall|Max|Noah|Preston|Randall|Roman|Seth|Simon|Stefan|Trevor|Tristan|Troy|Wesley|Xavier|Zach|Zeke|Darnell|Abel|Barrett|Beau|Camden|Carson|Cooper|Dorian|Garrett|Jasper|Lincoln|Tanner|Braden|Conner|Emerson|Rowan|Wyatt'.split('|')];
const collegeFamily = [...legacyCollegeFamily, ...'Abernathy|Albright|Ambrose|Archer|Atwood|Beckett|Blackwell|Blanchard|Bolton|Bowman|Braddock|Bradshaw|Brantley|Bristow|Callahan|Carmichael|Carver|Castillo|Coates|Colvin|Conway|Copeland|Darby|Delgado|Denton|Dixon|Doyle|Draper|Driscoll|Dunbar|Eastman|Everett|Fairchild|Farrell|Fields|Fitzgerald|Frost|Garrison|Gentry|Gibbs|Glover|Greer|Hadley|Hammond|Hardin|Harlow|Hensley|Hodge|Holbrook|Hollis|Hooper|Horton|Huff|Kendall|Kimball|Kirby|Lambert|Larkin|Lyons|Maddox|McCoy|Merritt|Mosley|Newsome|Osborne|Pace|Patton|Paxton|Pennington|Pruitt|Rawlings|Redmond|Roper|Rutledge|Salazar|Sanford|Shields|Sloan|Spears|Stafford|Stanton|Stratton|Sutherland|Underhill|Vasquez|Vickers|Waller|Warner|Watkins|Whitaker|Whitfield|Wiley|Wilder|Womack|Woodard|Yates|Zimmerman'.split('|')];

/** Extra personal names for leagues whose stock rosters use up most of their own combinations. */
const localExtras: Partial<Record<LeagueKey, { first?: string[]; rest?: string[] }>> = {
  GBL: { first: ['Moritz', 'Lennart'] },
  BPL: { first: ['Kauê', 'Renato'] },
  APL: { first: ['Bautista', 'Santino'] },
  CPL: { rest: ['Zhiwei', 'Mingze', 'Ruilin', 'Kaiwen'] },
  JPL: { rest: ['Shota', 'Ryota', 'Kazuki', 'Yuma', 'Shun', 'Kosuke', 'Tomoya', 'Yusei'] },
};
/** The league whose names each overseas draft origin borrows, in the draft's own origin order. */
const overseasLeagues: LeagueKey[] = ['IB2', 'FPL', 'GBL', 'LPL', 'HBL', 'TSL', 'JPL', 'OPS', 'BPL', 'APL'];
/**
 * Combinations left out because a well-known real person or character carries the name, or one very close to it:
 * basketball players and coaches first, then people famous or notorious enough to be recognised. It was put
 * together from memory, one list at a time, and is not a complete screen: every list recombines common names,
 * so a name can still match someone. Each entry must be a combination one of the lists could otherwise form.
 * Opening-roster players who carried one of these names are renamed in data/openingNames.
 */
const leftOut = [
  // General list.
  'Mason Bennett|Lewis Morgan|Isaiah Whitlock|Jalen Coleman|Noah Carter|Marlon Stewart|Kai Parker|Lewis Gibson|Lewis Clarke',
  'Lewis Vaughan|Zach Parker|Zach Harrison|Ellis Harrison|Emeka Eze|Rhys Bennett|Rhys Morgan|Rhys Oakley|Ewan Stewart|Declan Bennett',
  'Joel Coleman|Joel Fletcher|Mason Lockwood|Mason Fletcher|Noah Reed|Noah Bennett|Noah Lennox|Oscar Harrison|Niall Morgan',
  'Niall Finnegan|Omari Sterling|Milo Parker|Milo Gibson|Kwame Yeboah|Kwame Vaughan|Jamie Morgan|Jamie Parker|Jamie Clarke|Jamie Reyes',
  'Jamie Langley|Cody Reed|Cody Gibson|Moses Morgan|Isaiah Coleman|Taylor Vaughan|Rory Underwood|Kai Kamara',
  // Either list: pairings that read as a joke.
  'Jace Pace|Riley Wiley|Cooper Hooper|Cooper Roper|Barrett Merritt|Garrett Merritt|Darnell Farrell|Dalton Bolton|Carter Carver',
  'Emerson Emery|Roman Bowman|Rowan Bowman|Camden Denton|Jasper Draper|Arlo Barlow|Arlo Farrow|Arlo Marlowe|Ellis Ellison',
  'Harvey Jarvis|Finley Finnegan|Marlon Marlowe|Marlon Barlow',
  // College list.
  'Antoine Davis|Aaron Bradshaw|Wesley Yates|Isaac Copeland|Brock Holt|Brock Turner|Clayton Moore|Corey Taylor|Corey Perry|Corey Davis',
  'Corey Glover|Corey Gaines|Corey Blackwell|Dante Hall|Dante Moore|Dante Allen|Dante Harris|Dante Taylor|Drew Scott|Drew Stanton|Drew Dixon',
  'Drew Lewis|Gavin Newsome|Hunter Hayes|Hunter King|Hunter Moore|Ian Hill|Ian Carmichael|Ian Watkins|Ian Foster|Josiah James|Josiah Harris',
  'Keegan Allen|Keith Allen|Keith Harris|Keith Scott|Keith Hodge|Keith Owens|Lamont Sanford|Lance Archer|Lance Moore|Lance Harris',
  'Landon Turner|Landon Carter|Lucas Scott|Lucas Glover|Lucas Vasquez|Marshall Allen|Marshall Taylor|Max Brooks|Max King|Max Carver',
  'Max Merritt|Max Foster|Max Hill|Max Holt|Noah Taylor|Noah Mills|Noah Davis|Noah Wiley|Noah Bowman|Preston Foster|Roman Atwood',
  'Seth Davis|Seth Allen|Simon Harris|Simon West|Simon Lane|Simon Yates|Simon Whitfield|Trevor Moore|Trevor Reed|Trevor Harris',
  'Trevor Lewis|Trevor Hall|Tristan Harris|Troy Bolton|Troy Hill|Troy Taylor|Troy Davis|Troy Carter|Troy Gentry|Troy Perry|Troy King',
  'Troy Lewis|Wesley Moore|Wesley Hall|Xavier Rhodes|Xavier Coates|Xavier Foster|Zach Allen|Zach Hill|Zach King|Zach Taylor|Zach Adams',
  'Zach Gentry|Zach Sanford|Carson Foster|Dorian Yates|Lincoln Lewis|Tanner Scott|Tanner Hall|Tanner Banks|Rowan Blanchard',
  'Austin Hooper|Austin Pruitt|Austin Wiley|Austin Hill|Austin Scott|Austin Reed|Abel Salazar|Alonzo Harris|Alonzo Brooks|Antoine Mason',
  'Antoine Young|Colby Lewis|Dalton Harris|Donovan Lewis|Hayden Davis|Hayden White|Stefan Holt|Cam Archer|Jamal Bowman|Jamal Mosley',
  'Jamal Warner|Bryce Callahan|Bryce Gibbs|Devin Conway|Marcus Dixon|Marcus Spears|Brandon Dixon|Brandon Copeland|Brandon McCoy',
  'Brandon Fields|Brandon Bowman|Brandon Garrison|Brandon Vasquez|Brandon Stanton|Brandon Darby|Riley Dixon|Aaron Spears|Aaron Colvin',
  'Ashton Gibbs|Jalen Gibbs|Cedric Glover|Caleb Brantley|Jeremy Hammond|Jeremy Pruitt|Jeremy Doyle|Jordan Hooper|Jordan Lyons',
  'Jordan Pruitt|Jordan Woodard|Jordan Yates|Jordan Zimmerman|Jordan Callahan|Trent Zimmerman|Elijah McCoy|Andre Patton|Omar Salazar',
  'Victor Salazar|Victor Vasquez|Malik Dunbar|Malik Osborne|Nate Bowman|Nate Blackwell|Tyler Lyons|Tyler Fitzgerald|Tyler Hadley|Tyler Shields',
  'Jonah Bolton|Miles Copeland|Ian Copeland|Trent Copeland|Jace Everett|Javon Carter|Randall Graves|Darnell Turner|Beau Scott|Beau Bennett',
  'Braden Huff|Donovan Patton|Donovan Carter|Donovan Osborne|Hunter Foster|Ian Taylor|Ian Banks|Lance Whitaker|Lucas Adams|Marshall Fields',
  'Max Hall|Noah Adams|Noah Cross|Preston Brooks|Simon Taylor|Simon King|Simon Shaw|Simon Hill|Simon Calder|Simon Ambrose|Simon Doyle',
  'Simon Hooper|Simon Kirby|Simon Conway|Trevor Davis|Trevor Ford|Troy Baxter|Troy Dixon|Wyatt Nash|Malik Dixon|Brandon Hammond',
  // North America.
  'Adrian Young|Adrian Banks|Malik Allen|Malik Ellison|Damon Allen|Amari Allen|Reuben Foster|Harlan Ellison',
  // Spain, both tiers.
  'Sergio Herrera|Sergio Vega|Javier Zamora|Javier Ibarra|Javier Ortega|Nicolás Paz|Víctor Paz|Álvaro Soler|Álvaro Díaz|Bruno Díaz',
  'Félix Díaz|Emilio Herrera|Héctor Delgado|Jaime Lozano|Jorge Blanco|Jorge Linares|Jorge Pardo|Mario Delgado|Mario Morales|Mario Marín',
  'Rubén Blanco|Rubén Pardo|Ángel Delgado|Ángel Garrido|Abel Ruiz',
  // The continental league, France and Germany.
  'Dario Silva|Hannes Wolf|Oskar Fischer|Hugo Girard|Jules Dumont|Rémi Martin|Simon Thomas|Simon Dumont|Émile Henry|Émile Roux|Émile Noël',
  'Émile Olivier|David Graf|David Weber|David Lange|David Hahn|David Adler|Emil Fischer|Emil Wolf|Oskar Lange|Paul Neumann|Paul Zimmer',
  'Paul Ritter|Paul Meier',
  // Italy, Türkiye, Lithuania and Greece.
  'Paolo Rossi|Marco Rossi|Carlo Rossi|Bruno Rossi|Bruno Conti|Paolo Conti|Carlo Conti|Ivan Conti|Valerio Conti|Luca Pellegrini',
  'Toni Orlando|Paolo Grassi|Riccardo Ferri|Toni Esposito|Paolo Bellini|Cem Yılmaz|Mert Demir|Ali Koç|Yusuf Demir|Gökhan Keskin',
  'Sinan Kurt|Hakan Demir|Jonas Kazlauskas|Tadas Ivanauskas|Nikos Pappas|Vasilis Karras|Vasilis Karas|Giorgos Rallis|Dimitris Rallis',
  'Ioannis Rallis|Christos Pappas|Alexis Pappas|Andreas Georgiou|Elias Iliadis|Kostas Karras|Nikos Nikolaidis',
  // Brazil and Argentina.
  'Diego Costa|Diego Alves|Diego Lopes|André Gomes|André Silva|André Santos|André Dias|Breno Lopes|Eduardo Costa|Eduardo Silva',
  'Eduardo Campos|Eduardo Gomes|Heitor Pereira|João Pereira|João Gomes|João Vieira|João Campos|Lucas Lima|Lucas Silva|Lucas Dias',
  'Lucas Gomes|Murilo Mendes|Rafael Silva|Rafael Ramos|Rafael Mendes|Tiago Silva|Tiago Mendes|Tiago Santos|Tiago Nunes|Renato Barros',
  'Renato Machado|Renato Rocha|Pablo Escobar|Marcos Alonso|Emiliano Martínez|Andrés Escobar|Andrés Gómez|Andrés López|Andrés Cáceres',
  'Cristian Benítez|Diego López|Diego Martínez|Diego Gómez|Diego Alonso|Diego Aguirre|Diego Domínguez|Diego Rivero|Emiliano Aguirre',
  'Facundo Ferreyra|Federico López|Gonzalo Martínez|Gonzalo Vega|Ignacio Escobar|Joaquín Alonso|Marcos López|Nicolás Domínguez',
  'Nicolás Aguirre|Nicolás Ferreyra|Pablo López|Pablo Rivero|Lucas Martínez',
  // Australia.
  'Aaron Gordon|Callum Wilson|Callum Lawson|George Martin|George Kelly|George Reed|George Abbott|Isaac Parker|Jack Wilson|Jack Kelly',
  'Jack Campbell|Jack Reed|Jack Dawson|Kieran Reed|Liam Martin|Liam Lawson|Liam Dawson|Nate Parker|Oliver Reed|Ryan Kelly|Ryan Harris|Ryan Evans',
  // Korea, China and Japan, family name first.
  'Park Seo-jun|Kim Dong-hyun|Kim Min-jun|Lee Jun-ho|Kim Ji-hun|Lee Ji-hun|Park Ji-hun|Kim Hyeon-woo|Lee Hyeon-woo|Kim Seong-min',
  'Lee Seong-min|Cha Tae-hyun|Kang Tae-hyun|Kim Tae-hyun|Lee Tae-hyun|Kim Jun-ho|Jung Jun-ho|Kim Si-woo|Kim Ji-ho|Kim Seung-ho',
  'Shin Seung-ho|Baek Seung-ho|Hwang Jun-ho|Lim Dong-hyun|Kim Ho-jin|Lin Wei|Ma Jian|Wang Wei|Liu Wei|Sun Jun|Wang Hao|Zhang Hao|Ma Jun',
  'Wang Ming|Liu Tao|Wang Tao|Zhou Tao|Yang Wei|Li Jian|Yang Jian|Li Chen|Guo Tao|Deng Wei|Jiang Wei|Lu Wei|Han Jian|Xu Wei|Xu Ming',
  'Huang Wei|Huang Bowen|Zhang Yifan|Chen Zihan|Wang Zixuan|Yang Hao|Chen Hao|Lin Hao|Zhang Jun|Lin Jun|Guo Wei|Sun Wei|Sun Hao|Sun Jian',
  'Liu Bowen|Zhang Hanyu|Suzuki Yuma|Endo Akira|Ito Makoto|Hasegawa Makoto|Kobayashi Makoto|Saito Takumi|Nakamura Tomoya|Nakamura Kosuke',
  'Suzuki Daichi|Suzuki Akira|Suzuki Hiroki|Sato Shun|Sato Naoki|Takahashi Yuki|Takahashi Kaito|Watanabe Akira|Watanabe Shota|Kato Kazuki',
  'Kobayashi Yuki|Kobayashi Akira|Kobayashi Naoki|Matsuda Shota|Matsuda Riku|Matsuda Naoki|Mori Akira|Mori Tomoya|Abe Hiroki|Abe Yuki',
  'Fujita Makoto|Hasegawa Hiroki|Hasegawa Kenta|Hasegawa Tomoya|Hayashi Daichi|Ogawa Makoto|Saito Yuki|Saito Makoto|Saito Kosuke',
  'Ito Hiroki|Ito Shun|Ito Ryota|Tanaka Naoki',
].flatMap((group) => group.split('|'));

const seasonalSlots = 24;
const coverSlots = 512;
const coverPerSeason = 16;
const collegePlaces = 960;

type Parts = { first: readonly string[]; rest: readonly string[]; allowed: ReadonlySet<string> };
type Spaces = {
  /** Free combinations of each league's own name parts. Britain has none: its academy uses the general list. */
  local: Partial<Record<LeagueKey, Parts>>;
  general: Parts;
  /** Seasons before the general list's yearly block starts again. */
  seasons: number;
  college: Parts;
  /** Occupants of one college roster place before its names start again. */
  generations: number;
};
let built: Spaces | undefined;

function nameParts(league: LeagueKey) {
  const first = new Set<string>(), rest = new Set<string>();
  // Always the first names: these lists are part of careers that began before some players were renamed.
  for (const club of competitions[league].teams) for (const player of originalOpeningRoster(club.id)) {
    const full = firstOpeningName(player);
    // Stock rosters mark a repeated name with a trailing initial ("J."); it is not part of the name.
    const name = full.replace(/ [A-Z]\.$/, '');
    const cut = name.indexOf(' ');
    if (cut <= 0 || cut === name.length - 1) continue;
    first.add(name.slice(0, cut));
    rest.add(name.slice(cut + 1));
  }
  for (const name of localExtras[league]?.first ?? []) first.add(name);
  for (const name of localExtras[league]?.rest ?? []) rest.add(name);
  return { first: [...first].sort(), rest: [...rest].sort() };
}

/** Every pairing of two name parts, less the ones that would repeat a part ("Lukas Lukas"). */
const product = (first: readonly string[], rest: readonly string[]) =>
  first.flatMap((a) => rest.filter((b) => b !== a).map((b) => `${a} ${b}`));

function build(): Spaces {
  // Nothing new may match a stock player, an opening free agent, or anything the first generators can draw.
  const barred = new Set<string>([
    ...allStockClubs.flatMap((club) => originalOpeningRoster(club.id).map(firstOpeningName)),
    ...freeAgents.map((player) => player.name),
    ...product(legacyGiven, legacyFamily),
    ...product(legacyCollegeGiven, legacyCollegeFamily),
    ...leftOut,
  ]);
  const local: Spaces['local'] = {};
  const recombined = new Set<string>();
  // Leagues that share a language share name parts. A combination belongs to the first league that can form it,
  // so a draft class and an academy in the same career never draw the same one.
  const claimed = new Set<string>();
  for (const league of leagueKeys) {
    if (league === 'BSBL') continue;
    const { first, rest } = nameParts(league);
    const all = product(first, rest);
    for (const name of all) recombined.add(name);
    const allowed = new Set(all.filter((name) => !barred.has(name) && !claimed.has(name)));
    for (const name of allowed) claimed.add(name);
    local[league] = { first, rest, allowed };
  }
  const open = (name: string) => !barred.has(name) && !recombined.has(name);
  const general = new Set(product(generalGiven, generalFamily).filter(open));
  const college = new Set(product(collegeGiven, collegeFamily).filter((name) => open(name) && !general.has(name)));
  return {
    local,
    general: { first: [...new Set(generalGiven)], rest: [...new Set(generalFamily)], allowed: general },
    college: { first: [...new Set(collegeGiven)], rest: [...new Set(collegeFamily)], allowed: college },
    seasons: Math.floor((general.size - coverSlots - allStockClubs.length) / seasonalSlots),
    generations: Math.floor(college.size / collegePlaces),
  };
}
const spaces = () => built ??= build();

function shuffled(names: readonly string[], salt: string) {
  const out = [...names];
  const rng = createSeededRng(seededDrawKey('people-names', salt));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const orders = new Map<string, string[]>();
/**
 * One career's order for a list. Both name parts are shuffled by the career's seed and then stepped
 * through together, so every allowed combination appears exactly once and neighbours differ in both
 * parts. People who arrive together (a college team, a prospect class) take neighbouring positions.
 */
function ordered(key: string, parts: Parts, seed: number) {
  const id = `${key}|${seed}`;
  let names = orders.get(id);
  if (!names) {
    const first = shuffled(parts.first, `${seed}:${key}:first`), rest = shuffled(parts.rest, `${seed}:${key}:rest`);
    const shared = gcd(first.length, rest.length), span = first.length * rest.length / shared;
    names = [];
    for (let shift = 0; shift < shared; shift++) for (let step = 0; step < span; step++) {
      const name = `${first[step % first.length]} ${rest[(step + shift) % rest.length]}`;
      if (parts.allowed.has(name)) names.push(name);
    }
    if (orders.size >= 96) orders.clear();
    orders.set(id, names);
  }
  return names;
}
const at = (names: readonly string[], index: number) => names[((index % names.length) + names.length) % names.length];

export type NamedCohort = CareerPortraits & { namesFrom: number };
/** Whether someone arriving in `entrySeason` belongs to the part of the career that uses these lists. */
export function usesNewNames(cohort: CareerPortraits | undefined, entrySeason: number): cohort is NamedCohort {
  return cohort?.namesFrom !== undefined && Math.max(1, entrySeason) >= cohort.namesFrom;
}

function seasonal(cohort: NamedCohort, season: number, slot: number) {
  const { general, seasons } = spaces();
  return at(ordered('general', general, cohort.seed), ((Math.max(1, season) - 1) % seasons) * seasonalSlots + slot);
}

/** A college player, by team (0 to 95), roster place (0 to 9) and how many players held the place before. */
export function collegeName(cohort: NamedCohort, team: number, place: number, generation: number) {
  const { college, generations } = spaces();
  return at(ordered('college', college, cohort.seed), team * 10 + place + collegePlaces * (generation % generations));
}

/** An overseas draft prospect, by origin (the draft's own order) and birth year. */
export function overseasName(cohort: NamedCohort, origin: number, birthYear: number) {
  const league = overseasLeagues[origin], parts = league && spaces().local[league];
  return parts?.allowed.size ? at(ordered(`local:${league}`, parts, cohort.seed), Math.max(0, birthYear - 2000)) : undefined;
}

/** One of the ten prospects in a season's free-agent class. */
export const prospectName = (cohort: NamedCohort, season: number, index: number) => seasonal(cohort, season, index % 10);

/**
 * One of a season's four academy prospects. Britain draws from the general list. Every other league
 * recombines its own name parts, and only in a career that never used the first generator there,
 * which drew from those same combinations.
 */
export function academyName(cohort: CareerPortraits | undefined, league: LeagueKey, season: number, index: number) {
  if (!usesNewNames(cohort, season)) return undefined;
  if (league === 'BSBL') return seasonal(cohort, season, 10 + index % 4);
  const parts = spaces().local[league];
  return cohort.namesFrom === 1 && parts?.allowed.size
    ? at(ordered(`local:${league}`, parts, cohort.seed), (Math.max(1, season) - 1) * 4 + index % 4) : undefined;
}

/** A stand-in signed for a club its manager has just left. */
export const caretakerName = (cohort: NamedCohort, season: number, index: number) => seasonal(cohort, season, 14 + index % 10);

/** A short-term signing for a rival short of players. `inUse` holds every name already in the league and its market. */
export function coverName(cohort: NamedCohort, season: number, ordinal: number, inUse: ReadonlySet<string>) {
  const { general, seasons } = spaces();
  const names = ordered('general', general, cohort.seed);
  const cover = (probe: number) => at(names, seasons * seasonalSlots + ((Math.max(1, season) - 1) * coverPerSeason + ordinal + probe) % coverSlots);
  for (let probe = 0; probe < coverSlots; probe++) if (!inUse.has(cover(probe))) return cover(probe);
  return cover(0);
}

/** A rival club's general manager. Only a career that began with these lists uses them, so no manager is renamed. */
export function clubManagerName(cohort: CareerPortraits | undefined, clubId: string) {
  if (cohort?.namesFrom !== 1) return undefined;
  const index = allStockClubs.findIndex((club) => club.id === clubId);
  const { general, seasons } = spaces();
  return index < 0 ? undefined : at(ordered('general', general, cohort.seed), seasons * seasonalSlots + coverSlots + index);
}

/** The lists themselves, for tests that pin them: every allowed name, and one career's order of them. */
export function nameLists(seed: number) {
  const { local, general, college, seasons, generations } = spaces();
  const lists: Record<string, string[]> = { general: ordered('general', general, seed), college: ordered('college', college, seed) };
  for (const league of leagueKeys) if (local[league]) lists[`local:${league}`] = ordered(`local:${league}`, local[league], seed);
  // A left-out name no list could form is a spelling mistake in the screen.
  const formed = new Set([general, college, ...Object.values(local)].flatMap((parts) => product(parts.first, parts.rest)));
  return { lists, seasons, generations, leftOut, unformed: leftOut.filter((name) => !formed.has(name)) };
}
