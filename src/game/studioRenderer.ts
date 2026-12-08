import geometry from '../data/studioGeometry.json';
import { studioPlatePath, studioRecipe, type StudioAppearance } from './careerPortraits';

const sources = new Map<string, Promise<HTMLImageElement>>();
const compactHeads = new Map<string, Promise<Blob>>();
const profileHeads = new Map<string, Promise<Blob>>();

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

async function studioImage(plate: number, compact: boolean, features = false) {
  try {
    return { image: await loadImage(studioPlatePath(plate, compact, features)), native: true };
  } catch {
    return { image: await loadImage(studioPlatePath(plate, !compact, features)), native: false };
  }
}

async function render(face: Face, compact: boolean) {
  const g = geometry[face.plate];
  const [baseSource, patchSource] = await Promise.all([
    studioImage(face.plate, compact), studioImage(face.plate, compact, true),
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
  const stamp = (region: number[], variant: number, top: number) => {
    if (variant === 0) return;
    const [x,y,w,h] = region;
    c.drawImage(patches,0,(top+(variant-1)*h)*patches.height/atlasHeight,w*patches.width/atlasWidth,h*patches.height/atlasHeight,
      x*c.canvas.width/g.width,y*c.canvas.height/g.height,w*c.canvas.width/g.width,h*c.canvas.height/g.height);
  };
  stamp(g.eyes,face.eyes,0);
  stamp(g.nose,face.nose,2*g.eyes[3]);
  stamp(g.mouth,face.mouth,2*(g.eyes[3]+g.nose[3]));
  const pixels=shapePortrait(c.getImageData(0,0,c.canvas.width,c.canvas.height),face,g);
  const canvas=canvas2d(pixels.width,pixels.height);
  canvas.putImageData(pixels,0,0);
  const blob = await new Promise<Blob>((resolve,reject) => canvas.canvas.toBlob(value =>
    value ? resolve(value) : reject(new Error('Portrait encoding failed')), 'image/png'));
  return { blob, native: baseSource.native && patchSource.native };
}

export function getStudioHead(a: StudioAppearance, compact: boolean) {
  const key = a.seed + '/' + a.detailSeed;
  const cache = compact ? compactHeads : profileHeads;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key,hit);
    return hit;
  }
  const pending = render(studioRecipe(a),compact).then(({ blob, native }) => {
    // A cross-resolution fallback can serve this visit. Retry the native art
    // on the next visit even if the substitute rendered successfully.
    if (!native && cache.get(key) === pending) cache.delete(key);
    return blob;
  }).catch(error => {
    if (cache.get(key) === pending) cache.delete(key);
    throw error;
  });
  cache.set(key,pending);
  const limit = compact ? 100 : 8;
  if (cache.size>limit) cache.delete(cache.keys().next().value!);
  return pending;
}

export function studioSkin(plate: number) {
  return [geometry[plate].skin, geometry[plate].shade] as const;
}
