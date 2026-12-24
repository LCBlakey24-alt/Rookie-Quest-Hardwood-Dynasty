import type { StaffRole } from './staffManagement';
import { blend } from './clubTheme';
import { clubStrip, type KitTeam } from './clubVisuals';

export const staffOutfits = {
  polo: 'Coaching polo',
  pullover: 'Performance quarter-zip',
  vest: 'Scouting vest',
  blazer: 'Front-office blazer',
} as const;
export type StaffOutfit = keyof typeof staffOutfits;

export const outfitForRole = {
  'Assistant Coach': 'polo',
  'Development Coach': 'polo',
  'Shooting Coach': 'polo',
  'Defensive Coordinator': 'polo',
  'Offensive Coordinator': 'polo',
  'Strength & Conditioning Coach': 'pullover',
  Physio: 'pullover',
  'Head Scout': 'vest',
  'Recruitment Scout': 'vest',
  'International Scout': 'vest',
  'Data Analyst': 'blazer',
  'Contracts Specialist': 'blazer',
  'General Manager': 'blazer',
  'Media Officer': 'blazer',
  'Communications Director': 'blazer',
} as const satisfies Record<StaffRole, StaffOutfit>;

export function staffFabric(outfit: StaffOutfit, team?: KitTeam) {
  if (!team) return { shell: '#647180', trim: '#c4c9ce' };
  const home = clubStrip(team, 'home');
  const shells = {
    polo: home.body,
    pullover: blend(home.body, home.motif, .48),
    vest: blend(home.motif, home.body, .10),
    blazer: blend('#333b45', home.body, .09),
  };
  return { shell: shells[outfit], trim: home.trim };
}
