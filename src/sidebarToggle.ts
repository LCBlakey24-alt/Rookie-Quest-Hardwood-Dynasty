import { readLocalPreference, writeLocalPreference } from './game/localSave';

const STORAGE_KEY = 'hoop-dynasty-sidebar-collapsed';

export function readSidebarCollapsed() {
  return readLocalPreference(STORAGE_KEY) === 'true';
}

export function writeSidebarCollapsed(collapsed: boolean) {
  writeLocalPreference(STORAGE_KEY, String(collapsed));
}

/** A sticky calendar is at viewport top after scrolling. Leave a gap below it. */
export function matchDayScrollTop(sectionTop: number, currentScroll: number, calendarHeight: number, gap = 12) {
  return Math.max(0, sectionTop + currentScroll - calendarHeight - gap);
}
