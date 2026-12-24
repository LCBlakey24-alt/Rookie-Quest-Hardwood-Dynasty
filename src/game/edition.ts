// Which edition this build is. Set once when the game is built (`vite build --mode demo`), never at run time,
// so a demo cannot be unlocked by a setting and the full game carries none of the demo's limits.
declare const __HARDWOOD_EDITION__: string | undefined;
export const isDemo = typeof __HARDWOOD_EDITION__ !== 'undefined' && __HARDWOOD_EDITION__ === 'demo';

/** Games the managed club plays before the demo ends: long enough for a table to take shape and a board verdict. */
export const demoGames = 8;

type Game = { homeTeamId: string; awayTeamId: string };
const plays = (clubId: string) => (game: Game) => game.homeTeamId === clubId || game.awayTeamId === clubId;

export type DemoProgress = { played: number; left: number; over: boolean };

/** How far a career is through the demo. A later season is always past the end, so a career brought back from the full game stays safe. */
export function demoProgress(season: number, clubId: string, results: readonly Game[]): DemoProgress {
  const played = results.filter(plays(clubId)).length;
  const left = season > 1 ? 0 : Math.max(0, demoGames - played);
  return { played, left, over: left === 0 };
}

/** The part of a batch the demo may play: everything up to and including the club's last demo game. */
export function demoBatch<T extends Game>(fixtures: readonly T[], clubId: string, left: number): T[] {
  if (left <= 0) return [];
  let seen = 0;
  const end = fixtures.findIndex(game => plays(clubId)(game) && ++seen === left);
  return end < 0 ? [...fixtures] : fixtures.slice(0, end + 1);
}

declare const __HARDWOOD_STEAM_APP__: number | undefined;
const steamApp = typeof __HARDWOOD_STEAM_APP__ === 'undefined' ? 0 : __HARDWOOD_STEAM_APP__;

/** The full game's store page, or null until Steamworks has given the game its App ID. */
export const storePage = Number.isSafeInteger(steamApp) && steamApp > 0 ? `https://store.steampowered.com/app/${steamApp}/` : null;
