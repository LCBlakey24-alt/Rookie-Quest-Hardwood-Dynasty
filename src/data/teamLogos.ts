export type TeamLogoEntry = {
  teamId: string;
  fileName: string;
  path: string;
};

// Stock clubs all have an original vector crest; uploaded club images still take priority.
const stockCrestIds = [
  'birmingham-blaze',
  'brighton-waves',
  'bristol-breakers',
  'cardiff-dragons',
  'glasgow-giants',
  'leeds-lightning',
  'leicester-foxes',
  'london-lionsgate',
  'manchester-titans',
  'newcastle-knights',
  'nottingham-outlaws',
  'sheffield-steel',
] as const;

export const teamLogoEntries: TeamLogoEntry[] = stockCrestIds.map((teamId) => ({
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
