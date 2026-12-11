import originals from '../data/studioGeometry.json';
import world from '../data/worldStudioGeometry.json';
import { studioPlatePath, studioRecipe, type StudioAppearance } from './careerPortraits';

const geometry = [...originals,...world];
const sources = new Map<string, Promise<HTMLImageElement>>();
// One shared, decoded object URL per rendered head. Portraits that remount
// (returning to a roster, browsing dossiers) reuse it instead of creating and
// decoding a new image, so a known face paints in its first frame.
export type StudioHead = { promise: Promise<string>; url?: string; users: number; cached: boolean };
const compactHeads = new Map<string, StudioHead>();
const profileHeads = new Map<string, StudioHead>();
// A squad, a shortlist and the dossiers a GM flicks between all stay warm.
export const COMPACT_HEAD_LIMIT = 100;
export const PROFILE_HEAD_LIMIT = 32;

function loadImage(path: string) {
  const cached = sources.get(path);
  if (cached) return cached;
  const image = new Image();
  image.src = path;
  const ready = image.decode().then(() => image).catch(error => { sources.delete(path); throw error; });
  sources.set(path, ready);
  return ready;
}

function canvas2d(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Portrait canvas unavailable');
  return context;
}

function influence(distance: number) {
  if (distance <= -1 || distance >= 1) return 0;
  const weight = 1-distance*distance;
  return weight*weight;
}

type Face = ReturnType<typeof studioRecipe>;

// Eye donors replace the eyes and lids, never the brows. The base photograph's
// brows belong to its own hair colour and hairline, and a donor brow blended
// over them reads as a double or mistinted eyebrow. Every plate is registered
// so its brows end about 0.18 pupil spacings above the eye line and its upper
// lids start about 0.1 below that. Fade the donor in across that bare skin.
export const BROW_CLEARANCE = .17;
export const LID_TOP = .1;
type Geometry = typeof geometry[number];

// Inverse-map the photograph once. Distances are measured in pupil spacings
// so the compact card and the dossier describe exactly the same anatomy.
function shapePortrait(source: ImageData, face: Face, g: Geometry) {
  const { width, height, data } = source;
  const scale = height/g.height;
  const span = g.eyeDistance*scale;
  const centre = g.eyeX * scale;
  const pad = Math.ceil(.045*width);
  const dst = new ImageData(width+2*pad, height);
  const out = dst.data;
  for (let y=0; y<height; y++) {
    const from = (landmark: number) => (y-landmark*scale)/span;
    const eye = influence(from(g.eyeY)/.46);
    const nose = influence(from(g.noseY)/.53);
    const mouth = influence(from(g.mouthY)/.37);
    const chin = influence(from(g.chinY)/.8);
    const skull = 1 + .073*face.jaw*influence((from(g.chinY)+.2)/.67)
      + .065*face.cheeks*influence((from(g.noseY)+.08)/.7)
      + .060*face.forehead*influence((from(g.eyeY)+.78)/1.12);
    for (let x=0; x<dst.width; x++) {
      const offset = (x-pad-centre)/span;
      const side = offset < 0 ? -1 : 1;
      const socket = eye*influence((Math.abs(offset)-.5)/.47);
      const bridge = nose*influence(offset/.52);
      const lips = mouth*influence(offset/.70);
      const sx = centre + span*(offset/skull - side*.061*face.eyeSpacing*socket
        - offset*(.18*face.noseWidth*bridge + .18*face.mouthWidth*lips));
      const sy = y - span*(.048*face.eyeHeight*socket + .065*face.noseLength*bridge
        + .037*face.lipHeight*lips + .066*face.chin*chin*influence(offset/1.13));
      if (sx<0 || sx>width-1 || sy<0 || sy>height-1) continue;
      const ix=Math.floor(sx), iy=Math.floor(sy), dx=sx-ix, dy=sy-iy;
      const i00=4*(iy*width+ix), i01=i00+(ix+1<width ? 4 : 0);
      const down=iy+1<height ? 4*width : 0;
      const i10=i00+down, i11=i01+down;
      const w00=(1-dx)*(1-dy)*data[i00+3], w01=dx*(1-dy)*data[i01+3];
      const w10=(1-dx)*dy*data[i10+3], w11=dx*dy*data[i11+3];
      const alpha=w00+w01+w10+w11;
      if (alpha<.5) continue;
      const dest=4*(y*dst.width+x);
      for (let channel=0; channel<3; channel++) {
        out[dest+channel]=(data[i00+channel]*w00 + data[i01+channel]*w01
          + data[i10+channel]*w10 + data[i11+channel]*w11)/alpha;
      }
      out[dest+3]=alpha;
    }
  }
  return dst;
}

async function studioImage(plate: number, compact: boolean, features: boolean | 3 = false) {
  try {
    return { image: await loadImage(studioPlatePath(plate, compact, features)), native: true };
  } catch {
    return { image: await loadImage(studioPlatePath(plate, !compact, features)), native: false };
  }
}

