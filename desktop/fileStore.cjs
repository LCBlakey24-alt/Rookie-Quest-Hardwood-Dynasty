'use strict';
// Durable save storage for the desktop build. Pure Node (no Electron) so the
// main test suite can exercise it. Layout under the app data folder:
//   Saves/careers/<id>.hdcareer   one named career (latest + previous checkpoint)
//   Saves/careers/selection.json  which career Continue opens
//   Saves/slots/<key>.hdsave      autosave slots and solo careers
//   settings.json                 display and presentation preferences
// Every write goes to a temporary file, is flushed to disk, then renamed over
// the original, so a crash or power cut leaves either the old or the new file.
// The replaced version is kept beside it as <file>.prev for manual recovery.

const fs = require('node:fs');
const path = require('node:path');

const SAVE_KEY_PREFIXES = ['hoop-dynasty-manager-save', 'hardwood-solo-v1:', 'hardwood-dynasty-v0_1'];
const CAREER_ID = /^[A-Za-z0-9-]{1,64}$/;

function isSaveKey(key) {
  return SAVE_KEY_PREFIXES.some(prefix => key.startsWith(prefix));
}

/** Reversible, lowercase-only file name so case-insensitive disks never merge two keys. */
function keyToFileName(key) {
  let name = '';
  for (const byte of Buffer.from(key, 'utf8')) {
    const char = String.fromCharCode(byte);
    name += /[a-z0-9._-]/.test(char) ? char : '~' + byte.toString(16).padStart(2, '0');
  }
  return name;
}

function fileNameToKey(name) {
  const bytes = [];
  for (let i = 0; i < name.length; i++) {
    if (name[i] === '~') {
      const hex = name.slice(i + 1, i + 3);
      if (!/^[0-9a-f]{2}$/.test(hex)) return null;
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else bytes.push(name.charCodeAt(i));
  }
  return Buffer.from(bytes).toString('utf8');
}

function failure(error) {
  const code = error && typeof error === 'object' ? error.code : undefined;
  if (code === 'ENOSPC' || code === 'EDQUOT') {
    return { ok: false, name: 'QuotaExceededError', code, message: 'The disk is full. Free some space, then save again.' };
  }
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS' || code === 'EBUSY') {
    return { ok: false, name: 'InvalidStateError', code, message: 'The save folder is read-only or in use by another program. Nothing was overwritten.' };
  }
  return { ok: false, name: 'InvalidStateError', code, message: error instanceof Error && error.message && !code
    ? error.message : 'The save could not be written. Nothing was overwritten.' };
}

