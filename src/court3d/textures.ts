import * as THREE from 'three';
import type { Weave } from './body';
import { clubTypeface } from '../game/clubTheme';
import { clubCrestImage } from '../game/clubCrests';
import { clubStrip, type KitSide } from '../game/clubVisuals';
import { kitPartners, type Held, type KitSpot } from '../game/kitPlacement';
import { resolveClubCrest } from '../game/resolveClubCrest';
import type { Competition } from '../data/competitions';
import { uniformSource } from '../components/uniformArt';
import type { Team } from '../types/basketball';

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const pen = element.getContext('2d');
  if (!pen) throw Error('Canvas unavailable');
  return pen;
}
export function asTexture(source: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(source);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
async function picture(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

type Lettering = { family: string; weight: number | string };
async function lettering(team: Team, font?: string): Promise<Lettering> {
  const type = clubTypeface(team.id, font ? { base: '', font: font as never } : team.brand);
  const face = { family: type.family, weight: type.weight };
  // A missing club font falls back to the page's own; it must never hold up the match.
  await document.fonts.load(`${face.weight} 60px ${face.family}`, '0123456789').catch(() => undefined);
  return face;
}
function fitted(pen: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, width: number, face: Lettering, fill: string, line?: string) {
  pen.font = `${face.weight} ${size}px ${face.family}`;
  const wide = pen.measureText(text).width;
  pen.save();
  pen.translate(x, y);
  if (wide > width) pen.scale(width / wide, 1);
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  if (line && line !== 'none') { pen.strokeStyle = line; pen.lineWidth = size * .11; pen.lineJoin = 'round'; pen.strokeText(text, 0, 0); }
  pen.fillStyle = fill;
  pen.fillText(text, 0, 0);
  pen.restore();
}

type Patch = { art: CanvasImageSource; at: 'crest' | KitSpot };
export type KitSheet = { front: CanvasImageSource; back: CanvasImageSource; strip: ReturnType<typeof clubStrip>; face: Lettering; patches: Patch[] };
export async function kitSheet(team: Team, side: KitSide, competition?: Competition, held?: Held): Promise<KitSheet> {
  const strip = clubStrip(team, side);
  const crest = resolveClubCrest(team.id, team, team.miniLogoUrl ?? team.logoUrl, 'small') ?? clubCrestImage(team, 'small');
  const patches = [picture(crest).then((art): Patch => ({ art, at: 'crest' })), ...kitPartners(team, competition, held).map(({ artwork, placement }) => picture(artwork).then((art): Patch => ({ art, at: placement })))];
  const [front, back, face, ...sewn] = await Promise.all([uniformSource(team, side, 'front').then(picture), uniformSource(team, side, 'back').then(picture), lettering(team, strip.font),
    ...patches.map(patch => patch.catch(() => undefined))]);
  return { front: finished(front, true), back: finished(back, false), strip, face, patches: sewn.filter(patch => patch !== undefined) };
}
/** The club's crest on chest and shorts, and its partners where the competition allows them. */
function badge(pen: CanvasRenderingContext2D, { art, at }: Patch, light: boolean) {
  if (at === 'crest') { pen.drawImage(art, 165 * s, 79 * s, 18 * s, 18 * s); pen.drawImage(art, 51 * s, 535 * s, 26 * s, 26 * s); return; }
  const [x, y, wide] = { front: [82, 205, 116], badge: [97, 79, 18], leg: [153, 538, 68] }[at], whole = at === 'badge' ? wide * 4 : wide, tall = whole / 4;
  // Partners are drawn for dark cloth. Light cloth gets a dark panel behind them.
  if (light) { pen.fillStyle = '#121923'; pen.beginPath(); pen.roundRect((x - 3) * s, (y - 1.5) * s, (wide + 6) * s, (tall + 3) * s, 2 * s); pen.fill(); }
  pen.save();
  pen.beginPath();
  pen.rect(x * s, y * s, wide * s, tall * s);
  pen.clip();
  pen.drawImage(art, x * s, y * s, whole * s, tall * s);
  pen.restore();
}

const w = 420, h = 960, s = 1.5;
// Where the piping runs down each side of the kit pictures, measured on the one cloth every design is printed on.
const strap: [number, number][] = [[14, 87], [50, 85], [80, 80], [95, 77], [110, 73], [125, 66], [138, 62.5]];
const piping: [number, number][][] = [
  [...strap, [185, 65], [245, 64.5], [334, 62]],
  [[372, 70], [384, 68], [408, 61.5], [444, 52.5], [480, 47], [516, 42.5], [552, 40], [616, 39.5]],
];
/** Up close, everything printed down the sides of these kits is ragged. Smooth it along the way it runs, which leaves folds and lettering alone. */
function straighten(image: HTMLImageElement) {
  const pen = canvas(w, h), reach = 26, inner = 8 * s, outer = 58 * s;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, w, h);
  const sheet = pen.getImageData(0, 0, w, h), from = sheet.data.slice();
  for (const [line, last] of [[piping[0], 296], [piping[1], 570]] as const) {
    const first = Math.ceil(line[0][0] * s), stop = Math.floor(last * s);
    const path = Array.from({ length: stop - first + 1 }, (_, i) => {
      const row = (i + first) / s, next = Math.max(1, line.findIndex(([y]) => y >= row)), [y0, x0] = line[next - 1], [y1, x1] = line[next];
      return (x0 + (x1 - x0) * (row - y0) / (y1 - y0)) * s;
    });
    for (const flip of [false, true]) for (let y = first; y <= stop; y++) {
      const here = Math.min(reach, y - first, stop - y);
      for (let d = -inner; d < outer; d++) {
        const x = Math.round(path[y - first] - d), sum = [0, 0, 0, 0];
        if (x < 0) break;
        let count = 0;
        for (let k = -here; k <= here; k += 2, count++) {
          const across = Math.round(path[y - first + k] - d);
          if (across < 0) continue;
          const at = ((y + k) * w + (flip ? w - 1 - across : across)) * 4, alpha = from[at + 3];
          for (let c = 0; c < 3; c++) sum[c] += from[at + c] * alpha;
          sum[3] += alpha;
        }
        const at = (y * w + (flip ? w - 1 - x : x)) * 4, mix = Math.min(1, (d + inner) / (5 * s));
        if (sum[3]) for (let c = 0; c < 3; c++) sheet.data[at + c] = from[at + c] * (1 - mix) + sum[c] / sum[3] * mix;
        sheet.data[at + 3] = from[at + 3] * (1 - mix) + sum[3] / count * mix;
      }
    }
  }
  pen.putImageData(sheet, 0, 0);
  return pen;
}
/** The picture shows the inside of the collar, and frays along the shoulders. On a body the neck comes out there, and the cloth
 *  runs on over the shoulder. So the cloth below carries on up in its place. */
function fillCollar(pen: CanvasRenderingContext2D, front: boolean) {
  const sheet = pen.getImageData(0, 0, w, h), ring = 66 * s, top = 15 * s, middle = 140 * s, seam = (front ? 24 : 32) * s;
  for (let x = Math.ceil(middle - 80 * s); x < middle + 80 * s; x++) {
    // Piping crosses the ring, and is sewn again later. Take the cloth to one side of it.
    const out = Math.abs(x - middle) / s, clear = Math.sign(x - middle) * (out > 45 && out < 53 ? 45 : out >= 53 && out < 60 ? 60 : out) * s + middle;
    const below = (at: number) => Math.max(seam, front ? top + Math.sqrt(Math.max(0, ring * ring - (at - middle) ** 2)) : 0), edge = Math.ceil(below(clear)) + 1, own = below(x);
    for (let y = 0; y < own; y++) sheet.data.copyWithin((y * w + x) * 4, (Math.round(edge + (own - y) * .3) * w + Math.round(clear)) * 4, (Math.round(edge + (own - y) * .3) * w + Math.round(clear)) * 4 + 4);
  }
  pen.putImageData(sheet, 0, 0);
}
/** Colours run on past the edge of the picture, so that the rim of the cloth never shows what is beyond it. */
function bleed(pen: CanvasRenderingContext2D) {
  const copy = canvas(w, h);
  pen.globalCompositeOperation = 'destination-over';
  for (const far of [2, 4, 8, 16]) {
    copy.clearRect(0, 0, w, h);
    copy.drawImage(pen.canvas, 0, 0);
    for (let i = 0; i < 8; i++) pen.drawImage(copy.canvas, Math.round(Math.cos(i * Math.PI / 4) * far), Math.round(Math.sin(i * Math.PI / 4) * far));
  }
  pen.globalCompositeOperation = 'source-over';
}
function finished(image: HTMLImageElement, front: boolean) {
  const pen = straighten(image);
  fillCollar(pen, front);
  bleed(pen);
  return pen.canvas;
}
/** Then sew a clean line over the piping itself, on the cloth only. */
function sew(pen: CanvasRenderingContext2D, left: number, colour: string, back: boolean) {
  pen.save();
  pen.globalCompositeOperation = 'source-atop';
  pen.translate(left, 0);
  pen.scale(s, s);
  pen.strokeStyle = colour;
  pen.lineJoin = 'round';
  for (const [n, line] of piping.entries()) for (const flip of [false, true]) {
    pen.lineWidth = n ? 5.5 : 7;
    pen.beginPath();
    line.forEach(([y, x], i) => {
      const at = flip ? 279 - x : x, [before, was] = line[i - 1] ?? [y, x];
      if (!i) pen.moveTo(at, y);
      else pen.quadraticCurveTo(flip ? 279 - was : was, before, ((flip ? 279 - was : was) + at) / 2, (before + y) / 2);
      if (i === line.length - 1) pen.lineTo(at, y);
    });
    pen.stroke();
  }
  // Every club's kit has the same round neck, bound just inside the edge the cloth is cut to: see `within_pattern` in scripts/build_athlete.py.
  pen.lineWidth = 6.5;
  pen.beginPath();
  if (back) for (let x = -58; x <= 58; x += 2) pen.lineTo(140 + x * 1.05, 24 - 14.5 * (Math.abs(x) / 46.5) ** 2.4 + 3);
  else pen.ellipse(140, 8, 49.5, 67.5, 0, 0, Math.PI * 2);
  pen.stroke();
  pen.restore();
}
/** One player's shirt and shorts: the club's own kit picture, front and back, with this player's name and number on it. */
export function shirtTexture({ front: chest, back, strip, face, patches }: KitSheet, name: string, number: string) {
  const pen = canvas(w * 2, h);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(chest, 0, 0, w, h);
  sew(pen, 0, strip.trim, false);
  pen.drawImage(back, w, 0, w, h);
  sew(pen, w, strip.trim, true);
  patches.forEach(patch => badge(pen, patch, strip.text === '#030405'));
  // A partner across the front takes the room below the number.
  const line = strip.outline, front = patches.some(({ at }) => at === 'front');
  fitted(pen, strip.wordmark.toUpperCase(), 140 * s, 128 * s, 34 * s, 128 * s, face, strip.number, line);
  fitted(pen, number, 140 * s, (front ? 195 : 205) * s, (front ? 72 : 78) * s, 104 * s, face, strip.number, line);
  fitted(pen, name.toUpperCase(), w + 140 * s, 82 * s, 28 * s, 112 * s, face, strip.number, line);
  fitted(pen, number, w + 140 * s, 192 * s, 122 * s, 128 * s, face, strip.number, line);
  return asTexture(pen.canvas);
}

/** The flat court's own artwork, laid on the 3D floor. A drawing used as a picture cannot load files or the club's lettering, so
 *  the crest, the partners and every word are printed on top, where the drawing has them. The drawn baskets are left out because
 *  real ones stand there. */
export async function floorTexture(court: SVGSVGElement, face: Lettering, size: number) {
  const floor = court.querySelector<SVGGElement>('[data-floor]');
  if (!floor) throw Error('No floor drawing');
  const copy = floor.cloneNode(true) as SVGGElement, images = [...copy.querySelectorAll('image')], words = [...copy.querySelectorAll('text')];
  copy.querySelectorAll('image, text, use[href$="basket"], [id$="basket"]').forEach(node => node.remove());
  const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), high = Math.round(size * .546);
  for (const [key, value] of [['viewBox', '0 0 1000 546'], ['width', size], ['height', high]] as const) drawing.setAttribute(key, String(value));
  drawing.append(copy);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(drawing)], { type: 'image/svg+xml' }));
  const pen = canvas(size, high), number = (node: Element, key: string) => Number(node.getAttribute(key));
  try { pen.drawImage(await picture(url), 0, 0, size, high); } finally { URL.revokeObjectURL(url); }
  pen.scale(size / 1000, size / 1000);
  for (const node of images) await picture(node.getAttribute('href') ?? '').then(image => {
    const wide = number(node, 'width'), tall = number(node, 'height'), fit = Math.min(wide / (image.width || wide), tall / (image.height || tall));
    const w = (image.width || wide) * fit, h = (image.height || tall) * fit;
    pen.drawImage(image, number(node, 'x') + (wide - w) / 2, number(node, 'y') + (tall - h) / 2, w, h);
  }).catch(() => undefined); // A missing picture must not hold up the match.
  for (const node of words) {
    const turn = node.transform.baseVal.consolidate()?.matrix;
    pen.save();
    if (turn) pen.transform(turn.a, turn.b, turn.c, turn.d, turn.e, turn.f);
    pen.globalAlpha = number(node, 'opacity') || 1;
    fitted(pen, node.textContent ?? '', number(node, 'x'), number(node, 'y'), number(node, 'font-size'), number(node, 'textLength'), face, node.getAttribute('fill') ?? node.parentElement?.getAttribute('fill') ?? '#fff8e5');
    pen.restore();
  }
  return asTexture(pen.canvas);
}

