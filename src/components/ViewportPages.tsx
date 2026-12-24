import { useRef } from 'react';
import { pageWindow } from '../singleScreen';

/** A bounded collection, never a scrolling or clipped list. Index is clamped when filters change. */
export function ViewportPages({ label, total, page, size, onPage }: {
  label: string; total: number; page: number; size: number; onPage: (page: number) => void;
}) {
  const range = pageWindow(total, page, size);
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const move = (direction: -1 | 1) => {
    const target = range.page + direction;
    if (target < 0 || target >= range.count) return;
    onPage(target);
    if (target === 0 || target === range.count - 1) {
      // The pressed button is disabled at this new boundary; keep focus on the still-available direction.
      requestAnimationFrame(() => (target === 0 ? next.current : previous.current)?.focus({preventScroll: true}));
    }
  };
  return <nav className="viewport-pages" aria-label={`${label} pages`}>
    <button type="button" className="option-button" ref={previous} disabled={range.page === 0} onClick={() => move(-1)}>Previous {label.toLowerCase()}</button>
    <span role="status" aria-live="polite">Page {range.page + 1} of {range.count} · {total ? range.start + 1 : 0}–{range.end} of {total}</span>
    <button type="button" className="option-button" ref={next} disabled={range.page + 1 === range.count} onClick={() => move(1)}>Next {label.toLowerCase()}</button>
  </nav>;
}
