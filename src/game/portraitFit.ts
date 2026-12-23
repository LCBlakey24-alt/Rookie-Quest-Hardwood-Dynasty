import originals from '../data/studioGeometry.json';
import world from '../data/worldStudioGeometry.json';

export type Landmarks = {
  file?: string; eyeX?: number; eyeY?: number; mouthY?: number;
  width: number; height: number; chinY: number; eyeDistance: number;
  neck: number[]; skin: string; shade: string;
};

// The six selectable media-day originals have a different crop from the
// 660px studio plates. Neck coordinates are the cutout edges below the chin.
const media: Landmarks[] = [
  { width: 251, height: 385, eyeDistance: 88, chinY: 330, neck: [43, 208], skin: '#754e36', shade: '#65422d' },
  { width: 261, height: 385, eyeDistance: 91, chinY: 319, neck: [38, 224], skin: '#ae8568', shade: '#976f57' },
  { width: 299, height: 385, eyeDistance: 93, chinY: 325, neck: [64, 239], skin: '#af8566', shade: '#906b53' },
  { width: 278, height: 385, eyeDistance: 89, chinY: 318, neck: [55, 224], skin: '#966a4a', shade: '#845c3f' },
  { width: 267, height: 385, eyeDistance: 99, chinY: 327, neck: [32, 238], skin: '#7c533a', shade: '#65422c' },
  { width: 300, height: 369, eyeDistance: 96, chinY: 312, neck: [68, 239], skin: '#b18669', shade: '#9a735a' },
];
const studio: Landmarks[] = [...originals, ...world];

// Classify the source plate, not the player's ID. Recruits can share a
// source with a named player while retaining their own face and ageing rate.
const bald = new Set<Landmarks>([originals[5], originals[11], originals[18]]);
const bearded = new Set<Landmarks>([
  ...[3, 5, 9, 11, 12, 18, 21].map(i => originals[i]), media[3], media[4],
  ...world.filter(g => ['kai-mercer', 'ruben-scott', 'theo-banks', 'tariq-mccrae', 'owen-stroud'].includes(g.file)),
]);
const fairHair = new Set<Landmarks>([
  ...[1, 7, 13, 19].map(i => originals[i]), media[1],
  ...world.filter(g => ['dante-vale', 'kian-porter', 'archie-voss', 'jaden-rhodes', 'bennett-baxter', 'micah-price'].includes(g.file)),
]);

export function portraitHair(g: Landmarks) {
  return {
    beard: bearded.has(g), fair: fairHair.has(g), scalp: !bald.has(g) && g.file !== 'kai-mercer',
    grey: g.file === 'kai-mercer' || g.file === 'ruben-scott' || g === originals[21],
  };
}

// Players whose first portrait was a media-day original.
export const featuredPhotos: Record<string, number> = {
  'fpl-01-p1': 0, 'gbl-01-p2': 1, 'jpl-01-p1': 2, 'ops-01-p3': 3, 'bpl-01-p1': 4, 'apl-01-p2': 5,
};

const cast = [...studio, ...media];
/** The base photograph behind a set of landmarks: the studio plates in order, then the six media-day originals. */
export const castIndex = (g: Landmarks) => cast.indexOf(g);

const byFile = new Map(world.map(g => [g.file + '.webp', g]));

export function playerLandmarks(photo?: number, studioPlate?: number, stockPath?: string) {
  if (photo !== undefined) return media[photo];
  if (studioPlate !== undefined) return studio[studioPlate];
  return stockPath ? byFile.get(stockPath.split('/').pop()!) : undefined;
}

// All points are in the 120 × 144 media frame. Keep the jaw above the
// clavicles even for tall hairstyles. Never scale width and height separately.
export function portraitFit(g: Landmarks, generated: boolean, compact: boolean) {
  const chin = 88;
  const scale = Math.min((chin - 2) / g.chinY, Math.max((chin - 8) / g.chinY, 23 / g.eyeDistance));
  const height = scale * g.height;
  const y = chin - scale * g.chinY;
  const [left, right] = g.neck;
  const offset = ((left + right) / 2 - g.width / 2) * scale;
  // The runtime studio renderer adds transparent gutters around reshaped hair.
  const sourceHeight = compact ? 144 : g.height;
  const sourceWidth = Math.round(g.width * sourceHeight / g.height);
  const padding = generated ? Math.ceil(sourceWidth * .045) : 0;
  const width = height * (sourceWidth + 2 * padding) / sourceHeight;
  const centre = 60 - offset;
  const radius = (right - left) * scale / 2;
  // Use only the textured neck below the jaw and above the bottom cutout.
  const join = Math.min(chin + 3, y + height - 6);
  const sample = Math.min(12, y + height - join - 1.5);
  return { x: centre - width / 2, y, width, height, radius, join, sample };
}