/** A partner's artwork. Without it the place stays plain. */
export const partnerArt = (artwork: string) => picture(artwork).catch(() => undefined);
const screen = '#0d141d';
function lockup(pen: CanvasRenderingContext2D, art: CanvasImageSource, x: number, y: number, width: number, height: number) {
  const wide = Math.min(width, height * 4);
  pen.drawImage(art, x - wide / 2, y - wide / 8, wide, wide / 4);
}

/** A strip of lettering and partners for the scorer's table and the boards around the floor. */
export function boardTexture(items: (string | CanvasImageSource)[], face: Lettering, body: string, ink: string, trim: string, width = 2048, height = 96) {
  const pen = canvas(width, height), cell = width / items.length;
  pen.fillStyle = body;
  pen.fillRect(0, 0, width, height);
  items.forEach((item, i) => {
    if (typeof item === 'string') { fitted(pen, item.toUpperCase(), cell * (i + .5), height * .72, height * .62, cell * .82, face, ink); return; }
    pen.fillStyle = screen;
    pen.fillRect(cell * i, 0, cell, height);
    lockup(pen, item, cell * (i + .5), height * .47, cell * .9, height * .82);
  });
  pen.fillStyle = trim;
  pen.fillRect(0, height - 7, width, 7);
  return asTexture(pen.canvas);
}

