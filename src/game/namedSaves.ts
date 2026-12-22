import { decodeLocalSeasonSave, encodeLocalSeasonSave, type LocalSeasonSave } from './localSave';
import { packBrowserSave } from './savePacking';
import { desktopBridge, desktopCareerCall } from './gameStorage';

const DATABASE = 'hardwood-dynasty-careers';
const STORE = 'careers';
const PREFERENCE = 'selection';

export type CareerCard = {
  id: string;
  name: string;
  teamId: string;
  club: string;
  season: number;
  phase: string;
  savedAt: string;
  backupAt?: string;
  damaged?: true;
};
type CareerRow = CareerCard & { latest: string; backup?: string; revision: number };
export type CareerSelection = { id: string; revision: number };
type LoadedCareer = { card: CareerCard; selection: CareerSelection; save: LocalSeasonSave };

// Desktop builds keep each named career as a file (see desktop/fileStore.cjs).
// The game runs as a single instance there, so a read-then-write needs no lock.
const desktopCareers = () => desktopBridge()?.careers;
const MISSING_ON_PC = 'That career is no longer on this PC.';

export function careerName(value: string, fallback: string) {
  return (value.trim() || fallback.trim() || 'GM Career').slice(0, 60);
}

function cardFrom(row: CareerRow): CareerCard {
  const { id, name, teamId, club, season, phase, savedAt, backupAt } = row;
  return { id, name, teamId, club, season, phase, savedAt, backupAt };
}

function summary(save: LocalSeasonSave) {
  return { teamId: save.selectedTeamId, club: save.selectedTeamState?.name ?? save.selectedTeamId,
    season: save.currentSeason, phase: save.pendingMatch ? 'Paused match' : save.careerPhase, savedAt: save.savedAt };
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore(STORE, { keyPath: 'id' });
      open.result.createObjectStore(PREFERENCE);
    };
    open.onerror = () => reject(open.error);
    let blocked = false;
    open.onblocked = () => {
      blocked = true;
      reject(new Error('Close other open game tabs to access named saves.'));
    };
    open.onsuccess = () => {
      if (blocked) open.result.close();
      else resolve(open.result);
    };
  });
}

async function transaction<T>(mode: IDBTransactionMode, work: (slots: IDBObjectStore, state: IDBObjectStore) => Promise<T>) {
  const db = await database();
  try {
    const tx = db.transaction([STORE, PREFERENCE], mode);
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Career storage write did not complete.'));
    });
    const result = Promise.resolve().then(() => work(tx.objectStore(STORE), tx.objectStore(PREFERENCE)));
    result.catch(() => { try { tx.abort(); } catch { /* Transaction already finished. */ } });
    const [value] = await Promise.all([result, committed]);
    return value;
  } finally {
    db.close();
  }
}

export async function listNamedCareers(): Promise<CareerCard[]> {
  const desk = desktopCareers();
  if (desk) return desktopCareerCall(desk.list());
  return transaction('readonly', async (slots) => {
    const cards: CareerCard[] = [];
    // Iterate rows so the menu does not hold every season's game logs in memory.
    const cursor = slots.openCursor();
    await new Promise<void>((resolve, reject) => {
      cursor.onerror = () => reject(cursor.error);
      cursor.onsuccess = () => {
        const item = cursor.result;
        if (!item) { resolve(); return; }
        cards.push(cardFrom(item.value as CareerRow));
        item.continue();
      };
    });
    return cards.sort((a, b) => b.savedAt.localeCompare(a.savedAt) || a.name.localeCompare(b.name));
  });
}

export async function readSelectedCareer(): Promise<LoadedCareer | null> {
  const desk = desktopCareers();
  if (desk) {
    const id = await desktopCareerCall(desk.getCurrent());
    const row = id ? await desktopCareerCall(desk.get(id)) : null;
    return row ? loadRow(row) : null;
  }
  return transaction('readonly', async (slots, state) => {
    const id: string | undefined = await request(state.get('current'));
    if (!id) return null;
    const row: CareerRow | undefined = await request(slots.get(id));
    if (!row) return null;
    return loadRow(row);
  });
}

function loadRow(row: CareerRow): LoadedCareer {
  const save = decodeLocalSeasonSave(row.latest);
  if (!save) throw new Error('The last named career could not be read. Open Load Game to try its previous checkpoint.');
  return { selection: { id: row.id, revision: row.revision }, card: cardFrom(row), save };
}

export async function readNamedCareer(id: string) {
  const desk = desktopCareers();
  if (desk) {
    const row = await desktopCareerCall(desk.get(id));
    if (!row) throw new Error(MISSING_ON_PC);
    return loadRow(row);
  }
  return transaction('readonly', async (slots) => {
    const row: CareerRow | undefined = await request(slots.get(id));
    if (!row) throw new Error('That career is no longer on this browser.');
    return loadRow(row);
  });
}

