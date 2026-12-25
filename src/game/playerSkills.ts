import { agingSkillLoss, preCurveOverall } from './careerAging';
import { teamTrainingBonus } from './teamTrainingProgress';
import type { CourtSpotId } from './courtSkills';
import type { Player } from '../types/basketball';

export const skillLabels = {
  finish: 'Rim finishing', paint: 'Short paint touch', mid: 'Mid-range', corner: 'Corner three',
  above: 'Above-the-break three', freeThrow: 'Free throws', handle: 'Ball handling',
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
type ShotQuality = { expectedMakes: number; coveredAttempts: number };
export type ShotSpots = Partial<Record<CourtSpotId, [number, number]>>;
export type ShotLine = { spots?: ShotSpots; quality?: Partial<Record<ShotZone, ShotQuality>>; zones: Record<ShotZone, [number, number]>; ft: [number, number]; freeThrowPoints?: number; used: number; turnovers: number; oreb: number };

export function newShotLine(trackSpots = false): ShotLine {
  return { ...(trackSpots ? { spots: {} } : {}), zones: { rim: [0, 0], paint: [0, 0], mid: [0, 0], corner: [0, 0], above: [0, 0] }, ft: [0, 0], used: 0, turnovers: 0, oreb: 0 };
}
export function recordShotSpot(line: ShotLine, spot: CourtSpotId, made: boolean) {
  if (!line.spots) return;
  const previous = line.spots[spot] ?? [0, 0];
  line.spots[spot] = [previous[0] + Number(made), previous[1] + 1];
}

export function recordShotQuality(line: ShotLine, zone: ShotZone, chance: number) {
  const quality = line.quality ??= {};
  const previous = quality[zone];
  quality[zone] = { expectedMakes: (previous?.expectedMakes ?? 0) + chance, coveredAttempts: (previous?.coveredAttempts ?? 0) + 1 };
}

// Coverage and makes travel independently: an old first half or an artificial OT basket
// can have actual attempts with no corresponding model probability.
export function readShotQuality(line: ShotLine, zone: ShotZone): ShotQuality | undefined {
  const value = line.quality?.[zone];
  if (!value || !Number.isInteger(value.coveredAttempts) || value.coveredAttempts <= 0
    || value.coveredAttempts > line.zones[zone][1]
    || !Number.isFinite(value.expectedMakes) || value.expectedMakes <= 0 || value.expectedMakes >= value.coveredAttempts) return undefined;
  return value;
}

export function mergeShotLines(a: ShotLine | undefined, b: ShotLine | undefined) {
  if (!a || !b) return a ?? b;
  const merged = newShotLine(Boolean(a.spots || b.spots));
  if (merged.spots) {
    for (const source of [a.spots, b.spots]) {
      for (const [key, value] of Object.entries(source ?? {}) as [CourtSpotId, [number, number]][]) {
        const old = merged.spots[key] ?? [0, 0];
        merged.spots[key] = [old[0] + value[0], old[1] + value[1]];
      }
    }
  }
  for (const z of shotZones) {
    merged.zones[z] = [a.zones[z][0] + b.zones[z][0], a.zones[z][1] + b.zones[z][1]];
    const x = readShotQuality(a, z);
    const y = readShotQuality(b, z);
    if (x || y) (merged.quality ??= {})[z] = {
      expectedMakes: (x?.expectedMakes ?? 0) + (y?.expectedMakes ?? 0),
      coveredAttempts: (x?.coveredAttempts ?? 0) + (y?.coveredAttempts ?? 0),
    };
  }
  merged.ft = [a.ft[0] + b.ft[0], a.ft[1] + b.ft[1]];
  if(a.freeThrowPoints!==undefined||b.freeThrowPoints!==undefined)merged.freeThrowPoints=(a.freeThrowPoints??a.ft[0])+(b.freeThrowPoints??b.ft[0]);
  merged.used = a.used + b.used;
  merged.turnovers = a.turnovers + b.turnovers;
  merged.oreb = a.oreb + b.oreb;
  return merged;
}

const authored: Record<string, Partial<PlayerSkills>> = {
  'bristol-2': { corner: 87, above: 73, handle: 59, perimeter: 79 }, // Dante Vale, 76 OVR
  'newcastle-1': { corner: 66, above: 80, handle: 86, pass: 87, perimeter: 68 }, // Finn Gallagher, 76 OVR
};

export const neutralShootingRatings = { paint: 72, mid: 72, freeThrow: 76 } as const;

export function seedShootingRatings(player: Player): Player {
  const base = 72 + (player.overall - 72) * .57;
  const style = player.archetype;
  const shooter = ['Sharpshooter', 'Stretch Big'].includes(style);
  const guard = player.position === 'PG' || player.position === 'SG';
  const clamp = (value: number) => Math.max(40, Math.min(95, Math.round(value)));
  const variation = (label: string) => (playerHash(player.id, label) % 11) - 5;
  const profile = {
    paint: clamp(base + (['Slasher', 'Playmaking Big'].includes(style) ? 8 : 0) + variation('paint')),
    mid: clamp(base + (shooter ? 8 : guard ? 3 : player.position === 'C' ? -8 : 0) + variation('mid')),
    freeThrow: clamp(base + (shooter ? 11 : guard ? 7 : player.position === 'C' ? -8 : 2) + variation('freeThrow')),
  };
  const authoredShooting = player.id === 'bristol-2' ? { paint: 68, mid: 83, freeThrow: 88 }
    : player.id === 'newcastle-1' ? { paint: 81, mid: 78, freeThrow: 82 }
    : profile;
  return { ...player, skills: { ...authoredShooting, ...player.skills } };
}

function playerHash(id: string, key: string) {
  let hash = 0;
  for (const ch of `${id}:${key}`) hash = Math.imul(hash, 31) + ch.charCodeAt(0) | 0;
  return hash >>> 0;
}

export function playerSkills(player: Player): PlayerSkills {
  const big = ['C', 'PF'].includes(player.position);
  const guard = ['PG', 'SG'].includes(player.position);
  const matches = (...archetypes: string[]) => archetypes.includes(player.archetype);
  const base = preCurveOverall(player);
  const map: PlayerSkills = {
    ...neutralShootingRatings,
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
    const neutral = key === 'paint' || key === 'mid' || key === 'freeThrow' ? neutralShootingRatings[key] : undefined;
    const value = player.skills?.[key] ?? authored[player.id]?.[key] ?? neutral ?? (map[key] + playerHash(player.id, key) % 9 - 4);
    const trained = player.campSkillGains?.[key];
    const bonus = typeof trained === 'number' && Number.isFinite(trained) ? Math.max(0, Math.min(8, Math.floor(trained))) : 0;
    map[key] = Math.min(99, Math.max(25, Math.min(99, Number.isFinite(value) ? value : neutral ?? base) - Math.round(agingSkillLoss(player,key))) + bonus + teamTrainingBonus(player, key));
  }
  return map;
}

/** Malformed or older saves keep the legacy role rather than inventing a preference. */
export function registeredOffensivePreference(player: Player): OffensiveRole | undefined {
  const stored=player.offensivePreference;
  return stored?.version===1 && offensiveRoles.includes(stored.role) ? stored.role : undefined;
}
export function preferredOffensiveRole(player: Player): OffensiveRole {
  return registeredOffensivePreference(player) ?? resolvedRole(player);
}

export function resolvedRole(player: Player, configured?: OffensiveRole, respectPreference = false): OffensiveRole {
  if (configured && offensiveRoles.includes(configured) && configured !== 'Automatic') return configured;
  const preference=respectPreference ? registeredOffensivePreference(player) : undefined;
  if(preference!==undefined)return preference;
  if (player.archetype === 'Sharpshooter' || player.archetype === 'Stretch Big') return 'Corner Spacer';
  if (player.position === 'PG' || player.archetype === 'Floor General') return 'Lead Creator';
  if (['Rim Protector', 'Glass Cleaner'].includes(player.archetype)) return 'Roll Big';
  return 'Automatic';
}

/** An explicit unfamiliar role is still followed. It has a small execution cost
 * until a specialist accepts the new preference. Balanced preferences are adaptable.
 * This modifies execution only, never the displayed ability ratings. */
export function preferenceMismatchCost(player: Player, configured?: OffensiveRole) {
  const preference=registeredOffensivePreference(player);
  if (!preference||preference==='Automatic'||!configured||configured==='Automatic'||!offensiveRoles.includes(configured)||configured===preference)return 0;
  return Math.min(.012,.006+Math.max(0,70-player.morale)*.00015);
}