/** One partner on a panel of its own, for the hall walls and the padding under the baskets. */
export function signTexture(art: CanvasImageSource, trim: string) {
  const width = 640, height = 160, pen = canvas(width, height);
  pen.fillStyle = trim;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = screen;
  pen.fillRect(6, 6, width - 12, height - 12);
  lockup(pen, art, width / 2, height / 2, width * .9, height * .86);
  return asTexture(pen.canvas);
}

/** A club banner to hang on a wall: its colours, its short name and a striped foot. */
export function bannerTexture(word: string, face: Lettering, body: string, ink: string, trim: string, motif: string) {
  const width = 256, height = 512, pen = canvas(width, height);
  pen.fillStyle = body;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = trim;
  pen.fillRect(0, 0, width, 14);
  pen.fillRect(0, height - 96, width, 16);
  pen.fillStyle = motif;
  pen.fillRect(0, height - 80, width, 80);
  // Reads downwards, as banners do.
  pen.translate(width / 2, (height - 96) / 2);
  pen.rotate(Math.PI / 2);
  fitted(pen, word.toUpperCase(), 0, 54, 170, 350, face, ink);
  return asTexture(pen.canvas);
}

/** Two metres of painted floor: narrow boards with staggered ends. */
export function apronTexture(colour: string) {
  const size = 512, pen = canvas(size, size), plank = size / 28;
  pen.fillStyle = colour;
  pen.fillRect(0, 0, size, size);
  for (let row = 0; row < 28; row++) {
    pen.fillStyle = `rgba(${row * 7 % 3 ? '255,255,255' : '0,0,0'},${.012 + row * 13 % 5 * .009})`;
    pen.fillRect(0, row * plank, size, plank);
    pen.fillStyle = 'rgba(0,0,0,.34)';
    pen.fillRect(0, row * plank, size, 1.2);
    pen.fillRect(row * 197 % size, row * plank, 1.4, plank);
  }
  const texture = asTexture(pen.canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(.5, .5);
  return texture;
}

/** Eight metres of sports hall wall: painted blocks below, ribbed panels above. */
export function wallTexture() {
  const size = 512, pen = canvas(size, size), metre = size / 8, blocks = size - metre * 3.2;
  pen.fillStyle = '#c3c6c2';
  pen.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 16) {
    pen.fillStyle = '#a9adab';
    pen.fillRect(x, 0, 5, blocks);
    pen.fillStyle = '#d3d6d2';
    pen.fillRect(x + 5, 0, 3, blocks);
  }
  pen.fillStyle = '#8f9593';
  pen.fillRect(0, blocks - 6, size, 6);
  pen.strokeStyle = '#aaafac';
  pen.lineWidth = 1.5;
  for (let row = 0, y = blocks; y < size; row++, y += metre * .22) {
    pen.strokeRect(-2, y, size + 4, metre * .22);
    for (let x = row % 2 * metre * .22; x < size; x += metre * .44) { pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x, y + metre * .22); pen.stroke(); }
  }
  return asTexture(pen.canvas);
}

