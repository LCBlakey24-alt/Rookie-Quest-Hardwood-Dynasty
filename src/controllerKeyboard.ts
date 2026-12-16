// On-screen keyboard for pad players, as on a console: A on a text field opens it,
// the D-pad moves between keys, A types, X deletes, Done keeps the text and B cancels.
// It writes into the real field as the player types, so searches filter live and
// each field keeps its own rules (length limit, upper-casing a club code).

export type TextField = HTMLInputElement | HTMLTextAreaElement;

const rows = ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm,.-'];
const typed = ['text', 'search', 'email', 'url', 'tel'];

let open: { dialog: HTMLDialogElement; field: TextField; original: string; shift: boolean } | null = null;

export function textField(el: Element | null): el is TextField {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  return el instanceof HTMLInputElement && typed.includes(el.type) && !el.readOnly;
}

export function controllerKeyboardOpen() {
  return open !== null;
}

/** React tracks a field's value, so write through the native setter and report it as typed. */
function write(field: TextField, value: string) {
  if (field.value === value) return;
  const owner = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(owner, 'value')?.set?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/** An empty name field starts with a capital; a search box does not. */
function startsCapital(field: TextField) {
  return field.value === '' && field.type !== 'search';
}

function fieldName(field: TextField) {
  const label = field.labels?.[0]?.textContent?.trim().replace(/\s+/g, ' ');
  return field.getAttribute('aria-label') || label || field.placeholder || 'Text';
}

function refresh() {
  if (!open) return;
  const { dialog, field, shift } = open;
  // Show what the field holds, not what was pressed: the field may have changed or refused it.
  dialog.querySelector('.hd-osk-text')!.textContent = field.value;
  dialog.querySelector('.hd-osk-value')!.toggleAttribute('data-empty', field.value === '');
  for (const key of dialog.querySelectorAll<HTMLButtonElement>('[data-key]')) {
    key.textContent = shift ? key.dataset.key!.toUpperCase() : key.dataset.key!;
  }
  dialog.querySelector('[data-action="shift"]')!.setAttribute('aria-pressed', String(shift));
  const limit = field.maxLength > 0 ? field.maxLength : 0;
  dialog.querySelector('.hd-osk-count')!.textContent = limit ? `${field.value.length} / ${limit}` : '';
}

function type(character: string) {
  if (!open) return;
  const { field } = open;
  if (field.maxLength > 0 && field.value.length >= field.maxLength) return;
  write(field, field.value + (open.shift ? character.toUpperCase() : character));
  open.shift = false;
  refresh();
  // Once more after the game has had its say (a club code is upper-cased and cut to three letters).
  requestAnimationFrame(refresh);
}

/** X / Square: delete the last character. */
export function controllerKeyboardErase() {
  if (!open) return;
  write(open.field, open.field.value.slice(0, -1));
  open.shift = startsCapital(open.field);
  refresh();
}

function act(action: string) {
  if (!open) return;
  if (action === 'shift') { open.shift = !open.shift; refresh(); }
  else if (action === 'space') type(' ');
  else if (action === 'erase') controllerKeyboardErase();
  else if (action === 'clear') { write(open.field, ''); open.shift = startsCapital(open.field); refresh(); }
  else if (action === 'done') open.dialog.close('done');
}

function key(label: string, attribute: 'key' | 'action', value: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.dataset[attribute] = value;
  return button;
}

function prompt(face: string, text: string) {
  const item = document.createElement('span');
  const glyph = document.createElement('i');
  glyph.className = `hd-pad-face ${face}`;
  item.append(glyph, text);
  return item;
}

export function openControllerKeyboard(field: TextField) {
  if (open || field.disabled) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'hd-osk';
  dialog.setAttribute('aria-label', `On-screen keyboard: ${fieldName(field)}`);

  const name = document.createElement('p');
  name.className = 'hd-osk-label';
  name.textContent = fieldName(field);
  const value = document.createElement('p');
  value.className = 'hd-osk-value';
  value.setAttribute('aria-live', 'polite');
  const text = document.createElement('span');
  text.className = 'hd-osk-text';
  const count = document.createElement('small');
  count.className = 'hd-osk-count';
  value.append(text, count);
  dialog.append(name, value);

  for (const characters of rows) {
    const row = document.createElement('div');
    row.className = 'hd-osk-row';
    for (const character of characters) row.append(key(character, 'key', character));
    dialog.append(row);
  }
  const actions = document.createElement('div');
  actions.className = 'hd-osk-row hd-osk-actions';
  actions.append(key('Shift', 'action', 'shift'), key('Space', 'action', 'space'), key('Backspace', 'action', 'erase'),
    key('Clear', 'action', 'clear'), key('Done', 'action', 'done'));
  dialog.append(actions);

  const help = document.createElement('p');
  help.className = 'hd-osk-help';
  help.setAttribute('aria-hidden', 'true');
  help.append(prompt('hd-pad-confirm', 'Type'), prompt('hd-pad-west', 'Backspace'), prompt('hd-pad-back', 'Cancel'));
  dialog.append(help);

  dialog.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button');
    if (button?.dataset.key) type(button.dataset.key);
    else if (button?.dataset.action) act(button.dataset.action);
  });
  // A real keyboard still types while the dialog is up.
  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Backspace') { event.preventDefault(); controllerKeyboardErase(); }
    else if (event.key.length === 1 && event.key !== ' ' && open) {
      // Typed exactly as pressed; the on-screen Shift is for the pad.
      event.preventDefault();
      open.shift = false;
      type(event.key);
    }
  });
  dialog.addEventListener('close', () => {
    if (!open) return;
    const { original } = open;
    const keep = dialog.returnValue === 'done';
    open = null;
    dialog.remove();
    // Closing any other way (B, Menu, Escape) cancels: the field gets its old text back.
    if (!keep && field.isConnected) write(field, original);
    if (field.isConnected) field.focus();
  });

  document.body.append(dialog);
  open = { dialog, field, original: field.value, shift: startsCapital(field) };
  refresh();
  dialog.showModal();
  dialog.querySelector<HTMLButtonElement>('[data-key="q"]')?.focus();
}
