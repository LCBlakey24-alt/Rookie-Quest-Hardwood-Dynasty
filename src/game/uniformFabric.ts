import { clubStrip, hash, type KitPattern, type KitSide, type KitTeam } from './clubVisuals';

export const uniformWidth = 280;
export const uniformHeight = 640;
export type UniformView = 'front' | 'back';
export type Fabric = ReturnType<typeof uniformFabric>;

export function uniformFabric(team: KitTeam, side: KitSide) {
  const { body, motif, trim, pattern } = clubStrip(team, side);
  const seed = hash(team.id + '/weave');
  return {
    body,
    motif,
    trim,
    pattern,
    seed,
    road: side === 'away',
    tailored: team.id === 'bristol-breakers' && team.name === 'Bristol Breakers' && pattern === 'breakwater',
  };
}
export function fabricKey(f: Fabric) {
  return [f.body, f.motif, f.trim, f.pattern, f.seed, Number(f.road), Number(f.tailored)]
    .join('/')
    .toLowerCase();
}
export function assetName(side: KitSide, view: UniformView, small: boolean) {
  return (
    (side === 'alternate' ? 'third' : side) +
    (view === 'back' ? '-back' : '') +
    (small ? '-thumb' : '') +
    '.webp'
  );
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const band = (coordinate: number, center: number, halfWidth: number) =>
  clamp((halfWidth - Math.abs(coordinate - center)) * 220 + 0.5);
const repeat = (n: number) => n - Math.floor(n);

// All print coordinates are in garment space. A continuous distance field gives the
// opposite side of the shorts the same piping, even along its flared outer seam.
type Print = (x: number, y: number, edge: number, short: boolean) => number;
function printLayout(pattern: KitPattern, width: number, pitch: number, phase: number): Print {
  switch (pattern) {
    case 'plain':
      return () => 0;
    case 'fade':
      return (_x, y) => clamp((y - 0.26) * 1.22);
    case 'breakwater':
      return (x, y, _e, s) => band(y - x * (s ? 0.32 : 0.58), 0.24 + phase, width);
    case 'crown':
      return (_x, y, _e, s) => band(y, s ? 0.77 : 0.38 + phase, width);
    case 'pillars':
      return (x) => band(repeat(x * (3 + pitch)), 0.5, width * 1.7);
    case 'flare':
      return (x, y, _e, s) => band(y + Math.abs(x - 0.5) * (s ? 0.51 : 0.74), 0.55 + phase, width);
    case 'rivets':
      return (_x, y, e) => band(e, 0.11 + 0.055 * y, width * 0.48) + band(e, 0.18 + 0.055 * y, 0.008);
    case 'herald':
      return (x, y) => clamp((x - 0.54 - 0.11 * y) * 170);
    case 'bolt':
      return (x, y) => band(x + y * 0.38 - (y > 0.46 ? 0.11 : 0), 0.65 + phase, width);
    case 'outlaw':
      return (x) => band(repeat(x * (6 + pitch * 2)), 0.5, 0.055);
    case 'fox':
      return (x, y, _e, s) =>
        clamp(((s ? 0.19 : 0.2) + 0.09 * Math.cos((x - 0.5) * 3.9) - (s ? 1 - y : y)) * 170);
    case 'tide':
      return (x, y) => band(y + 0.075 * Math.sin((x + phase) * 6.28), 0.67, width);
    case 'dragon':
      return (x, y) =>
        band(y + x * 0.6, 0.83 + phase, width) + band(y + x * 0.6, 0.83 + phase + width + 0.039, 0.012);
    case 'glacier':
      return (x) => band(x, 0.5 + phase, width * 1.2);
    case 'terrace':
      return (x, y) => clamp((y - 0.69 - 0.035 * Math.floor(Math.abs(x - 0.5) * 9)) * 150);
    case 'spindle':
      return (x, y) =>
        (band(repeat(x * 5 + y * 7), 0.5, 0.07) + band(repeat(x * 5 - y * 7), 0.5, 0.07)) * 0.6;
  }
}

export function paintUniform(material: Uint8ClampedArray, f: Fabric, view: UniformView) {
  const out = new Uint8ClampedArray(material.length);
  const base = rgb(f.body),
    ink = rgb(f.motif),
    trim = rgb(f.trim);
  const width = 0.042 + (f.seed % 61) / 1000;
  const phase = (((f.seed >>> 8) % 85) - 42) / 1000;
  const rail = 0.048 + ((f.seed >>> 14) % 75) / 1000;
  const mirror = Boolean(f.seed & 1) !== (view === 'back');
  const layout = printLayout(f.pattern, width, 1 + ((f.seed >>> 17) % 3), phase);
  const strength = f.road ? 0.5 : f.pattern === 'spindle' ? 0.45 : 0.86;
  for (let row = 0; row < uniformHeight; row++) {
    const short = row >= 348;
    const y = short ? (row - 350) / 279 : (row - 9) / 331;
    let left = 0,
      right = uniformWidth - 1;
    const offset = row * uniformWidth;
    while (left < right && material[(offset + left) * 4 + 3] < 128) left++;
    while (right > left && material[(offset + right) * 4 + 3] < 128) right--;
    if (left === right) continue;
    for (let col = Math.max(0, left - 2); col <= Math.min(uniformWidth - 1, right + 2); col++) {
      const i = (offset + col) * 4;
      if (!material[i + 3]) continue;
      const light = material[i] / 128;
      const warp = (light - 1) * 0.017 * Math.sin(y * 3.14);
      const x = (mirror ? right - col : col - left) / Math.max(1, right - left) + warp;
      const edge = Math.min(x, 1 - x);
      const side = rail + 0.017 * Math.cos(y * 5.2);
      let motif = clamp(layout(x, y, edge, short)) * strength;
      if (f.tailored) motif = clamp((side + 0.11 * y * y - edge) * 180);
      if (edge < side) motif = Math.max(motif, 0.8);
      const piping = band(edge, side, 0.0045);
      const sash = f.tailored && x > 0.55 ? band(y + x * 0.47, 1.255, 0.022) : 0;
      let accent = Math.max(piping, sash);
      if (material[i + 2] > 175) {
        motif = 0.9;
        accent = short ? band(y, 0.042, 0.008) : 0.84;
      } else if (material[i + 2] > 65) {
        motif = 0.75;
        accent = 0;
      }
      const shadow = Math.min(1.13, 0.08 + light * 1.04);
      const highlight = Math.max(0, light - 0.64) * 20;
      for (let k = 0; k < 3; k++) {
        const printed = base[k] + (ink[k] - base[k]) * motif;
        out[i + k] = (printed + (trim[k] - printed) * accent) * shadow + highlight;
      }
      out[i + 3] = material[i + 3];
    }
  }
  return out;
}