/** A tile of hair. The brighter a dot, the further out the strand through it still grows. */
export function hairTexture(weave: Weave) {
  // Not a canvas: that forgets the colour of see-through dots, which would edge every strand in black.
  const size = 256, dots = new Uint8Array(size * size * 4), height = new Float32Array(size * size);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wrap = (n: number) => Math.abs(((n % size) + size * 1.5) % size - size / 2);
  if (weave === 'rows') for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = Math.abs(((x / size * 7) % 1) - .5) * 2, plait = Math.sin((y / size * 14 + (((x / size * 7) % 1) > .5 ? .5 : 0)) * Math.PI * 2) * .13;
    height[y * size + x] = Math.max(0, 1 - row * 1.25 + plait);
  } else {
    const count = weave === 'curls' ? 190 : 900, reach = weave === 'curls' ? 15 : 8;
    for (let n = 0; n < count; n++) {
      const cx = random() * size, cy = random() * size, tall = .5 + random() * .5, r = reach * (.7 + random() * .6), box = Math.ceil(r);
      for (let dy = -box; dy <= box; dy++) for (let dx = -box; dx <= box; dx++) {
        const px = (Math.floor(cx) + dx + size) % size, py = (Math.floor(cy) + dy + size) % size, away = Math.hypot(wrap(px - cx) * (weave === 'curls' ? 1 : 2.4), wrap(py - cy)) / r;
        // A curl is a coil: high round its rim with a dip in the middle.
        const lift = weave === 'curls' ? tall * Math.max(0, 1 - Math.abs(away - .5) * 1.9) : tall * Math.max(0, 1 - away);
        if (away < 1 && lift > height[py * size + px]) height[py * size + px] = lift;
      }
    }
  }
  height.forEach((h, i) => {
    const light = weave === 'strands' ? 175 + h * 80 : 150 + h * 105;
    dots.set([light, light, light, Math.round(h * 255)], i * 4);
  });
  const texture = new THREE.DataTexture(dots, size, size, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.UVMapping, THREE.RepeatWrapping, THREE.RepeatWrapping, THREE.LinearFilter, THREE.LinearMipmapLinearFilter, 4, THREE.SRGBColorSpace);
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** The hanging scoreboard. It is only ever told the score and the time the page has already shown. */
export class ScoreFace {
  private readonly pen = canvas(768, 432);
  readonly texture = asTexture(this.pen.canvas);
  private last = '';
  draw(board: { home: string; away: string; homeScore?: number; awayScore?: number; period: string; time?: string }, colours: [string, string]) {
    const key = JSON.stringify([board, colours]);
    if (key === this.last) return;
    this.last = key;
    const { pen } = this, face = { family: '"Barlow Condensed", sans-serif', weight: 800 };
    pen.fillStyle = '#060b13';
    pen.fillRect(0, 0, 768, 432);
    for (const [x, name, score, colour] of [[0, board.home, board.homeScore, colours[0]], [488, board.away, board.awayScore, colours[1]]] as const) {
      const wash = pen.createLinearGradient(0, 0, 0, 432);
      wash.addColorStop(0, colour); wash.addColorStop(1, '#0a111b');
      pen.fillStyle = wash;
      pen.fillRect(x, 0, 280, 432);
      pen.fillStyle = 'rgba(4,8,14,.5)';
      pen.fillRect(x, 116, 280, 230);
      fitted(pen, name, x + 140, 82, 66, 244, face, '#ffffff');
      fitted(pen, String(score ?? '–'), x + 140, 306, 206, 256, face, '#fff3d6');
    }
    fitted(pen, board.period, 384, 118, 78, 180, face, '#9cc1df');
    fitted(pen, board.time ?? '', 384, 262, 104, 196, face, '#ffc247');
    this.texture.needsUpdate = true;
  }
}
/** The clock above each board: time left in yellow, time to shoot in red. */
export class ClockFace {
  private readonly pen = canvas(256, 200);
  readonly texture = asTexture(this.pen.canvas);
  private last = '';
  draw(time: string, shot?: number) {
    const key = time + '/' + shot;
    if (key === this.last) return;
    this.last = key;
    const { pen } = this, face = { family: '"Barlow Condensed", sans-serif', weight: 800 };
    pen.fillStyle = '#070a0f';
    pen.fillRect(0, 0, 256, 200);
    pen.strokeStyle = '#1e2731'; pen.lineWidth = 6;
    pen.strokeRect(3, 3, 250, 194);
    fitted(pen, time, 128, 64, 66, 220, face, '#ffc71f');
    fitted(pen, shot === undefined ? '' : String(shot), 128, 182, 132, 220, face, '#ff2a2a');
    this.texture.needsUpdate = true;
  }
}
export { lettering };
