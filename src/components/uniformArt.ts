import stock from '../data/uniformStock.json';
import { kitSides, type KitSide, type KitTeam } from '../game/clubVisuals';
import { assetName, fabricKey, paintUniform, uniformFabric, uniformHeight, uniformWidth, type Fabric, type UniformView } from '../game/uniformFabric';

const signatures: Record<string, string[]> = stock;
const materials = new Map<UniformView, Promise<ImageData>>();
const previews = new Map<string, Promise<string>>();
const assetRoot = import.meta.env.BASE_URL + 'assets/';

function materialFor(view: UniformView) {
  let pending = materials.get(view);
  if (!pending) {
    pending = (async () => {
      const image = new Image();
      image.src = assetRoot + 'kit-materials/' + view + '.png';
      await image.decode();
      const ctx = canvasContext();
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, uniformWidth, uniformHeight);
    })().catch((error) => {
      materials.delete(view);
      throw error;
    });
    materials.set(view, pending);
  }
  return pending;
}
function canvasContext() {
  const canvas = document.createElement('canvas');
  canvas.width = uniformWidth;
  canvas.height = uniformHeight;
  const context = canvas.getContext('2d');
  if (!context) throw Error('Canvas unavailable');
  return context;
}
export function customPreview(key: string, fabric: Fabric, view: UniformView) {
  let pending = previews.get(key);
  if (!pending) {
    pending = materialFor(view)
      .then((material) => {
        const ctx = canvasContext();
        const pixels = ctx.createImageData(uniformWidth, uniformHeight);
        pixels.data.set(paintUniform(material.data, fabric, view));
        ctx.putImageData(pixels, 0, 0);
        return ctx.canvas.toDataURL('image/webp', 0.88);
      })
      .catch((error) => {
        previews.delete(key);
        throw error;
      });
    if (previews.size >= 36) previews.delete(previews.keys().next().value!);
    previews.set(key, pending);
  }
  return pending;
}

/** The finished picture of a kit when the game ships one. An edited kit is painted on request by customPreview. */
export function stockUniform(team: KitTeam, side: KitSide, view: UniformView, small = false) {
  const signature = fabricKey(uniformFabric(team, side));
  return signatures[team.id]?.[kitSides.indexOf(side)] === signature
    ? assetRoot + 'kits/' + team.id + '/' + assetName(side, view, small) : undefined;
}

export async function uniformSource(team: KitTeam, side: KitSide, view: UniformView) {
  const fabric = uniformFabric(team, side);
  return stockUniform(team, side, view) ?? customPreview(fabricKey(fabric) + view, fabric, view);
}
