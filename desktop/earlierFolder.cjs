'use strict';
// The program was called Hardwood Dynasty until December 2026, and Electron names the data folder after the program.
// The first start under the new name copies the earlier folder's careers and settings across. The earlier folder is
// only ever read, so nothing can be lost here: if the copy fails, the game simply keeps using the earlier folder and
// tries again next time. Pure Node (no Electron) so the main test suite can exercise it.

const fs = require('node:fs');
const path = require('node:path');

const EARLIER_NAMES = ['Hardwood Dynasty'];
const SETTINGS = ['settings.json', 'settings.json.prev', 'window.json'];

function sizes(fsImpl, dir, prefix = '') {
  return fsImpl.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = path.join(prefix, entry.name), full = path.join(dir, entry.name);
    return entry.isDirectory() ? sizes(fsImpl, full, name) : [`${name}:${fsImpl.statSync(full).size}`];
  }).sort();
}

/** Returns the folder to use, and says where careers were copied from or what went wrong. */
function adoptEarlierFolder(root, fsImpl = fs) {
  const saves = path.join(root, 'Saves');
  if (fsImpl.existsSync(saves)) return { root };
  const earlier = EARLIER_NAMES.map(name => path.join(path.dirname(root), name))
    .find(folder => folder !== root && fsImpl.existsSync(path.join(folder, 'Saves')));
  if (!earlier) return { root };
  // Copied under another name and renamed last, so a start that is cut short is not mistaken for a finished one.
  const incoming = path.join(root, 'Saves.incoming');
  try {
    fsImpl.mkdirSync(root, { recursive: true });
    fsImpl.rmSync(incoming, { recursive: true, force: true });
    fsImpl.cpSync(path.join(earlier, 'Saves'), incoming, { recursive: true, preserveTimestamps: true });
    if (sizes(fsImpl, incoming).join('\n') !== sizes(fsImpl, path.join(earlier, 'Saves')).join('\n')) throw new Error('The copy did not match the original.');
    for (const name of SETTINGS) {
      if (fsImpl.existsSync(path.join(earlier, name)) && !fsImpl.existsSync(path.join(root, name))) fsImpl.copyFileSync(path.join(earlier, name), path.join(root, name));
    }
    fsImpl.renameSync(incoming, saves);
    return { root, from: earlier };
  } catch (error) {
    try { fsImpl.rmSync(incoming, { recursive: true, force: true }); } catch { /* Cleared at the next start. */ }
    return { root: earlier, problem: `Careers could not be copied from ${earlier} to ${root}, so the game is still using the first folder. ${error instanceof Error ? error.message : error}` };
  }
}

module.exports = { adoptEarlierFolder, EARLIER_NAMES };