function createFileStore(root, fsImpl = fs) {
  const savesDir = path.join(root, 'Saves');
  const slotsDir = path.join(savesDir, 'slots');
  const careersDir = path.join(savesDir, 'careers');
  const settingsFile = path.join(root, 'settings.json');
  const selectionFile = path.join(careersDir, 'selection.json');
  let settings = null;
  let tmpCount = 0;

  function ensureDirs() {
    for (const dir of [root, savesDir, slotsDir, careersDir]) fsImpl.mkdirSync(dir, { recursive: true });
  }

  function syncDirectory(dir) {
    // Persist the rename itself. Windows cannot open directories; NTFS journals renames.
    let fd;
    try { fd = fsImpl.openSync(dir, 'r'); fsImpl.fsyncSync(fd); } catch { /* Not supported here. */ }
    finally { if (fd !== undefined) try { fsImpl.closeSync(fd); } catch { /* Already closed. */ } }
  }

  function atomicWrite(file, text) {
    const tmp = `${file}.${process.pid}-${++tmpCount}.tmp`;
    try {
      const fd = fsImpl.openSync(tmp, 'w');
      try {
        fsImpl.writeFileSync(fd, text, 'utf8');
        fsImpl.fsyncSync(fd);
      } finally {
        fsImpl.closeSync(fd);
      }
      if (fsImpl.existsSync(file)) fsImpl.copyFileSync(file, file + '.prev');
      fsImpl.renameSync(tmp, file);
    } catch (error) {
      try { fsImpl.rmSync(tmp, { force: true }); } catch { /* Leave it for the next start-up sweep. */ }
      throw error;
    }
    syncDirectory(path.dirname(file));
  }

  /** Keep a removed file as <name>.deleted rather than destroying it. */
  function retire(file) {
    if (!fsImpl.existsSync(file)) return;
    fsImpl.renameSync(file, file + '.deleted');
    fsImpl.rmSync(file + '.prev', { force: true });
  }

  function sweepTemporaryFiles(dir) {
    for (const name of fsImpl.readdirSync(dir)) {
      if (name.endsWith('.tmp')) try { fsImpl.rmSync(path.join(dir, name), { force: true }); } catch { /* Try next start. */ }
    }
  }

  function readJson(file) {
    return JSON.parse(fsImpl.readFileSync(file, 'utf8'));
  }

  function loadSettings(problems) {
    if (settings) return settings;
    settings = {};
    if (!fsImpl.existsSync(settingsFile)) return settings;
    try {
      const parsed = readJson(settingsFile);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
      for (const [key, value] of Object.entries(parsed)) if (typeof value === 'string') settings[key] = value;
    } catch {
      // Keep the unreadable file for support, and fall back to the previous good copy.
      const kept = `${settingsFile}.unreadable-${Date.now()}`;
      try { fsImpl.renameSync(settingsFile, kept); } catch { /* Read-only folder. */ }
      problems.push({ file: settingsFile, message: 'Settings were unreadable and have been reset. The old file was kept.' });
      try {
        const previous = readJson(settingsFile + '.prev');
        for (const [key, value] of Object.entries(previous)) if (typeof value === 'string') settings[key] = value;
      } catch { /* No usable previous copy. */ }
    }
    return settings;
  }

  /** Read every stored value once at start-up. */
  function loadKeyValues() {
    const problems = [];
    ensureDirs();
    for (const dir of [root, slotsDir, careersDir]) sweepTemporaryFiles(dir);
    const entries = { ...loadSettings(problems) };
    for (const name of fsImpl.readdirSync(slotsDir)) {
      if (!name.endsWith('.hdsave')) continue;
      const key = fileNameToKey(name.slice(0, -'.hdsave'.length));
      if (key === null || !isSaveKey(key)) continue;
      try {
        entries[key] = fsImpl.readFileSync(path.join(slotsDir, name), 'utf8');
      } catch (error) {
        problems.push({ file: path.join(slotsDir, name), message: failure(error).message });
      }
    }
    return { entries, problems, savesDir };
  }

  function setValue(key, value) {
    try {
      ensureDirs();
      if (isSaveKey(key)) {
        atomicWrite(path.join(slotsDir, keyToFileName(key) + '.hdsave'), value);
      } else {
        const next = { ...loadSettings([]), [key]: value };
        atomicWrite(settingsFile, JSON.stringify(next, null, 2));
        settings = next;
      }
      return { ok: true };
    } catch (error) {
      return failure(error);
    }
  }

  function removeValue(key) {
    try {
      if (isSaveKey(key)) {
        retire(path.join(slotsDir, keyToFileName(key) + '.hdsave'));
      } else {
        const next = { ...loadSettings([]) };
        if (!(key in next)) return { ok: true };
        delete next[key];
        atomicWrite(settingsFile, JSON.stringify(next, null, 2));
        settings = next;
      }
      return { ok: true };
    } catch (error) {
      return failure(error);
    }
  }

  function careerFile(id) {
    if (typeof id !== 'string' || !CAREER_ID.test(id)) throw Object.assign(new Error('Unknown career.'), { code: 'EINVALIDID' });
    return path.join(careersDir, id + '.hdcareer');
  }

  function validRow(row) {
    return row && typeof row === 'object' && typeof row.id === 'string' && CAREER_ID.test(row.id)
      && typeof row.latest === 'string' && typeof row.name === 'string' && Number.isInteger(row.revision);
  }

  function card(row) {
    const { id, name, teamId, club, season, phase, savedAt, backupAt } = row;
    return { id, name, teamId, club, season, phase, savedAt, backupAt };
  }

  function guarded(work) {
    try {
      ensureDirs();
      return { ok: true, value: work() };
    } catch (error) {
      if (error && error.code === 'EINVALIDID') return { ok: false, name: 'NotFoundError', message: 'That career is not on this PC.' };
      if (error && error.code === 'EEXIST') return { ok: false, name: 'ConstraintError', message: 'A career with that id already exists.' };
      return failure(error);
    }
  }

  function previousRow(id) {
    const file = careerFile(id) + '.prev';
    if (!fsImpl.existsSync(file)) return null;
    let row;
    try { row = readJson(file); } catch (error) { if (error.code) throw error; }
    return validRow(row) && row.id === id ? row : null;
  }

  const careers = {
    previous(id) {
      return guarded(() => previousRow(id));
    },
    list() {
      return guarded(() => {
        const cards = [];
        const names = new Set(fsImpl.readdirSync(careersDir));
        for (const name of names) {
          const match = /^([a-zA-Z0-9-]{1,64})\.hdcareer(\.prev)?$/.exec(name);
          if (!match) continue;
          const id = match[1];
          const file = id + '.hdcareer';
          if (match[2] && (names.has(file) || names.has(file + '.deleted'))) continue;
          if (!match[2]) {
            try {
              const row = readJson(careerFile(id));
              if (validRow(row) && row.id === id) {
                cards.push(card(row));
                continue;
              }
            } catch { /* Continue looking for the last good copy. */ }
          }
          let prior;
          try { prior = previousRow(id); } catch { /* Show the damaged slot even without a readable copy. */ }
          cards.push(prior
            ? { ...card(prior), damaged: true, backupAt: prior.savedAt }
            : { id, name: file, damaged: true, savedAt: '', teamId: '', club: '', season: 0, phase: '' });
        }
        return cards.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)) || a.name.localeCompare(b.name));
      });
    },
    get(id) {
      return guarded(() => {
        const file = careerFile(id);
        if (!fsImpl.existsSync(file)) return null;
        let row = null;
        try { row = readJson(file); } catch (error) { if (error && error.code) throw error; }
        if (!validRow(row) || row.id !== id) throw new Error('That career file is damaged. Open Load Game to look for a previous copy.');
        return row;
      });
    },
    put(row) {
      return guarded(() => {
        if (!validRow(row)) throw new Error('Refused to write an incomplete career.');
        atomicWrite(careerFile(row.id), JSON.stringify(row));
      });
    },
    add(row) {
      return guarded(() => {
        if (!validRow(row)) throw new Error('Refused to write an incomplete career.');
        const file = careerFile(row.id);
        if (fsImpl.existsSync(file)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
        atomicWrite(file, JSON.stringify(row));
      });
    },
    remove(id) {
      return guarded(() => { retire(careerFile(id)); });
    },
    getCurrent() {
      return guarded(() => {
        if (!fsImpl.existsSync(selectionFile)) return null;
        try {
          const value = readJson(selectionFile).current;
          return typeof value === 'string' && CAREER_ID.test(value) ? value : null;
        } catch { return null; }
      });
    },
    setCurrent(id) {
      return guarded(() => {
        if (id !== null) careerFile(id);
        atomicWrite(selectionFile, JSON.stringify({ current: id }));
      });
    },
  };

  return { root, savesDir, loadKeyValues, setValue, removeValue, careers };
}

module.exports = { createFileStore, isSaveKey, keyToFileName, fileNameToKey, failure };
