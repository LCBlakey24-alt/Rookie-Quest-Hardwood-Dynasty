'use strict';
// The one place that talks to Steam. Everything here is optional: without an App ID in steam.json, without the
// steamworks.js library, or without Steam running, the game plays exactly the same and nothing is reported as broken.
// Pure Node (no Electron) so the main test suite can exercise it.

const ACHIEVEMENT = /^[A-Z][A-Z0-9_]{1,63}$/;

function connectSteam({ appId, load = () => require('steamworks.js'), env = process.env, platform = process.platform }) {
  // Steam sets these for a game it starts. Started any other way, a missing Steam is normal and not worth a note.
  const launched = Boolean(env.SteamClientLaunch || env.SteamAppId || env.SteamGameId);
  const off = problem => ({ connected: false, problem: launched ? problem : undefined, sync: () => null, openStore: () => false });
  if (!Number.isSafeInteger(appId) || appId <= 0) return off();
  let client;
  try {
    const library = load();
    client = library.init(appId);
    // The overlay draws into the game's own frames on Windows. Steam Deck draws its overlay over the game by itself.
    if (launched && platform === 'win32') library.electronEnableSteamOverlay();
  } catch (error) {
    if (!client) return off(`Steam is not available, so achievements stay on this device. ${error instanceof Error ? error.message : error}`);
  }
  return {
    connected: true,
    /** Unlocks everything earned here and returns what this Steam account has. Null when Steam cannot say. */
    sync(all, earned) {
      if (![all, earned].every(ids => Array.isArray(ids) && ids.every(id => typeof id === 'string' && ACHIEVEMENT.test(id)))) return null;
      try {
        for (const id of earned) if (!client.achievement.isActivated(id)) client.achievement.activate(id);
        return all.filter(id => client.achievement.isActivated(id));
      } catch { return null; }
    },
    /** Opens a game's store page in the overlay. False when there is no overlay to show it, so the browser can. */
    openStore(id) {
      if (!launched || !Number.isSafeInteger(id) || id <= 0) return false;
      try { client.overlay.activateToStore(id, 0); return true; } catch { return false; }
    },
  };
}

/** The Steam app a build belongs to. A demo has an App ID of its own and shares nothing with the full game but its saves. */
function steamApp(config, edition) {
  return (edition === 'demo' ? config.demo?.appId : config.appId) ?? 0;
}

module.exports = { connectSteam, steamApp };
