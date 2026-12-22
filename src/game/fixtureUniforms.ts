import { kitSides, type KitSide, type KitTeam } from './clubVisuals';
import { brightness } from './clubTheme';
import { uniformFabric, fabricKey } from './uniformFabric';
import lights from '../data/uniformLight.json';
import stock from '../data/uniformStock.json';

const measured: Record<string, number[]> = lights;
const signatures: Record<string, string[]> = stock;

// A palette can be shared by a stock club and a custom replacement. Only
// use measured chest luminance when the exact fabric is still being worn.
function shirtLight(team: KitTeam, side: KitSide) {
  const slot = kitSides.indexOf(side);
  const fabric = uniformFabric(team, side);
  return signatures[team.id]?.[slot] === fabricKey(fabric)
    ? measured[team.id][slot] : brightness(fabric.body);
}

function ratio(a: number, b: number) {
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

export function shirtContrast(home: KitTeam, host: KitSide, away: KitTeam, visitor: KitSide) {
  return ratio(shirtLight(home, host), shirtLight(away, visitor));
}

export type KitPair = { home: KitSide; away: KitSide };
export type FixtureUniforms = KitPair & { season: number; fixtureId: string; homeId: string; awayId: string };
export function fixtureKits(
  home: KitTeam,
  away: KitTeam,
  season: number,
  fixtureId: string,
  saved?: FixtureUniforms,
): KitPair {
  if (
    saved?.season === season &&
    saved.fixtureId === fixtureId &&
    saved.homeId === home.id &&
    saved.awayId === away.id &&
    kitSides.includes(saved.home) &&
    kitSides.includes(saved.away)
  )
    return { home: saved.home, away: saved.away };
  let best: KitPair = { home: 'home', away: 'away' };
  let highest = 0;
  const road = (['away', 'alternate', 'home'] as const).map((side) => ({
    side,
    light: shirtLight(away, side),
  }));
  for (const host of kitSides) {
    const light = shirtLight(home, host);
    for (const visitor of road) {
      const score = ratio(light, visitor.light);
      const pair = { home: host, away: visitor.side };
      if (score >= 3) return pair;
      if (score > highest) {
        highest = score;
        best = pair;
      }
    }
  }
  return best;
}
