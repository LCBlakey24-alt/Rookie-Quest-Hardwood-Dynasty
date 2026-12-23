/** The keyboard shortcuts a player can change. Moving between controls stays on the keys every PC program uses. */
export const keyActions = [
  { id: 'previousPage', label: 'Previous page', standard: 'q' },
  { id: 'nextPage', label: 'Next page', standard: 'e' },
  { id: 'mainAction', label: 'Main action, or play and pause a match', standard: ' ' },
  { id: 'settings', label: 'Open or close Settings', standard: 'o' },
  { id: 'phone', label: 'Open the phone', standard: 'p' },
] as const;
export type KeyAction = typeof keyActions[number]['id'];
export type KeyBindings = Record<KeyAction, string>;
export const standardKeys = Object.fromEntries(keyActions.map(({ id, standard }) => [id, standard])) as KeyBindings;

const named: Record<string, string> = { ' ': 'Space', insert: 'Insert', delete: 'Delete', home: 'Home', end: 'End', pageup: 'Page Up', pagedown: 'Page Down', backspace: 'Backspace' };
const taken: Record<string, string> = {
  tab: 'Tab moves between controls', enter: 'Enter presses the selected control', escape: 'Escape goes back',
  arrowup: 'The arrow keys move between controls', arrowdown: 'The arrow keys move between controls',
  arrowleft: 'The arrow keys move between controls', arrowright: 'The arrow keys move between controls',
  f5: 'F5 can reload the game', f11: 'F11 switches full screen', f12: 'F12 takes a Steam screenshot',
};

/** Keys are kept as what the keycap says, so they follow the player's keyboard layout. */
export const keyName = (key: string) => key.toLowerCase();
export const keyLabel = (key: string) => named[key] ?? key.toUpperCase();

/** Why a key cannot be a shortcut, or undefined when it can. */
export function keyRefusal(key: string): string | undefined {
  if (Object.hasOwn(taken, key)) return `${taken[key]}, so it cannot be changed.`;
  if ([...key].length === 1 || Object.hasOwn(named, key) || /^f([1-9]|10)$/.test(key)) return undefined;
  return 'That key cannot be used. Choose a letter, a number or another single key.';
}

/** Gives an action a key. If another action had it, the two swap, so nothing is ever left without a key. */
export function assignKey(bindings: KeyBindings, action: KeyAction, key: string): { bindings: KeyBindings; swapped?: KeyAction } {
  if (keyRefusal(key) || bindings[action] === key) return { bindings };
  const holder = keyActions.find(({ id }) => id !== action && bindings[id] === key)?.id;
  return { bindings: { ...bindings, ...(holder ? { [holder]: bindings[action] } : {}), [action]: key }, swapped: holder };
}

/** Saved choices that no longer make sense go back to the standard keys, without ever doubling a key up. */
export function readKeys(stored: unknown): KeyBindings {
  const saved = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<KeyAction, unknown>>;
  const keys = Object.fromEntries(keyActions.map(({ id, standard }) => {
    const key = saved[id];
    return [id, typeof key === 'string' && key === keyName(key) && !keyRefusal(key) ? key : standard];
  })) as KeyBindings;
  return new Set(Object.values(keys)).size === keyActions.length ? keys : { ...standardKeys };
}

let active: KeyBindings = standardKeys;
export function setActiveKeys(bindings: KeyBindings) { active = bindings; }
export const actionForKey = (key: string) => keyActions.find(({ id }) => active[id] === keyName(key))?.id;
