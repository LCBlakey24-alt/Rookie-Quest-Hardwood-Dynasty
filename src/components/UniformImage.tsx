import { useEffect, useState } from 'react';
import stock from '../data/uniformStock.json';
import { kitSides, type KitSide, type KitTeam } from '../game/clubVisuals';
import {
  assetName,
  fabricKey,
  paintUniform,
  uniformFabric,
  uniformHeight,
  uniformWidth,
  type Fabric,
  type UniformView,
} from '../game/uniformFabric';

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
function customPreview(key: string, fabric: Fabric, view: UniformView) {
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
export function UniformImage({
  team,
  side,
  view = 'front',
  small = false,
}: {
  team: KitTeam;
  side: KitSide;
  view?: UniformView;
  small?: boolean;
}) {
  const fabric = uniformFabric(team, side);
  const signature = fabricKey(fabric);
  const url =
    signatures[team.id]?.[kitSides.indexOf(side)] === signature
      ? assetRoot + 'kits/' + team.id + '/' + assetName(side, view, small)
      : undefined;
  const key = signature + view;
  const [custom, setCustom] = useState<{ key: string; src: string }>();
  useEffect(() => {
    if (url) return;
    let active = true;
    customPreview(key, fabric, view)
      .then((src) => {
        if (active) setCustom({ key, src });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url, key]); // The key encodes every fabric input and the view.
  const src = url ?? (custom?.key === key ? custom.src : undefined);
  return src ? (
    <image
      href={src}
      width={uniformWidth}
      height={uniformHeight}
      data-uniform-source={url ? 'stock' : 'custom'}
    />
  ) : null;
}

export function KitThumbnail({ team, side }: { team: KitTeam; side: KitSide }) {
  return (
    <svg
      className="uniform-thumb"
      viewBox="0 0 280 640"
      width="35"
      height="80"
      role="img"
      aria-label={team.name + ' ' + side + ' uniform'}
    >
      <UniformImage team={team} side={side} small />
    </svg>
  );
}
