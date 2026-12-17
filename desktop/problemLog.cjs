'use strict';
// A plain-text log of things that went wrong, kept beside the saves so a player
// can send it with a bug report. Nothing here is uploaded anywhere.

const fs = require('node:fs');
const path = require('node:path');

const MAX_ENTRY = 20000;
const MAX_FILE = 512 * 1024;

function createProblemLog(root, { fsImpl = fs, now = () => new Date(), details = {} } = {}) {
  const dir = path.join(root, 'Logs');
  const file = path.join(dir, 'problems.log');
  const older = path.join(dir, 'problems.old.log');

  function record(kind, text) {
    try {
      // Keep it readable in Notepad: no control characters except new lines and tabs.
      const clean = String(text ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, MAX_ENTRY).trimEnd();
      const header = [`==== ${now().toISOString()} | ${String(kind).replace(/[^\w -]/g, '').slice(0, 40) || 'problem'}`,
        ...Object.entries(details).map(([name, value]) => `${name}: ${value}`)];
      fsImpl.mkdirSync(dir, { recursive: true });
      let size = 0;
      try { size = fsImpl.statSync(file).size; } catch { /* First entry. */ }
      // One older file is kept, so the log never grows past about twice MAX_FILE.
      if (size > MAX_FILE) fsImpl.renameSync(file, older);
      fsImpl.appendFileSync(file, [...header, clean, '', ''].join('\n'));
      return { ok: true, file };
    } catch (error) {
      return { ok: false, file, message: 'The problem report could not be saved to this PC.', code: error && error.code };
    }
  }

  return { dir, file, record };
}

module.exports = { createProblemLog, MAX_ENTRY, MAX_FILE };