export async function openNamedCareer(id: string, valid: (save: LocalSeasonSave) => boolean) {
  const desk = desktopCareers();
  if (desk) {
    const row = await desktopCareerCall(desk.get(id));
    if (!row) throw new Error(MISSING_ON_PC);
    const loaded = loadRow(row);
    if (!valid(loaded.save)) throw new Error('This career uses an unknown club slot.');
    await desktopCareerCall(desk.setCurrent(id));
    return loaded;
  }
  return transaction('readwrite', async (slots, state) => {
    const row: CareerRow | undefined = await request(slots.get(id));
    if (!row) throw new Error('That career is no longer on this browser.');
    const loaded = loadRow(row);
    if (!valid(loaded.save)) throw new Error('This career uses an unknown club slot.');
    await request(state.put(id, 'current'));
    return loaded;
  });
}

export async function useLegacyCareer() {
  const desk = desktopCareers();
  if (desk) { await desktopCareerCall(desk.setCurrent(null)); return; }
  await transaction('readwrite', async (_, state) => { await request(state.delete('current')); });
}

export async function addNamedCareer(save: LocalSeasonSave, name: string) {
  const id = crypto.randomUUID();
  const row: CareerRow = { id, revision: 1, name: careerName(name, summary(save).club), ...summary(save),
    latest: packBrowserSave(encodeLocalSeasonSave(save)) };
  const desk = desktopCareers();
  if (desk) {
    await desktopCareerCall(desk.add(row));
    await desktopCareerCall(desk.setCurrent(id));
    return { card: cardFrom(row), selection: { id, revision: 1 } };
  }
  return transaction('readwrite', async (slots, state) => {
    await request(slots.add(row));
    await request(state.put(id, 'current'));
    return { card: cardFrom(row), selection: { id, revision: 1 } };
  });
}

export async function checkpointCareer(selection: CareerSelection, save: LocalSeasonSave, encoded: string) {
  const packed = packBrowserSave(encoded);
  const advance = (row: CareerRow): CareerRow => {
    // Keep the last readable checkpoint as the previous copy.
    const previous = decodeLocalSeasonSave(row.latest);
    return {
      ...row, ...summary(save), latest: packed, revision: row.revision + 1,
      backup: previous ? row.latest : row.backup, backupAt: previous ? previous.savedAt : row.backupAt,
    };
  };
  const desk = desktopCareers();
  if (desk) {
    const row = await desktopCareerCall(desk.get(selection.id));
    if (!row || row.revision !== selection.revision) {
      throw new Error('This career changed outside this session. Export this session before reopening it.');
    }
    if (row.latest === packed) return selection;
    const next = advance(row);
    await desktopCareerCall(desk.put(next));
    return { id: next.id, revision: next.revision };
  }
  return transaction('readwrite', async (slots) => {
    const row: CareerRow | undefined = await request(slots.get(selection.id));
    if (!row || row.revision !== selection.revision) {
      throw new Error('This career changed in another tab. Export this session before reloading.');
    }
    if (row.latest === packed) return selection;
    const next = advance(row);
    await request(slots.put(next));
    return { id: next.id, revision: next.revision };
  });
}

export async function readNamedBackup(id: string, damaged = false) {
  const desk = desktopCareers();
  if (desk) {
    const row = await desktopCareerCall(damaged ? desk.previous(id) : desk.get(id));
    if (row && row.id === id) {
      const save = (damaged && decodeLocalSeasonSave(row.latest))
        || (row.backup && decodeLocalSeasonSave(row.backup));
      if (save) return { name: row.name, save };
    }
    throw new Error('No readable previous checkpoint for that career. The original files are unchanged.');
  }
  return transaction('readonly', async (slots) => {
    const row: CareerRow | undefined = await request(slots.get(id));
    const save = row?.backup && decodeLocalSeasonSave(row.backup);
    if (!row || !save) throw new Error('No readable previous checkpoint for that career.');
    return { name: row.name, save };
  });
}

export async function renameNamedCareer(id: string, name: string) {
  const desk = desktopCareers();
  if (desk) {
    const row = await desktopCareerCall(desk.get(id));
    if (!row) throw new Error(MISSING_ON_PC);
    await desktopCareerCall(desk.put({ ...row, name: careerName(name, row.name) }));
    return;
  }
  await transaction('readwrite', async (slots) => {
    const row: CareerRow | undefined = await request(slots.get(id));
    if (!row) throw new Error('That career is no longer on this browser.');
    await request(slots.put({ ...row, name: careerName(name, row.name) }));
  });
}

export async function deleteNamedCareer(id: string) {
  const desk = desktopCareers();
  if (desk) {
    if (await desktopCareerCall(desk.getCurrent()) === id) throw new Error('Open another career before deleting this one.');
    await desktopCareerCall(desk.remove(id));
    return;
  }
  await transaction('readwrite', async (slots, state) => {
    if (await request(state.get('current')) === id) throw new Error('Open another career before deleting this one.');
    await request(slots.delete(id));
  });
}

export function namedSaveError(error: unknown) {
  return error instanceof DOMException
    ? error.name === 'QuotaExceededError' ? 'Browser storage is full.' : 'Named career storage is unavailable.'
    : error instanceof Error ? error.message : 'Named career storage is unavailable.';
}
