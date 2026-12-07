import { clubCrestImage } from '../game/clubCrests';
import { seededDrawKey } from '../game/competitionRules';
import { seedShootingRatings } from '../game/playerSkills';
import type { Player, Team } from '../types/basketball';

// Real locations, original fictional clubs and identities. No reproduced badge, sponsor
// or roster. A 12-player starting roster fits the real division's game-day maximum.
const clubs = [
  ['Alicante', 'Salinas', 'ALS', '#277E94', '#12253A', 'Three-Point Heavy'],
  ['Albacete', 'Cuchillas', 'ABC', '#A54144', '#271719', 'Defence and Rebounding'],
  ['Castelló', 'Azulejos', 'CAZ', '#1E75A5', '#0E273F', 'Balanced Team Basketball'],
  ['Córdoba', 'Patios', 'CPT', '#AE5F36', '#2B1711', 'Star-led Half Court'],
  ['Fuenlabrada', 'Talleres', 'FTA', '#5069A8', '#192441', 'Defence and Rebounding'],
  ['Gijón', 'Astilleros', 'GAS', '#417D62', '#132E28', 'Defence and Rebounding'],
  ['Huesca', 'Neveros', 'HUN', '#416698', '#132643', 'Balanced Team Basketball'],
  ['León', 'Canteros', 'LCA', '#7853A6', '#261C3D', 'Star-led Half Court'],
  ['Logroño', 'Cepas', 'LGC', '#A85274', '#32192E', 'Three-Point Heavy'],
  ['Mahón', 'Vigías', 'MHV', '#328B85', '#122E35', 'Transition Scoring'],
  ['Ourense', 'Termas', 'OUT', '#AD7633', '#322218', 'Balanced Team Basketball'],
  ['Oviedo', 'Bruma', 'OVB', '#507899', '#172F42', 'Three-Point Heavy'],
  ['Palencia', 'Vencejos', 'PLV', '#8555AD', '#281A3B', 'Transition Scoring'],
  ['Palma', 'Poniente', 'PMP', '#AE7535', '#382319', 'Three-Point Heavy'],
  ['Santander', 'Dársenas', 'SAD', '#268083', '#0F3033', 'Transition Scoring'],
  ['Segovia', 'Arqueros', 'SZA', '#A15451', '#382123', 'Star-led Half Court'],
  ['Tarragona', 'Atalayas', 'TAT', '#91623E', '#342619', 'Balanced Team Basketball'],
  ['Zamora', 'Aceñas', 'ZAA', '#547A58', '#1D3425', 'Defence and Rebounding'],
] as const;

const given = ['Abel','Aleix','Ander','Ángel','Asier','Diego','Edu','Gabriel','Héctor','Iker','Izan','Jaime','Joan','Joel','Jorge','Marc','Mario','Martín','Pau','Rubén','Unai'];
const surnames = ['Aguado','Aranda','Beltrán','Blanco','Bosch','Carbó','Crespo','Cuesta','Delgado','Esteban','Garrido','Linares','Lloret','Lozano','Marín','Mateu','Molins','Morales','Paredes','Pardo','Ruiz','Sáez','Valero'];
const positions = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
const archetypes: Player['archetype'][] = ['Floor General', 'Sharpshooter', 'Two-Way Wing', 'Stretch Big', 'Rim Protector', 'Sixth Man',
  'Slasher', 'Lockdown Defender', 'Glass Cleaner', 'Playmaking Big', 'Veteran Leader', 'Raw Prospect'];

export const ib2Teams: Team[] = clubs.map(([city, nickname, shortName, primaryColor, secondaryColor, playStyle], index) => {
  const id = `ib2-${shortName.toLowerCase()}`;
  const name = `${city} ${nickname}`;
  const reputation = 57 + seededDrawKey(id, 'reputation') % 18;
  const roster: Player[] = Array.from({ length: 12 }, (_, slot) => {
    const playerId = `${id}-p${slot + 1}`, key = (value: string) => seededDrawKey(playerId, value);
    const sequence = index * 12 + slot;
    const age = slot === 11 ? 18 + key('age') % 4 : slot === 10 ? 32 + key('age') % 5 : 21 + key('age') % 11;
    const overall = (slot < 5 ? 67 : slot < 10 ? 63 : 59) + Math.floor((reputation - 57) / 5) + key('ability') % 8;
    return seedShootingRatings({ id: playerId, name: `${given[sequence % given.length]} ${surnames[(sequence * 7) % surnames.length]}`, age,
      overall, potential: Math.min(93, overall + (age < 24 ? 6 + key('growth') % 10 : age < 31 ? key('growth') % 5 : 0)),
      position: positions[slot % 5], archetype: archetypes[slot],
      role: slot < 5 ? 'Starter' : slot < 10 ? 'Rotation' : slot === 10 ? 'Depth' : 'Prospect',
      morale: 67 + key('morale') % 17, form: 65 + key('form') % 15 });
  });
  return { id, city, name, shortName, nation: 'Spain', primaryColor, secondaryColor,
    tertiaryColor: '#e8eef6', reputation, identity: playStyle, foundedYear: 1964 + seededDrawKey(id, 'founded') % 49,
    championships: 0, historicPlayers: [], legacyStory: `A fictional club from ${city} competing in Iberia’s second tier.`, playStyle,
    record: { wins: 0, losses: 0 }, logoUrl: clubCrestImage({ id, name, shortName, primaryColor, secondaryColor }), roster };
});
