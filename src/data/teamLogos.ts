export type TeamLogoEntry = {
  teamId: string;
  fileName: string;
  path: string;
};

// Stock clubs all have an original vector crest; uploaded club images still take priority.
// Small badges keep the distinctive motif and drop the rim, fine shading and lettering.
// Each path also works as a single ink stamp. Interior details use negative space.
const stockMarks: Record<string, { colour: string; path: string }> = {
  'birmingham-blaze': { colour: '#ff7764', path: 'M12 2c1 4 7 6 8 11 1 5-3 9-8 9S3 19 4 14c0-2 2-5 4-7 0 3 1 4 2 4 2-2 2-5 2-9Zm0 11a3.5 3.5 0 1 0 .01 0Z' },
  'brighton-waves': { colour: '#60e3cf', path: 'M9 6a4 4 0 1 1 8 0 4 4 0 0 1-8 0ZM2 15c4-6 8-7 12-4 3 2 5 2 8-1l-1 5c-3 3-6 3-10 1-3-2-5-1-9 2Zm1 5c3-3 6-3 9-1 3 1 6 1 9-1-1 4-5 5-9 4-4-2-5-2-9-2Z' },
  'bristol-breakers': { colour: '#ff8e3c', path: 'M3 6h2l1-4 2-.5v2c3 2 5 2 8 0v-2l2 .5 1 4h2v2H3Zm5 0h8v-1c-3 1-5 1-8 0ZM1 19C5 14 6 8 13 8c4 0 7 2 7 6-3-2-6-3-8 0-2 4 4 6 11 0-1 6-5 9-11 8-4-1-6-4-11-3Z' },
  'cardiff-dragons': { colour: '#ff787b', path: 'm3 5 5 2 4-4 7-1-1 4 4 4-3 4-5-1-3 3 1 6-6-2-3-5 1-4-2-2 3-1Zm10 3 1 2 3-2Z' },
  'glasgow-giants': { colour: '#64d388', path: 'm3 4 4 3h10l4-3 1 7-3 4-1 4-6 3-6-3-1-4-3-4Zm2 7 2 3 4-1-1-1Zm14 0-5 1-1 1 4 1Zm-10 5 1 2h4l1-2Z' },
  'leeds-lightning': { colour: '#63d8ff', path: 'M16 1 3 14l7-1-3 10L22 8l-9 1Z' },
  'leicester-foxes': { colour: '#ffa847', path: 'm2 3 7 4h6l7-4-2 11-3 5-5 4-5-4-3-5Zm3 8 2 4 4 2-2-4Zm14 0-4 2-2 4 4-2Zm-9 7 2 2 2-2Z' },
  'london-lionsgate': { colour: '#f0bd50', path: 'm3 8 4-3 1-3 4 2 4-2 1 3 4 3-1 5 1 4-5 3-4 3-4-3-5-3 1-4Zm3 1 1 2 4 1-1-2Zm12 0-4 1-1 2 4-1Zm-9 5 1 4h4l1-4-3-1Z' },
  'manchester-titans': { colour: '#79adf9', path: 'm12 2 8 4 2 6-4 7-6 3-6-3-4-7 2-6Zm-8 9 2 4h3l2-3Zm16 0-7 1 2 3h3ZM11 5v5h2V5l-1-1Z' },
  'newcastle-knights': { colour: '#a9c3ff', path: 'm4 8 3-4 7-2 6 4 2 6-4 3-2 5-5 3-7-5-1-5Zm1 2 1 3 9 1 4-3-7 1Zm2 5v3l2 1v-4Zm4 1v4l2-1v-3Z' },
  'nottingham-outlaws': { colour: '#63c987', path: 'm12 2 9 8 1 6-5 4-5 3-5-3-5-4 1-6Zm-8 9 1 3 4 1 2-3Zm16 0-7 1 2 3 4-1Zm-12 7 4 3 4-3-4-2Z' },
  'sheffield-steel': { colour: '#c5d1e0', path: 'm12 2 10 8-10 8L2 10Zm0 4-5 4 5 4 5-4ZM2 15l10 7 10-7-2-2-8 6-8-6Z' },
};

export function getStockMark(teamId?: string) {
  return teamId && Object.hasOwn(stockMarks, teamId) ? stockMarks[teamId] : undefined;
}

export const teamLogoEntries: TeamLogoEntry[] = Object.keys(stockMarks).map((teamId) => ({
  teamId,
  fileName: `${teamId}.svg`,
  path: `${import.meta.env.BASE_URL}team-crests/${teamId}.svg`,
}));

export const teamLogos = Object.fromEntries(
  teamLogoEntries.map((entry) => [entry.teamId, entry.path]),
) as Record<string, string>;

export function getTeamLogoPath(teamId: string) {
  return teamLogos[teamId] ?? null;
}
