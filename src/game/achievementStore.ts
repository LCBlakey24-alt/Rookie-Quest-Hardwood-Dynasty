import { achievements, type AchievementId } from './achievements';
import { isDemo } from './edition';
import { desktopBridge, gameStorage } from './gameStorage';

// Achievements belong to the player, not to one career: they are kept beside the display settings, outlast deleted
// careers, and are only ever added to. Each is recorded once, with the moment it was first earned.
const storeKey = 'hardwood-achievements-v1';
const setAside = storeKey + '-unreadable';
export type Achievement = typeof achievements[number];
export type EarnedAchievements = Readonly<Record<string, string>>;

let session: EarnedAchievements = {};
let loaded = false;
const listeners = new Set<(fresh: Achievement[]) => void>();

function stored(): EarnedAchievements {
  let raw: string | null = null;
  try {
    raw = gameStorage().getItem(storeKey);
    if (raw === null) return {};
    const earned = JSON.parse(raw).earned;
    if (!earned || typeof earned !== 'object' || Array.isArray(earned)) throw new Error('unreadable');
    // Unknown ids are kept: they may come from a newer version of the game.
    return Object.fromEntries(Object.entries(earned).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  } catch {
    // Keep a damaged list to one side instead of writing over it. What careers can still show is earned again.
    if (raw !== null) try { gameStorage().setItem(setAside, raw); } catch { /* Nothing more can be done. */ }
    return {};
  }
}

export function earnedAchievements(): EarnedAchievements {
  if (!loaded) { session = stored(); loaded = true; }
  return session;
}

/** Records any of these that are new and tells the listeners once. Returns the new ones. */
export function awardAchievements(ids: readonly AchievementId[], now = new Date()): Achievement[] {
  const fresh = record(ids, now);
  if (fresh.length) {
    for (const listener of listeners) listener(fresh);
    void matchSteamAchievements();
  }
  return fresh;
}

/** On Steam, unlocks what was earned here and quietly brings in what the player earned on another computer. */
export async function matchSteamAchievements() {
  // The demo is a separate Steam app with no achievements. What is earned in it stays on file, and the full game unlocks it at its first start.
  if (isDemo) return;
  const held = await desktopBridge()?.achievements?.sync(achievements.map(({ id }) => id), achievements.filter(({ id }) => earnedAchievements()[id]).map(({ id }) => id))
    .catch(() => null);
  if (held?.length) record(achievements.filter(({ id }) => held.includes(id)).map(({ id }) => id), new Date());
}

function record(ids: readonly AchievementId[], now: Date): Achievement[] {
  const known = earnedAchievements();
  if (ids.every(id => known[id])) return [];
  // Another window may have earned some since this one looked.
  const before = { ...stored(), ...known };
  const fresh = achievements.filter(({ id }) => ids.includes(id) && !before[id]);
  session = { ...before, ...Object.fromEntries(fresh.map(({ id }) => [id, now.toISOString()])) };
  // If storage is full the session still remembers, and the career earns it again next time.
  try { gameStorage().setItem(storeKey, JSON.stringify({ version: 1, earned: session })); } catch { /* As above. */ }
  return fresh;
}

export function onAchievement(listener: (fresh: Achievement[]) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
