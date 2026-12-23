import * as THREE from 'three';
import { clubTypeface } from '../game/clubTheme';
import { clubStrip, hasRoundCollar, type KitSide } from '../game/clubVisuals';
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

export type KitSheet = { front: CanvasImageSource; back: CanvasImageSource; strip: ReturnType<typeof clubStrip>; face: Lettering };
export async function kitSheet(team: Team, side: KitSide): Promise<KitSheet> {
  const strip = clubStrip(team, side);
  const [front, back, face] = await Promise.all([uniformSource(team, side, 'front').then(picture), uniformSource(team, side, 'back').then(picture), lettering(team, strip.font)]);
  return { front, back, strip, face };
}

const w = 420, h = 960, s = 1.5;
/** One player's shirt and shorts: the club's own kit picture, front and back, with this player's name and number on it. */
export function shirtTexture({ front, back, strip, face }: KitSheet, name: string, number: string) {
  const pen = canvas(w * 2, h);
  pen.drawImage(front, 0, 0, w, h);
  // The picture shows the inside of the collar. On a body that is where the neck comes out.
  pen.globalCompositeOperation = 'destination-out';
  pen.beginPath();
  if (hasRoundCollar(strip.pattern)) pen.ellipse(140 * s, 8 * s, 40 * s, 52 * s, 0, 0, Math.PI * 2);
  else { pen.moveTo(99 * s, 0); pen.quadraticCurveTo(104 * s, 40 * s, 140 * s, 64 * s); pen.quadraticCurveTo(176 * s, 40 * s, 181 * s, 0); pen.closePath(); }
  pen.fill();
  pen.globalCompositeOperation = 'source-over';
  pen.drawImage(back, w, 0, w, h);
  const line = strip.outline;
  fitted(pen, strip.wordmark.toUpperCase(), 140 * s, 128 * s, 34 * s, 128 * s, face, strip.number, line);
  fitted(pen, number, 140 * s, 205 * s, 78 * s, 104 * s, face, strip.number, line);
  fitted(pen, name.toUpperCase(), w + 140 * s, 82 * s, 28 * s, 112 * s, face, strip.number, line);
  fitted(pen, number, w + 140 * s, 192 * s, 122 * s, 128 * s, face, strip.number, line);
  return asTexture(pen.canvas);
}

/** The flat court's own artwork, laid on the 3D floor. Pictures inside a drawing cannot load files, so the crest and the
 *  club name are printed on top; the drawn baskets are left out because real ones stand there. */
export async function floorTexture(court: SVGSVGElement, name: string, face: Lettering, size: number) {
  const floor = court.querySelector<SVGGElement>('[data-floor]');
  if (!floor) throw Error('No floor drawing');
  const crest = floor.querySelector('image'), copy = floor.cloneNode(true) as SVGGElement;
  copy.querySelectorAll('image, text, use[href$="basket"], [id$="basket"]').forEach(node => node.remove());
  const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), high = Math.round(size * .546);
  for (const [key, value] of [['viewBox', '0 0 1000 546'], ['width', size], ['height', high]] as const) drawing.setAttribute(key, String(value));
  drawing.append(copy);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(drawing)], { type: 'image/svg+xml' }));
  const pen = canvas(size, high);
  try { pen.drawImage(await picture(url), 0, 0, size, high); } finally { URL.revokeObjectURL(url); }
  const k = size / 1000, mark = crest?.getAttribute('href'), wide = Number(crest?.getAttribute('width'));
  if (mark && wide) await picture(mark).then(image => {
    const fit = Math.min(1, image.height ? image.width / image.height : 1), tall = Math.min(1, image.width ? image.height / image.width : 1);
    pen.drawImage(image, (500 - wide * fit / 2) * k, (273 - wide * tall / 2) * k, wide * fit * k, wide * tall * k);
  }).catch(() => undefined);
  if (name) for (const [x, angle] of [[17, -Math.PI / 2], [983, Math.PI / 2]] as const) {
    pen.save();
    pen.translate(x * k, 273 * k);
    pen.rotate(angle);
    fitted(pen, name.toUpperCase(), 0, 7 * k, 22 * k, 377 * k, face, '#fff8e5');
    pen.restore();
  }
  return asTexture(pen.canvas);
}

/** A strip of lettering for the table and the ribbon boards. */
export function boardTexture(words: string[], face: Lettering, body: string, ink: string, trim: string, width = 2048, height = 96) {
  const pen = canvas(width, height);
  pen.fillStyle = body;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = trim;
  pen.fillRect(0, height - 7, width, 7);
  const cell = width / words.length;
  words.forEach((word, i) => fitted(pen, word.toUpperCase(), cell * (i + .5), height * .72, height * .62, cell * .82, face, ink));
  return asTexture(pen.canvas);
}

/** The hanging scoreboard. It is only ever told the score the page has already shown. */
export class ScoreFace {
  private readonly pen = canvas(512, 288);
  readonly texture = asTexture(this.pen.canvas);
  private last = '';
  draw(board: { home: string; away: string; homeScore?: number; awayScore?: number; period: string }, colours: [string, string]) {
    const key = JSON.stringify([board, colours]);
    if (key === this.last) return;
    this.last = key;
    const { pen } = this, face = { family: '"Barlow Condensed", sans-serif', weight: 800 };
    pen.fillStyle = '#060b13';
    pen.fillRect(0, 0, 512, 288);
    pen.fillStyle = colours[0]; pen.fillRect(0, 0, 256, 14);
    pen.fillStyle = colours[1]; pen.fillRect(256, 0, 256, 14);
    for (const [x, name, score] of [[128, board.home, board.homeScore], [384, board.away, board.awayScore]] as const) {
      fitted(pen, name, x, 82, 58, 200, face, '#dfe9f3');
      fitted(pen, String(score ?? '–'), x, 208, 134, 210, face, '#ffd192');
    }
    fitted(pen, board.period, 256, 268, 46, 300, face, '#8fb0cc');
    this.texture.needsUpdate = true;
  }
}
export { lettering };
