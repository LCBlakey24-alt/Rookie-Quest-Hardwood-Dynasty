import { portraitPlate } from '../game/clubVisuals';
import { allStockClubs, competitions } from './competitions';
import { worldAppearance, worldHeadshotCount, studioPlatePath, studioRecipe } from '../game/careerPortraits';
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
    // Keep existing numbers reserved. Only recast fallback portraits whose base
    // photograph belongs to a named player in the same competition. The renderer
    // resolves authored photos and saved version-2 appearances before this bank.
    for (const { teams } of Object.values(competitions)) {
      const authored = new Set(teams.flatMap(team => team.roster.map(p => portraitPlate(p))).filter(Boolean));
      if (!authored.size) continue;
      const base = (n: number) => studioPlatePath(studioRecipe(worldAppearance(n)).plate, false);
      for (const team of teams) {
        const blocked = new Set([...authored, ...team.roster.map(p => base(worldNumbers!.get(p.id)!))]);
        for (const player of team.roster) {
          let number = worldNumbers.get(player.id)!;
          if (portraitPlate(player) || !authored.has(base(number))) continue;
          do { number = (number + 1) % worldHeadshotCount; }
          while (taken.has(number) || blocked.has(base(number)));
          blocked.add(base(number));
          taken.add(number);
          worldNumbers.set(player.id, number);
        }
      }
    }
  }
  return worldAppearance(worldNumbers.get(id) ?? numberFor(id));
}
