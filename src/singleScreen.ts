import { useSyncExternalStore } from 'react';

/** Only normal type size gets the one-screen treatment. Other widths/type sizes deliberately reflow. */
export function rosterPageCapacity(width: number, height: number, typeSize: number) {
  if (typeSize !== 100 || width < 981 || height < 650 || width < height) return 0;
  return height >= 900 ? 4 : 2;
}

export function pageWindow(total: number, requested: number, capacity: number) {
  const size = Math.max(1, Math.floor(capacity));
  const count = Math.max(1, Math.ceil(total / size));
  const page = Math.min(count - 1, Math.max(0, Math.floor(requested)));
  return { page, count, start: page * size, end: Math.min(total, (page + 1) * size) };
}
function subscribeViewport(notify: () => void) {
  window.addEventListener('resize', notify);
  return () => window.removeEventListener('resize', notify);
}
export function useRosterPageCapacity(typeSize: number) {
  return useSyncExternalStore(subscribeViewport, () => rosterPageCapacity(innerWidth, innerHeight, typeSize), () => 0);
}
