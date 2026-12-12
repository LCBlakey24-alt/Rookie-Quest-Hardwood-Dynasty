import { clubCrestImage } from '../game/clubCrests';
import { seededDrawKey } from '../game/competitionRules';
import { seedShootingRatings } from '../game/playerSkills';
import type { Nation, Player, Team } from '../types/basketball';

type ClubSpec = [city: string, name: string, short: string, colour: string, nation?: Nation];
const iberia: ClubSpec[] = [
  ['Madrid', 'Centinelas', 'MDC', '#AA7637'], ['Barcelona', 'Tramuntana', 'BCT', '#4F69B1'],
  ['Valencia', 'Torres', 'VLT', '#DB7548'], ['Málaga', 'Mareas', 'MGM', '#3E9E83'],
  ['Bilbao', 'Forjadores', 'BLF', '#7957AC'], ['Vitoria', 'Aceros', 'VTA', '#3A78BD'],
  ['Badalona', 'Embarcaderos', 'BDE', '#578945'], ['Manresa', 'Martillos', 'MSM', '#C05B43'],
  ['Zaragoza', 'Relámpagos', 'ZZR', '#9762CB'], ['Murcia', 'Lumbres', 'MUL', '#B1496B'],
  ['Granada', 'Cumbres', 'GRC', '#B14F49'], ['Santiago', 'Caminantes', 'STC', '#345C9C'],
  ['Tenerife', 'Ceniza', 'TFC', '#825BBC'], ['Las Palmas', 'Alisios', 'LPA', '#B68B30'],
  ['Lleida', 'Halcones', 'LDH', '#488EAF'], ['Burgos', 'Bastión', 'BGB', '#B55177'],
  ['Girona', 'Gárgolas', 'GRG', '#BA6B39'], ['Andorra la Vella', 'Picos', 'ADP', '#3D967F', 'Andorra'],
];
const continental: ClubSpec[] = [
  ['Lisbon', 'Navigators', 'LSN', '#299B93', 'Portugal'], ['Paris', 'Monuments', 'PRM', '#8863C4', 'France'],
  ['Lyon', 'Silk', 'LYS', '#A64575', 'France'], ['Monaco', 'Harbour', 'MOH', '#3D83BC', 'Monaco'],
  ['Berlin', 'Transit', 'BET', '#C7773A', 'Germany'], ['Munich', 'Isar', 'MUI', '#61915B', 'Germany'],
  ['Milan', 'Spindles', 'MIS', '#B74361', 'Italy'], ['Bologna', 'Porticoes', 'BLP', '#CC7744', 'Italy'],
  ['Athens', 'Marble', 'ATM', '#358A85', 'Greece'], ['Piraeus', 'Beacons', 'PIB', '#8D57A7', 'Greece'],
  ['Istanbul', 'Straits', 'ISS', '#AD7838', 'Türkiye'], ['Izmir', 'Gulf', 'IZG', '#BA4D60', 'Türkiye'],
  ['Belgrade', 'Confluence', 'BEC', '#417BBC', 'Serbia'], ['Ljubljana', 'Dragons', 'LJD', '#488462', 'Slovenia'],
  ['Kaunas', 'Current', 'KAC', '#688C43', 'Lithuania'], ['Riga', 'Amber', 'RIA', '#BC7A2F', 'Latvia'],
  ['Zagreb', 'Forges', 'ZAF', '#B05073', 'Croatia'], ['Prague', 'Spire', 'PRS', '#526DAF', 'Czechia'],
  ['Bucharest', 'Arches', 'BUA', '#6B57B8', 'Romania'], ['Brussels', 'Mosaic', 'BRM', '#498DA6', 'Belgium'],
];
const names = [
  ['Adrián', 'Álvaro', 'Bruno', 'Darío', 'Emilio', 'Félix', 'Gael', 'Hugo', 'Íñigo', 'Javier', 'Leo', 'Mateo', 'Nicolás', 'Óscar', 'Pablo', 'Raúl', 'Sergio', 'Tomás', 'Víctor'],
  ['Anton', 'Bastien', 'Cédric', 'Dario', 'Elias', 'Florian', 'Goran', 'Hannes', 'Ilias', 'Julien', 'Kostas', 'Luka', 'Marek', 'Niko', 'Oskar', 'Pascal', 'Rasmus', 'Stefan', 'Tomas'],
];
const surnames = [
  ['Alba', 'Bello', 'Cano', 'Díaz', 'Egea', 'Ferrer', 'Galán', 'Herrera', 'Ibarra', 'Jaén', 'Lara', 'Moya', 'Nieto', 'Ortega', 'Paz', 'Roca', 'Soler', 'Tejada', 'Vega', 'Vidal', 'Zamora', 'Nadal', 'Ríos'],
  ['Abbadi', 'Bauer', 'Costa', 'Dobrev', 'Eriksen', 'Fischer', 'Gallo', 'Horvat', 'Ivanić', 'Janssen', 'Keller', 'Lebrun', 'Matic', 'Novak', 'Olsen', 'Petrov', 'Rossi', 'Silva', 'Todorov', 'Ucar', 'Voss', 'Wolf', 'Yilmaz'],
];
const positions = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
const playStyles = ['Balanced Team Basketball', 'Transition Scoring', 'Star-led Half Court', 'Three-Point Heavy', 'Defence and Rebounding'];
const archetypes: Player['archetype'][] = ['Floor General', 'Sharpshooter', 'Two-Way Wing', 'Stretch Big', 'Rim Protector', 'Sixth Man',
  'Slasher', 'Lockdown Defender', 'Glass Cleaner', 'Playmaking Big', 'Veteran Leader', 'Raw Prospect'];