async function render(face: Face, compact: boolean) {
  const g = geometry[face.plate];
  // The third-donor atlas is fetched only when this face was cast from it.
  const extra = face.eyes === 3 || face.nose === 3 || face.mouth === 3;
  const [baseSource, patchSource, extraSource] = await Promise.all([
    studioImage(face.plate, compact), studioImage(face.plate, compact, true),
    extra ? studioImage(face.plate, compact, 3) : undefined,
  ]);
  const patches = patchSource.image;
  // Give input, navigation and painting a turn between simultaneously visible cards.
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  const height = compact ? 144 : g.height;
  const c = canvas2d(Math.round(g.width * height / g.height), height);
  if (!baseSource.native) c.imageSmoothingQuality = 'high';
  c.drawImage(baseSource.image, 0, 0, c.canvas.width, height);
  const atlasWidth = Math.max(g.eyes[2],g.nose[2],g.mouth[2]);
  const atlasHeight = 2*(g.eyes[3]+g.nose[3]+g.mouth[3]);
  const extraHeight = g.eyes[3]+g.nose[3]+g.mouth[3];
  const stamp = (region: number[], variant: number, top: number, keepBrows = false) => {
    if (variant === 0) return;
    const [x,y,w,h] = region;
    // Variants 1 and 2 are stacked in the two-variant atlas; the single third
    // donor of each feature sits at the matching band of the -features2 atlas.
    const source = variant === 3 && extraSource ? extraSource.image : patches;
    const sourceTop = variant === 3 ? top/2 : top+(variant-1)*h;
    const sourceHeight = variant === 3 ? extraHeight : atlasHeight;
    const from = [0,sourceTop*source.height/sourceHeight,w*source.width/atlasWidth,h*source.height/sourceHeight] as const;
    const yScale = c.canvas.height/g.height;
    const to = [x*c.canvas.width/g.width,y*yScale,w*c.canvas.width/g.width,h*yScale] as const;
    if (!keepBrows) {
      c.drawImage(source,...from,...to);
      return;
    }
    const layer = canvas2d(Math.ceil(to[2]), Math.ceil(to[3]));
    layer.drawImage(source,...from,0,0,to[2],to[3]);
    const fade = layer.createLinearGradient(0,(g.eyeY-BROW_CLEARANCE*g.eyeDistance)*yScale-to[1],0,(g.eyeY-LID_TOP*g.eyeDistance)*yScale-to[1]);
    fade.addColorStop(0,'rgba(0,0,0,0)');
    fade.addColorStop(1,'#000');
    layer.globalCompositeOperation = 'destination-in';
    layer.fillStyle = fade;
    layer.fillRect(0,0,layer.canvas.width,layer.canvas.height);
    c.drawImage(layer.canvas,to[0],to[1]);
  };
  stamp(g.eyes,face.eyes,0,true);
  stamp(g.nose,face.nose,2*g.eyes[3]);
  stamp(g.mouth,face.mouth,2*(g.eyes[3]+g.nose[3]));
  const pixels=shapePortrait(c.getImageData(0,0,c.canvas.width,c.canvas.height),face,g);
  const canvas=canvas2d(pixels.width,pixels.height);
  canvas.putImageData(pixels,0,0);
  const blob = await new Promise<Blob>((resolve,reject) => canvas.canvas.toBlob(value =>
    value ? resolve(value) : reject(new Error('Portrait encoding failed')), 'image/png'));
  return { blob, native: baseSource.native && patchSource.native && (extraSource?.native ?? true) };
}

function headKey(a: StudioAppearance) {
  return (a.bank ? 'bank'+a.bank+':' : '') + (a.faces ? a.faces + ':' : '') + a.seed + '/' + a.detailSeed;
}

function revokeUnused(head: StudioHead) {
  if (head.cached || head.users || !head.url) return;
  URL.revokeObjectURL(head.url);
  head.url = undefined;
}

function retire(cache: Map<string, StudioHead>, key: string, head: StudioHead) {
  if (cache.get(key) === head) cache.delete(key);
  head.cached = false;
  revokeUnused(head);
}

function decode(url: string) {
  const image = new Image();
  image.src = url;
  return image.decode().catch(() => undefined);
}

/** The ready URL of a head that is already rendered, for a portrait's first frame. */
export function peekStudioHead(a: StudioAppearance, compact: boolean) {
  return (compact ? compactHeads : profileHeads).get(headKey(a))?.url;
}

/** Render (or reuse) a head and keep its URL alive until releaseStudioHead. */
export function holdStudioHead(a: StudioAppearance, compact: boolean): StudioHead {
  const key = headKey(a);
  const cache = compact ? compactHeads : profileHeads;
  let head = cache.get(key);
  if (head) {
    cache.delete(key);
    cache.set(key, head);
  } else {
    const entry: StudioHead = { promise: Promise.resolve(''), users: 0, cached: true };
    entry.promise = render(studioRecipe(a), compact).then(async ({ blob, native }) => {
      const url = URL.createObjectURL(blob);
      entry.url = url;
      await decode(url);
      // A cross-resolution fallback can serve this visit. Retry the native art
      // on the next visit even if the substitute rendered successfully.
      if (!native) retire(cache, key, entry);
      return url;
    }).catch(error => {
      retire(cache, key, entry);
      throw error;
    });
    cache.set(key, entry);
    const limit = compact ? COMPACT_HEAD_LIMIT : PROFILE_HEAD_LIMIT;
    for (const [oldKey, old] of cache) {
      if (cache.size <= limit) break;
      retire(cache, oldKey, old);
    }
    head = entry;
  }
  head.users++;
  return head;
}

export function releaseStudioHead(head: StudioHead) {
  head.users = Math.max(0, head.users - 1);
  revokeUnused(head);
}

export function studioSkin(plate: number) {
  return [geometry[plate].skin, geometry[plate].shade] as const;
}
