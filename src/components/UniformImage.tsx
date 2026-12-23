import { useEffect, useState } from 'react';
import type { KitSide, KitTeam } from '../game/clubVisuals';
import { fabricKey, uniformFabric, uniformHeight, uniformWidth, type UniformView } from '../game/uniformFabric';
import { customPreview, stockUniform } from './uniformArt';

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
  const url = stockUniform(team, side, view, small);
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
