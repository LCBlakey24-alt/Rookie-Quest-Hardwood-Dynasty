import { useEffect, useState } from 'react';
import { isStudioAppearance, studioPlatePath, studioRecipe, type StudioAppearance } from '../game/careerPortraits';
import { getStudioHead, studioSkin } from '../game/studioRenderer';
import type { PlayerAppearance } from '../game/clubVisuals';

export function useStudioPortrait(appearance: PlayerAppearance | undefined, compact: boolean) {
  const studio = isStudioAppearance(appearance) ? appearance : undefined;
  const seed = studio?.seed;
  const detailSeed = studio?.detailSeed;
  const reserve = studio?.reserve;
  const key = reserve === undefined ? `studio-1-${seed}-${detailSeed}` : `reserve-${reserve}`;
  const cacheKey = key + (compact ? '/small' : '/full');
  const [result, setResult] = useState<{ key: string; url?: string }>();

  useEffect(() => {
    if (seed === undefined || detailSeed === undefined || reserve !== undefined) return;
    const saved: StudioAppearance = { version: 2, seed, detailSeed };
    let active = true;
    let url: string | undefined;
    getStudioHead(saved, compact).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setResult({ key: cacheKey, url });
    }).catch(() => {
      if (active) setResult({ key: cacheKey });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [seed, detailSeed, reserve, compact, cacheKey]);

  if (!studio) return undefined;
  const plate = reserve ?? studioRecipe(studio).plate;
  const generated = result?.key === cacheKey ? result : undefined;
  return {
    key,
    kind: reserve === undefined ? 'generated' : 'reserve',
    url: reserve === undefined ? generated?.url : studioPlatePath(reserve, compact),
    skin: studioSkin(plate),
    failed: reserve === undefined && generated !== undefined && !generated.url,
  };
}
