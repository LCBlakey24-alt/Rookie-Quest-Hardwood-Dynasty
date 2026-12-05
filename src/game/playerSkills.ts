import type { Player } from '../types/basketball';

export const skillLabels = {
  finish: 'Rim finishing', corner: 'Corner three', above: 'Above-the-break three', handle: 'Ball handling',
  pass: 'Passing', perimeter: 'Perimeter defence', protect: 'Rim protection',
  offensiveBoard: 'Offensive rebounding', defensiveBoard: 'Defensive rebounding',
} as const;
export type Skill = keyof typeof skillLabels;
export type PlayerSkills = Record<Skill, number>;
export const offensiveRoles = ['Automatic', 'Corner Spacer', 'Lead Creator', 'Roll Big'] as const;
export type OffensiveRole = typeof offensiveRoles[number];
export const shotZones = ['rim', 'paint', 'mid', 'corner', 'above'] as const;
export type ShotZone = typeof shotZones[number];
export const zoneLabels: Record<ShotZone, string> = {
  rim: 'Rim', paint: 'Non-rim paint', mid: 'Mid-range', corner: 'Corner three', above: 'Above-the-break three',
};
export type ShotLine = { zones: Record<ShotZone, [number, number]>; ft: [number, number]; used: number; turnovers: number; oreb: number };

export function newShotLine(): ShotLine {
  return { zones: { rim: [0, 0], paint: [0, 0], mid: [0, 0], corner: [0, 0], above: [0, 0] }, ft: [0, 0], used: 0, turnovers: 0, oreb: 0 };
}
export function mergeShotLines(a: ShotLine | undefined, b: ShotLine | undefined) {
  if (!a || !b) return a ?? b;
  const merged = newShotLine();
  for (const z of shotZones) merged.zones[z] = [a.zones[z][0] + b.zones[z][0], a.zones[z][1] + b.zones[z][1]];
  merged.ft = [a.ft[0] + b.ft[0], a.ft[1] + b.ft[1]];
  merged.used = a.used + b.used;
  merged.turnovers = a.turnovers + b.turnovers;
  merged.oreb = a.oreb + b.oreb;
  return merged;
}

const authored: Record<string, Partial<PlayerSkills>> = {
  'bristol-2': { corner: 87, above: 73, handle: 59, perimeter: 79 }, // Dante Vale, 76 OVR
  'newcastle-1': { corner: 66, above: 80, handle: 86, pass: 87, perimeter: 68 }, // Finn Gallagher, 76 OVR
};

export function playerSkills(player: Player): PlayerSkills {
  const big = ['C', 'PF'].includes(player.position);
  const guard = ['PG', 'SG'].includes(player.position);
  const matches = (...archetypes: string[]) => archetypes.includes(player.archetype);
  const base = player.overall;
  const map: PlayerSkills = {
    finish: base + (big ? 6 : 0) + (matches('Slasher','Rim Protector') ? 10 : 0),
    corner: base + (matches('Sharpshooter','Stretch Big') ? 10 : big ? -15 : -2),
    above: base + (matches('Sharpshooter','Stretch Big','Floor General') ? 5 : big ? -18 : -3),
    handle: base + (guard ? 4 : big ? -14 : -3) + (matches('Floor General','Sixth Man') ? 8 : 0),
    pass: base + (guard ? 2 : big ? -7 : 0) + (matches('Floor General','Playmaking Big') ? 11 : 0),
    perimeter: base + (big ? -9 : 1) + (matches('Lockdown Defender','Two-Way Wing') ? 12 : 0),
    protect: base + (big ? 8 : -16) + (matches('Rim Protector') ? 13 : 0),
    offensiveBoard: base + (big ? 8 : -14) + (matches('Glass Cleaner') ? 9 : 0),
    defensiveBoard: base + (big ? 8 : -10) + (matches('Glass Cleaner') ? 9 : 0),
  };
  for (const key of Object.keys(map) as Skill[]) {
    let hash = 0;
    for (const ch of `${player.id}:${key}`) hash = Math.imul(hash, 31) + ch.charCodeAt(0) | 0;
    const value = player.skills?.[key] ?? authored[player.id]?.[key] ?? (map[key] + (hash >>> 0) % 9 - 4);
    map[key] = Number.isFinite(value) ? Math.max(25, Math.min(99, value)) : base;
  }
  return map;
}

export function resolvedRole(player: Player, configured?: OffensiveRole): OffensiveRole {
  if (configured && offensiveRoles.includes(configured) && configured !== 'Automatic') return configured;
  if (player.archetype === 'Sharpshooter' || player.archetype === 'Stretch Big') return 'Corner Spacer';
  if (player.position === 'PG' || player.archetype === 'Floor General') return 'Lead Creator';
  if (['Rim Protector', 'Glass Cleaner'].includes(player.archetype)) return 'Roll Big';
  return 'Automatic';
}
