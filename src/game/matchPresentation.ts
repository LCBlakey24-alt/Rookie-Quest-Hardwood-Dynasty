import { allStockClubs } from '../data/competitions';
import type { Player, Team } from '../types/basketball';
import { fittedWith, type Fittings } from './arenaFittings';
import type { Arena } from './arenaOperations';
import { captureCameras, type CameraCapture } from './broadcastEquipment';
import { isStudioAppearance } from './careerPortraits';
import { normalizeClubKit, type ClubKit, type KitSide } from './clubVisuals';
import { portraitAge } from './portraitAge';
import type { KitPair } from './fixtureUniforms';
import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';

// The team IDs and sides are already part of each result. Store only custom
// clothing alongside them. No roster, photo URLs or image data in the receipt.
type Shirt = Pick<Team, 'primaryColor' | 'secondaryColor' | 'tertiaryColor'> & { kit: ClubKit };
export type MatchPresentation = {
  version: 1;
  grade?: number;
  /** What the hall was fitted with. Older records do not have it. */
  fittings?: Partial<Fittings>;
  cameraCapture?: CameraCapture;
  home?: Shirt;
  away?: Shirt;
};

function customShirt(team: Team, side: KitSide): Shirt | undefined {
  if (!team.kit && !team.brand) return undefined;
  const { primaryColor, secondaryColor, tertiaryColor } = team;
  const kit = normalizeClubKit(team.kit, team.id, primaryColor);
  delete kit.squadNumbers;
  kit.strips = { [side]: kit.strips?.[side] };
  return { primaryColor, secondaryColor, tertiaryColor, kit };
}

export function matchPresentation(home: Team, away: Team, kits: KitPair, grade?: number, levels?: Arena['levels'], filled?: number): MatchPresentation {
  return { version: 1, grade, cameraCapture: captureCameras(grade,levels?.cameras), ...(levels && { fittings: fittedWith(levels, filled) }), home: customShirt(home, kits.home), away: customShirt(away, kits.away) };
}

export function reportClub(team: Team, appearance: MatchPresentation | undefined, position: keyof KitPair): Team {
  if (appearance?.version !== 1) return team;
  const shirt = appearance[position];
  if (!shirt) return team.kit ? { ...team, kit: undefined } : team;
  if (typeof shirt.primaryColor !== 'string' || typeof shirt.secondaryColor !== 'string' || !shirt.kit) return team;
  return {
    ...team, primaryColor: shirt.primaryColor, secondaryColor: shirt.secondaryColor,
    tertiaryColor: shirt.tertiaryColor, kit: normalizeClubKit(shirt.kit, team.id, shirt.primaryColor),
  };
}

// Keep only the public face recipe. Imported saves can contain extra fields
// that should never be copied into every subsequent match or archived film.
function faceRecipe(face: Player['appearance']): Player['appearance'] {
  if (face?.version === 1 && Number.isInteger(face.seed) && face.seed >= 0 && face.seed <= 0xffffffff)
    return { version: 1, seed: face.seed };
  if (isStudioAppearance(face)) {
    const { version, seed, detailSeed, reserve, bank, faces } = face;
    return { version, seed, detailSeed, reserve, bank, faces };
  }
}

// Enrich only the two final box scores. Period splits, leaderboards and the
// hundreds of automated rival fixtures need no extra copy of these details.
export function withMatchPortraits(game: SimulatedGameResult, home: Team, away: Team) {
  function capture(rows: PlayerBoxScore[] | undefined, team: Team) {
    return rows?.map(row => {
      const player = team.roster.find(p => p.id === row.playerId && p.name === row.playerName);
      if (!player || row.teamId !== team.id) return row;
      const appearance = faceRecipe(player.appearance);
      return { ...row, position: player.position, age: portraitAge(player.age), ...(appearance && { appearance }) };
    });
  }
  return { ...game, homeBoxScore: capture(game.homeBoxScore, home), awayBoxScore: capture(game.awayBoxScore, away) };
}

type MatchPlayer = Pick<Player, 'id' | 'name' | 'position' | 'appearance'> & Partial<Pick<Player, 'age'>>;
let openingPlayers: Map<string, Player> | undefined;

export function reportPlayer(team: Team, row: PlayerBoxScore): MatchPlayer | undefined {
  if (team.id !== row.teamId) return;
  const { playerId: id, playerName: name, position } = row;
  if (position && ['PG', 'SG', 'SF', 'PF', 'C'].includes(position)) {
    const appearance = faceRecipe(row.appearance);
    // Stock faces are selected by permanent ID when a player has no recipe.
    if (row.appearance === undefined || appearance) return { id, name, position, appearance, age: portraitAge(row.age) };
  }
  // Legacy reports lack a snapshot. A transferred starter can still be
  // identified from the opening squads. Never invent a departed recruit.
  const current = team.roster.find(p => p.id === id && p.name === name);
  if (current) return { id, name, position: current.position, appearance: current.appearance };
  openingPlayers ??= new Map(allStockClubs.flatMap(club => club.roster.map(player => [player.id, player] as const)));
  const original = openingPlayers.get(id);
  if (original?.name === name) return { id, name, position: original.position, appearance: original.appearance };
}
