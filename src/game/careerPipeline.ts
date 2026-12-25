import { entrantPortrait } from './portraitCohorts';
import type { CareerPortraits } from './careerPortraits';
import type { Player, Position } from '../types/basketball';
import { playerSkills, seedShootingRatings } from './playerSkills';
import { advanceCareerCurve, validCurve } from './careerAging';
import { createSeededRng } from './rng';
import { legacyFamily as family, legacyGiven as given, prospectName, usesNewNames } from './peopleNames';

const positions: Position[] = ['PG','SG','SF','PF','C'];
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function hash(text: string) {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return seed >>> 0;
}

export function careerRng(key: string) { return createSeededRng(hash(key)); }
export function generatedPersonName(rng: () => number) {
  return `${given[Math.floor(rng() * given.length)]} ${family[Math.floor(rng() * family.length)]}`;
}

export function playerRetiresThisOffseason(player: Player) {
  // Stable for contract planning and save/load. These are game rules, not a real-world career average.
  const lateCareerAge = 35 + hash(`retirement:${player.id}`) % 8;
  return player.age >= lateCareerAge;
}

export function ageCareerPlayer(player: Player, curve = Boolean(validCurve(player))): Player {
  if(curve===true||validCurve(player))return advanceCareerCurve(player);
  const age = player.age + 1;
  const decline = age >= 33 ? (age >= 37 ? 2 : 1) : 0;
  const overall = Math.max(45, player.overall - decline);
  let skills = player.skills;
  if (decline) {
    const rated = playerSkills({ ...player, campSkillGains: undefined, teamTraining: undefined });
    for (const key of ['finish', 'handle', 'perimeter', 'protect', 'offensiveBoard', 'defensiveBoard'] as const) {
      rated[key] = Math.max(25, rated[key] - decline);
    }
    skills = rated;
  }
  return { ...player, age, overall, potential: decline ? Math.max(overall, player.potential - decline) : player.potential,
    ...(skills ? { skills } : {}) };
}

export function generateProspectClass(season: number, seed: number, portraits?: CareerPortraits): Player[] {
  const rng = careerRng(`prospects:${seed}:${season}`);
  return Array.from({ length: 10 }, (_, index) => {
    const position = positions[index % positions.length];
    const overall = 56 + Math.floor(rng() * 12);
    const potential = overall + 5 + Math.floor(rng() * 14);
    const id = `intake-${season}-${index + 1}`;
    // The first generator still draws here, so the rest of the class is the same whichever name is used.
    const drawn = generatedPersonName(rng);
    const name = usesNewNames(portraits, season) ? prospectName(portraits, season, index) : drawn;
    return seedShootingRatings({
      id, ...entrantPortrait(id, season, portraits, `${seed}:${id}`), name, age: 18 + Math.floor(rng() * 4),
      position, role: 'Prospect',
      archetype: (['Floor General', 'Sharpshooter', 'Two-Way Wing', 'Stretch Big', 'Rim Protector'] as const)[index % 5],
      overall, potential, morale: 70, form: 70, fatigue: 0,
      contract: { annualWage: 19000 + Math.floor(rng() * 11) * 1000, yearsRemaining: 0, status: 'Youth Deal' },
    });
  });
}

export function staffAptitude(player: Player) {
  const rng = careerRng(`backroom-potential:${player.id}`);
  const skills = playerSkills(player);
  const teaching = Math.round(clamp(45 + rng() * 34 + (player.archetype === 'Veteran Leader' ? 9 : 0)
    + (skills.pass - 65) * .18, 40, 93));
  const spottingTalent = Math.round(clamp(45 + rng() * 34 + (skills.handle - 65) * .14, 40, 93));
  return { teaching, spottingTalent };
}
