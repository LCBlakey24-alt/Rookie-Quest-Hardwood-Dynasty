// One storage seam for saves and preferences. The browser build uses
// localStorage; the desktop build (Steam) writes real files through the
// preload bridge, so careers survive closing the game, browser data clean-ups
// and offline play. Reads stay synchronous so existing save order holds.

type BridgeResult = { ok: true } | { ok: false; name: string; message: string };
type CareerResult<T> = { ok: true; value: T } | { ok: false; name: string; message: string };

export type DesktopCareerRow = {
  id: string; name: string; teamId: string; club: string; season: number; phase: string; savedAt: string;
  backupAt?: string; latest: string; backup?: string; revision: number;
};
export type DesktopCareerCard = Omit<DesktopCareerRow, 'latest' | 'backup' | 'revision'> & { damaged?: true };

/** Interface scale of the desktop window. `applied` can be lower than a chosen `setting` in a small window. */
export type InterfaceScale = { setting: 'auto' | number; applied: number; max: number; choices: number[] };

export type DesktopBridge = {
  version: number;
  info(): { version: string; platform: string; savesPath: string; packaged: boolean; bigScreen?: boolean };
  storage: {
    snapshot(): { entries: Record<string, string>; problems: { file: string; message: string }[] };
    set(key: string, value: string): BridgeResult;
    remove(key: string): BridgeResult;
  };
  careers: {
    list(): Promise<CareerResult<DesktopCareerCard[]>>;
    previous(id: string): Promise<CareerResult<DesktopCareerRow | null>>;
    get(id: string): Promise<CareerResult<DesktopCareerRow | null>>;
    put(row: DesktopCareerRow): Promise<CareerResult<void>>;
    add(row: DesktopCareerRow): Promise<CareerResult<void>>;
    remove(id: string): Promise<CareerResult<void>>;
    getCurrent(): Promise<CareerResult<string | null>>;
    setCurrent(id: string | null): Promise<CareerResult<void>>;
  };
  display: {
    isFullscreen(): Promise<boolean>;
    setFullscreen(fullscreen: boolean): Promise<boolean>;
    onChange(listener: (fullscreen: boolean) => void): () => void;
    scale?(): Promise<InterfaceScale | null>;
    setScale?(setting: 'auto' | number): Promise<InterfaceScale | null>;
    onScale?(listener: (state: InterfaceScale) => void): () => void;
  };
  /** Unlocks what was earned here on Steam and returns everything the account has, or null without Steam. */
  achievements?: { sync(all: string[], earned: string[]): Promise<string[] | null> };
  openSavesFolder(): Promise<string>;
  /** The full game's Steam page, for the demo. In the Steam overlay when Steam started the demo, otherwise in the browser. */
  openStorePage?(): Promise<boolean>;
  /** Appends to Logs/problems.log beside the saves. Missing in shells older than the log. */
  reportProblem?(kind: string, text: string): Promise<{ ok: boolean; file?: string; message?: string }>;
  quit(): void;
};

export type GameStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
};

declare global {
  interface Window { hardwoodDesktop?: DesktopBridge }
}

export function desktopBridge(): DesktopBridge | undefined {
  const bridge = typeof window === 'undefined' ? undefined : window.hardwoodDesktop;
  return bridge && bridge.version >= 1 ? bridge : undefined;
}

export function isDesktopBuild() {
  return Boolean(desktopBridge());
}

let desktopStore: GameStorage | null = null;
let desktopProblems: string[] = [];

/** Start-up problems (for example an unreadable settings file) to show once. */
export function desktopStorageProblems() {
  return desktopProblems;
}

function storageError(result: { name: string; message: string }) {
  return new DOMException(result.message, result.name);
}

export function createDesktopStorage(bridge: DesktopBridge): GameStorage {
  const snapshot = bridge.storage.snapshot();
  desktopProblems = snapshot.problems.map(problem => problem.message);
  const values = new Map(Object.entries(snapshot.entries));
  return {
    getItem: key => values.get(key) ?? null,
    setItem(key, raw) {
      const value = String(raw);
      if (values.get(key) === value) return;
      const result = bridge.storage.set(key, value);
      // Only remember what is actually on disk.
      if (!result.ok) throw storageError(result);
      values.set(key, value);
    },
    removeItem(key) {
      if (!values.has(key)) return;
      const result = bridge.storage.remove(key);
      if (!result.ok) throw storageError(result);
      values.delete(key);
    },
    keys: () => [...values.keys()],
  };
}

/** Access may throw (blocked storage), so call inside the caller's try block. */
export function gameStorage(): GameStorage {
  const bridge = desktopBridge();
  if (bridge) return desktopStore ??= createDesktopStorage(bridge);
  const local = window.localStorage;
  return {
    getItem: key => local.getItem(key),
    setItem: (key, value) => local.setItem(key, value),
    removeItem: key => local.removeItem(key),
    keys: () => Object.keys(local),
  };
}

/** Unwrap a desktop career result, turning failures into readable errors. */
export async function desktopCareerCall<T>(call: Promise<CareerResult<T>>): Promise<T> {
  const result = await call;
  if (!result.ok) throw new Error(result.message);
  return result.value;
}
