import { allStockClubs } from './competitions';
import { worldAppearance, worldHeadshotCount, studioRecipe } from '../game/careerPortraits';
import { seededDrawKey } from '../game/competitionRules';

let worldNumbers: Map<string, number> | undefined;
const numberFor = (id: string) => seededDrawKey(id, 'world portrait') % worldHeadshotCount;

export function rosterBankAppearance(id: string) {
  if (!worldNumbers) {
    const taken = new Set<number>();
    worldNumbers = new Map();
    for (const club of allStockClubs) {
      const squadPlates = new Set<number>();
      for (const player of club.roster) {
        let number = numberFor(player.id);
        let plate = studioRecipe(worldAppearance(number)).plate;
        while (taken.has(number) || squadPlates.has(plate)) {
          number = (number + 1) % worldHeadshotCount;
          plate = studioRecipe(worldAppearance(number)).plate;
        }
        squadPlates.add(plate);
        worldNumbers.set(player.id, number);
        taken.add(number);
      }
    }
  }
  return worldAppearance(worldNumbers.get(id) ?? numberFor(id));
}
