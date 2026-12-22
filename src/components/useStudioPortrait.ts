import { useEffect, useState } from 'react';
import { isStudioAppearance, studioPlatePath, studioRecipe, type StudioAppearance } from '../game/careerPortraits';
import { holdStudioHead, peekStudioHead, releaseStudioHead, studioSkin } from '../game/studioRenderer';
import type { PlayerAppearance } from '../game/clubVisuals';

export function useStudioPortrait(appearance: PlayerAppearance | undefined, compact: boolean) {
  const studio = isStudioAppearance(appearance) ? appearance : undefined;
  const seed = studio?.seed;
  const bank = studio?.bank;
  const detailSeed = studio?.detailSeed;
  const reserve = studio?.reserve;
  const faces = studio?.faces;
  const key = reserve === undefined ? `studio-${bank ? 'bank'+bank+'-' : ''}${faces ?? 1}-${seed}-${detailSeed}` : `reserve-${reserve}`;
  const cacheKey = key + (compact ? '/small' : '/full');
  const [result, setResult] = useState<{ key: string; url?: string }>();

  useEffect(() => {
    if (seed === undefined || detailSeed === undefined || reserve !== undefined) return;
    const head = holdStudioHead({ version: 2, seed, detailSeed, faces, bank }, compact);
    let active = true;
    head.promise.then(url => {
      if (active) setResult({ key: cacheKey, url });
    }, () => {
      if (active) setResult({ key: cacheKey });
    });
    return () => {
      active = false;
      releaseStudioHead(head);
    };
  }, [seed, detailSeed, reserve, faces, bank, compact, cacheKey]);

  if (!studio) return undefined;
  const plate = reserve ?? studioRecipe(studio).plate;
  // Never show a previous person's face: only a head for this exact identity
  // and size counts. One already rendered is ready in this very render.
  const generated = result?.key === cacheKey ? result
    : reserve === undefined ? { key: cacheKey, url: peekStudioHead(studio, compact) } : undefined;
  const url = generated?.url;
  return {
    key,
    kind: reserve === undefined ? 'generated' : 'reserve',
    url: reserve === undefined ? url : studioPlatePath(reserve, compact),
    plate,
    skin: studioSkin(plate),
    // Rendered heads are decoded before they are handed out, so they can be shown in full at once.
    decoded: reserve === undefined && Boolean(url),
    failed: reserve === undefined && result?.key === cacheKey && !result.url,
  };
}

// While a squad list is open, quietly render each member's dossier head in
// turn during browser idle time. Opening any profile then paints its full-size
// face in the first frame, even without a hover first. The profile cache holds
// a whole squad, so warming never evicts a face that is on screen.
export function startSquadWarmup(players: { appearance?: PlayerAppearance }[]) {
  const queue = players.map(player => player.appearance)
    .filter((a): a is StudioAppearance => isStudioAppearance(a) && a.reserve === undefined);
  let stopped = false;
  let handle = 0;
  const idle = (run: () => void) => window.requestIdleCallback
    ? window.requestIdleCallback(() => run()) : window.setTimeout(run, 300);
  const rest = (id: number) => window.cancelIdleCallback
    ? window.cancelIdleCallback(id) : window.clearTimeout(id);
  const step = () => {
    const appearance = queue.shift();
    if (!appearance || stopped) return;
    const head = holdStudioHead(appearance, false);
    // One face at a time: the next render waits for this one and for idle.
    head.promise.catch(() => undefined).then(() => {
      releaseStudioHead(head);
      if (!stopped && queue.length) handle = idle(step);
    });
  };
  handle = idle(step);
  return () => { stopped = true; rest(handle); };
}

export function useSquadWarmup(players: { appearance?: PlayerAppearance }[]) {
  const key = players.map(({ appearance: a }) => isStudioAppearance(a) && a.reserve === undefined
    ? `${a.bank ?? ''}/${a.faces ?? ''}:${a.seed}/${a.detailSeed}` : '').join('|');
  useEffect(() => startSquadWarmup(players),
    // The joined identity key tracks exactly the faces worth warming.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]);
}

/** Render a player's dossier head ahead of time without keeping it alive. */
export function warmDossierPortrait(appearance: PlayerAppearance | undefined) {
  if (!isStudioAppearance(appearance) || appearance.reserve !== undefined) return;
  releaseStudioHead(holdStudioHead(appearance, false));
}

// Once pointer or controller focus rests on a player, prepare their dossier
// face so it is usually ready when the profile opens. Rapid scrolling through
// a list never stops long enough to start a render.
export const DOSSIER_WARMUP_DELAY = 160;
export function useDossierWarmup(appearance: PlayerAppearance | undefined) {
  const [timer] = useState(() => ({ id: 0 }));
  useEffect(() => () => window.clearTimeout(timer.id), [timer]);
  const cancel = () => window.clearTimeout(timer.id);
  const rest = () => {
    cancel();
    timer.id = window.setTimeout(() => warmDossierPortrait(appearance), DOSSIER_WARMUP_DELAY);
  };
  return { onPointerEnter: rest, onFocus: rest, onPointerLeave: cancel, onBlur: cancel };
}
