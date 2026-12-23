import { useLayoutEffect, useRef } from 'react';
import type { Team } from '../types/basketball';

/** The smallest a long name may shrink to, as a share of its normal size, before it breaks onto another line. */
const SMALLEST = .55;

/** Keeps every word of a club name whole: a name too long for its place is drawn smaller instead of being cut in two. */
function useWholeWords(text: string) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const name = ref.current;
    const place = name?.closest('.club-wordmark')?.parentElement;
    if (!name || !place || typeof ResizeObserver === 'undefined') return;
    // Allowing breaks inside words adds a line only when a word is too long for its place.
    const cut = () => {
      name.style.overflowWrap = 'normal';
      const whole = name.offsetHeight;
      const share = name.clientWidth / name.scrollWidth;
      name.style.overflowWrap = '';
      return name.offsetHeight > whole ? share : 0;
    };
    const fit = () => {
      name.style.fontSize = '';
      const normal = parseFloat(getComputedStyle(name).fontSize);
      let size = normal;
      // Small letters are not exactly in proportion, so a first try can still be a little too wide.
      for (let share = cut(), tries = 0; share && tries < 4 && size > normal * SMALLEST; share = cut(), tries++) {
        size = Math.max(normal * SMALLEST, size * share * .98);
        name.style.fontSize = size.toFixed(2) + 'px';
      }
    };
    fit();
    // Fitting changes the height of the place being watched, so it waits for the next frame.
    let frame = 0;
    const observer = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); });
    observer.observe(place);
    // Each club's lettering loads when it is first needed, and is a different width from the stand-in.
    document.fonts?.addEventListener('loadingdone', fit);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); document.fonts?.removeEventListener('loadingdone', fit); };
  }, [text]);
  return ref;
}

export function ClubWordmark({ team, compact = false }: { team: Pick<Team, 'name'> & Partial<Pick<Team, 'city'>>; compact?: boolean }) {
  const prefix = team.city?.trim() ? team.city.trim() + ' ' : '';
  const nickname = prefix && team.name.startsWith(prefix) ? team.name.slice(prefix.length) : '';
  const name = useWholeWords(nickname || team.name);
  return <span className={compact ? 'club-wordmark club-wordmark-compact' : 'club-wordmark'}>
    {nickname && <><span className="club-wordmark-place">{team.city}</span>{' '}</>}
    <span ref={name} className="club-wordmark-name">{nickname || team.name}</span>
  </span>;
}
