import { courtSpots } from './courtSkills';
import { shotZones, type ShotLine } from './playerSkills';

export function shotChartData(shooting?: ShotLine) {
  if (!shooting?.spots || !shooting.zones) return undefined;
  const broadAttempts = shotZones.reduce((sum, zone) => sum + shooting.zones[zone][1], 0);
  const data = courtSpots.flatMap(({ id, label, zone }) => {
    const line = shooting.spots?.[id];
    if (!line || !Array.isArray(line) || line.length !== 2) return [];
    const [made, attempts] = line;
    if (!Number.isInteger(attempts) || !Number.isInteger(made) || made < 0 || attempts <= 0 || made > attempts) return [];
    return [{ id, label, zone, made, attempts }];
  });
  for (const zone of shotZones) {
    const [zoneMade, zoneAttempts] = shooting.zones[zone];
    const spots = data.filter((spot) => spot.zone === zone);
    const made = spots.reduce((sum, spot) => sum + spot.made, 0);
    const attempts = spots.reduce((sum, spot) => sum + spot.attempts, 0);
    if (made > zoneMade || attempts - made > zoneAttempts - zoneMade) return undefined;
  }
  return { data, broadAttempts, covered: data.reduce((sum, item) => sum + item.attempts, 0) };
}
