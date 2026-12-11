import { allStockClubs } from './competitions';
import { bankAppearance, headshotCount, originalHeadshots } from '../game/careerPortraits';
import { seededDrawKey } from '../game/competitionRules';

let worldNumbers: Map<string, number> | undefined;
const size = headshotCount - originalHeadshots;
const numberFor = (id: string) => originalHeadshots + seededDrawKey(id, 'world portrait') % size;

export function rosterBankAppearance(id: string) {
  if (!worldNumbers) {
    const taken = new Set<number>();
    worldNumbers = new Map();
    for (const club of allStockClubs) {
      for (const player of club.roster) {
        let number = numberFor(player.id);
        while (taken.has(number)) number = originalHeadshots + (number - originalHeadshots + 1) % size;
        worldNumbers.set(player.id, number);
        taken.add(number);
      }
    }
  }
  return bankAppearance(worldNumbers.get(id) ?? numberFor(id));
}
