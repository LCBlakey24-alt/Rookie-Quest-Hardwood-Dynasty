import { entrantPortrait } from '../game/portraitCohorts';
import type { CareerPortraits } from '../game/careerPortraits';
import type { Player } from '../types/basketball';
import { seededDrawKey } from '../game/competitionRules';
import { careerRng, generatedPersonName } from '../game/careerPipeline';
import { overseasName, usesNewNames } from '../game/peopleNames';

const origins = ['Spain','France','Germany','Lithuania','Greece','Türkiye','Japan','Australia','Brazil','Argentina'] as const;
const roles = ['Floor General','Sharpshooter','Two-Way Wing','Stretch Big','Rim Protector'] as const;
const positions = ['PG','SG','SF','PF','C'] as const;

/** A separate fictional feeder pool for this save, not real athletes or licensed club registrations. */
export function nablInternationalProspects(season: number, seed: number, portraits?: CareerPortraits) {
  const draftYear = 2026 + season;
  return [19,20,21,22].flatMap(age => origins.map((origin,i) => {
    const id = 'nabl-overseas-' + (draftYear - age) + '-' + i;
    const rng = careerRng(seed + ':' + id);
    const overall = 65 + Math.floor(rng()*13) + (age - 19);
    // A prospect entered the pool at 19. The first generator still draws, so ratings are unchanged either way.
    const entry = season - (age - 19), drawn = generatedPersonName(rng);
    const name = (usesNewNames(portraits, entry) ? overseasName(portraits, i, draftYear - age) : undefined) ?? drawn;
    const player: Player = {
      id, ...entrantPortrait(id, entry, portraits), name, position: positions[i % 5], age, role:'Prospect', archetype:roles[i%5],
      overall, potential: Math.min(96,overall + 6 + Math.floor(rng()*9)), form: 66, morale: 70,
    };
    const draw = seededDrawKey(seed + ':' + season, id + ':entry');
    return { player, origin, declaredDaysBefore: draw % 3 === 0 ? 64 : undefined, withdrew: draw % 7 === 0 };
  }));
}
