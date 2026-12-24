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

const GROUP_KEY='hardwood-nav-collapsed-groups-v1';
export const sidebarGroupNames=['Front office','Squad','Recruitment','Club','Competition'] as const;
export type SidebarGroupName=typeof sidebarGroupNames[number];
export function validSidebarGroups(raw:unknown):SidebarGroupName[]{
  if(!Array.isArray(raw))return [];
  return sidebarGroupNames.filter(name=>raw.includes(name));
}
export function readSidebarGroups(){
  try{return validSidebarGroups(JSON.parse(readLocalPreference(GROUP_KEY)??'[]'));}catch{return [];}
}
export function writeSidebarGroups(groups:readonly SidebarGroupName[]){
  writeLocalPreference(GROUP_KEY,JSON.stringify(validSidebarGroups(groups)));
}
export function toggleSidebarGroup(groups:readonly SidebarGroupName[],name:SidebarGroupName){
  return groups.includes(name)?groups.filter(g=>g!==name):validSidebarGroups([...groups,name]);
}
