import { clubStrip, kitSides, type KitSide, type KitTeam } from './clubVisuals';
import { contrast } from './clubTheme';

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
    body: clubStrip(away, side).body,
  }));
  for (const host of kitSides) {
    const body = clubStrip(home, host).body;
    for (const visitor of road) {
      const ratio = contrast(body, visitor.body);
      const pair = { home: host, away: visitor.side };
      if (ratio >= 3) return pair;
      if (ratio > highest) {
        highest = ratio;
        best = pair;
      }
    }
  }
  return best;
}