function stockClubs(specs: ClubSpec[], tag: 'ibl' | 'ecl'): Team[] {
  const pool = Number(tag === 'ecl');
  return specs.map(([city, nickname, shortName, primaryColor, nation = 'Spain'], i) => {
    const id = `${tag}-${shortName.toLowerCase()}`;
    const name = `${city} ${nickname}`;
    const reputation = 64 + seededDrawKey(id, 'reputation') % 24;
    const secondaryColor = '#121a2c';
    return { id, city, name, shortName, nation, primaryColor, secondaryColor,
      tertiaryColor: '#e8eef6', reputation, identity: playStyles[i % 5], foundedYear: 1956 + (i * 13) % 50,
      championships: reputation >= 81 ? i % 5 + 1 : 0, historicPlayers: [],
      legacyStory: `${city} are one of ${specs.length} clubs in the ${tag.toUpperCase()}.`, playStyle: playStyles[i % 5],
      record: { wins: 0, losses: 0 }, logoUrl: clubCrestImage({ id, name, shortName, primaryColor, secondaryColor }),
      roster: Array.from({ length: 12 }, (_, j) => {
        const pid = `${id}-p${j + 1}`, draw = (key: string) => seededDrawKey(pid, key);
        const slot = i * 12 + j;
        const age = j === 11 ? 19 + draw('age') % 3 : j === 10 ? 32 + draw('age') % 4 : 21 + draw('age') % 11;
        const overall = (j < 5 ? 73 : j < 10 ? 67 : 62) + Math.floor((reputation - 64) / 4) + draw('rating') % 7 + pool;
        return seedShootingRatings({ id: pid,
          name: `${names[pool][slot % names[pool].length]} ${surnames[pool][(slot * 9) % surnames[pool].length]}`,
          age, position: positions[j % 5], role: j < 5 ? 'Starter' : j < 10 ? 'Rotation' : j === 10 ? 'Depth' : 'Prospect',
          archetype: archetypes[j], overall, potential: Math.min(96, overall + (age < 24 ? 5 + draw('potential') % 10 : age < 31 ? draw('potential') % 5 : 0)),
          morale: 66 + draw('morale') % 18, form: 63 + draw('form') % 16 });
      }) };
  });
}

export const iblTeams = stockClubs(iberia, 'ibl');
export const eclTeams = stockClubs(continental, 'ecl');
