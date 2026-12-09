import type { PlayerAppearance } from './clubVisuals';
import { seededDrawKey } from './competitionRules';

export type CareerPortraits = { version: 1; seed: number; firstSeason: number; faces?: 3 };
export type StudioAppearance = Extract<PlayerAppearance, { version: 2 }>;
const studioSize = 24;
// Cast the ten named free agents once so their identities agree across universes.
const openingFaces = [9, 5, 8, 3, 11, 4, 2, 6, 10, 1] as const;
const domesticDebuts = [0, 12, 14, 16, 18, 20, 22] as const;
const overseasDebuts = [7, 13, 15, 17, 19, 21, 23] as const;

// Distinct player IDs own these untouched plates. A GM can open panels in any
// order, move clubs, or replay an intake without drawing the same original twice.
function reserveIndex(id: string, cohort: CareerPortraits) {
  const opening = /^fa-([1-9]|10)$/.exec(id);
  if (cohort.firstSeason === 1 && opening) return openingFaces[Number(opening[1])-1];
  const intake = Math.max(2, cohort.firstSeason);
  const firstOverseas = 2026 + intake - 19;
  for (let season = 0; season < domesticDebuts.length; season++) {
    if (id === `intake-${intake + season}-1`) return domesticDebuts[season];
    if (id === `nabl-overseas-${firstOverseas + season}-0`) return overseasDebuts[season];
  }
  // A resumed career keeps its established free agents. Deal their unused
  // originals to incoming cohorts on the domestic and overseas routes instead.
  if (cohort.firstSeason > 1) {
    for (let i = 0; i < 5; i++) {
      if (id === `intake-${intake}-${i+2}`) return openingFaces[i];
      if (id === `nabl-overseas-${firstOverseas}-${i+1}`) return openingFaces[i+5];
    }
  }
  return undefined;
}

export function makeCareerAppearance(id: string, cohort: CareerPortraits): StudioAppearance {
  const reserve = reserveIndex(id, cohort);
  const namedFreeAgent = reserve !== undefined && id.startsWith('fa-');
  const key = (namedFreeAgent ? 'opening-free-agent' : cohort.seed) + ':' + id;
  const seed = seededDrawKey(key, 'studio-face-v1');
  const detailSeed = seededDrawKey(key, 'studio-anatomy-v1');
  const bank = cohort.faces === 3 ? { faces: 3 as const } : undefined;
  return reserve === undefined ? { version: 2, seed, detailSeed, ...bank }
    : { version: 2, seed, detailSeed, reserve, ...bank };
}

export function isStudioAppearance(a?: PlayerAppearance): a is StudioAppearance {
  return a?.version === 2 && [a.seed, a.detailSeed].every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff)
    && (a.reserve === undefined || (Number.isInteger(a.reserve) && a.reserve >= 0 && a.reserve < studioSize))
    && (a.faces === undefined || a.faces === 3);
}

export function studioRecipe(a: StudioAppearance) {
  const key = [a.seed, a.detailSeed].join('/');
  const draw = (label: string) => seededDrawKey(key, label);
  const variation = (label: string) => (draw(label) / 0xffffffff) * 2 - 1;
  const plate = a.reserve ?? (draw('head') % studioSize);
  // Donor 3 lives in the third-donor atlases, cast only for careers begun
  // after they shipped. Earlier identities keep the maths they were saved with.
  const donors = a.faces ?? 2;
  const eyes = draw('eye donor') % (donors + 1);
  // A generated face always includes a new photographic feature.
  const nose = eyes === 0 ? 1 + draw('nose donor') % donors : draw('nose donor') % (donors + 1);
  const mouth = draw('lower face donor') % (donors + 1);
  return { plate, eyes, nose, mouth, jaw: variation('jaw'), cheeks: variation('cheeks'), forehead: variation('forehead'),
    eyeSpacing: variation('eye spacing'), eyeHeight: variation('eye height'), noseWidth: variation('nose width'),
    noseLength: variation('nose length'), mouthWidth: variation('mouth width'), chin: variation('chin'),
    lipHeight: variation('lip height') };
}

export function studioPlatePath(index: number, compact: boolean, features: boolean | 3 = false) {
  const suffix = features === 3 ? '-features2' : features ? '-features' : '';
  const file = String(index + 1).padStart(2, '0') + suffix + '.webp';
  return `${import.meta.env.BASE_URL}art/portraits/reserve/${compact ? 'compact/' : ''}${file}`;
}
