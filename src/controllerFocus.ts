import { actionForKey } from './game/keyBindings';
import { createControllerSession } from './controllerSession';
import { controllerKeyboardErase, controllerKeyboardOpen, openControllerKeyboard, textField } from './controllerKeyboard';

type Direction = 'up' | 'down' | 'left' | 'right';
const focusable = 'a[href], button, input, select, textarea, summary, [tabindex]';
const interactive = 'a[href], button, input, select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="option"]';
const directions: Direction[] = ['up', 'down', 'left', 'right'];

function usable(el: HTMLElement) {
  return el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert],[hidden],dialog:not([open]),details:not([open]) > :not(summary)') &&
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
}

function focusCareerArea(area: 'menu' | 'screen') {
  // The front office, or a match screen (live coaching, half-time), which has no menu.
  const career = document.querySelector<HTMLElement>('.gm-career-view');
  const view = career ?? document.querySelector<HTMLElement>('main.halftime-screen');
  if (!view || document.querySelector('dialog:modal')) return;
  if (area === 'menu') {
    const menu = document.querySelector<HTMLElement>('.sidebar-nav [aria-current="page"]');
    const group = menu?.closest('.gm-nav-group')?.querySelector<HTMLElement>('.gm-nav-group-toggle');
    const mobile = document.querySelector<HTMLElement>('.gm-mobile-menu');
    const target = [menu, group, mobile].find(control => control && usable(control));
    target?.focus();
    return;
  }
  const action = view.querySelector<HTMLElement>(career
    ? '[data-opening-decision], .match-day-actions .primary-action:not(:disabled), .result-report-links a'
    : '[data-controller-primary]:not(:disabled)');
  const first = action && usable(action) ? action : Array.from(view.querySelectorAll<HTMLElement>(focusable)).find(usable);
  first?.focus();
}

// Club TV can open a replay without discarding its own focus or scroll.
function currentDialog() {
  return document.activeElement?.closest<HTMLDialogElement>('dialog:modal') ??
    document.querySelector<HTMLDialogElement>('dialog:modal');
}

function moveFocus(direction: Direction) {
  const active = document.activeElement;
  if (direction === 'down' && active instanceof HTMLLegendElement && active.tabIndex === -1) {
    // Enter the selected coaching panel, even when the sticky scoreboard overlaps its legend.
    const controls = active.closest('fieldset')?.querySelectorAll<HTMLElement>(focusable);
    const first = Array.from(controls ?? []).find(usable);
    if (first) { first.focus(); return; }
  }
  if (active instanceof HTMLElement && active.matches('.gm-calendar-days') &&
      (direction === 'left' || direction === 'right') && active.scrollWidth > active.clientWidth) {
    const day = active.firstElementChild;
    if (day) {
      const before = active.scrollLeft;
      const step = day.getBoundingClientRect().width + (parseFloat(getComputedStyle(active).columnGap) || 0);
      active.scrollLeft += direction === 'left' ? -step : step;
      if (Math.abs(active.scrollLeft - before) > .5) return;
    }
  }
  const scope = currentDialog() ?? document;
  const controls = Array.from(scope.querySelectorAll<HTMLElement>(focusable)).filter(usable);
  if (!(active instanceof HTMLElement) || (!controls.includes(active) && active.tabIndex !== -1) || active === document.body || !scope.contains(active)) {
    // Nothing is focused yet. On a match screen start at its main action (Tip Off), not the page's first link.
    const main = scope === document && !document.querySelector('.sidebar') ? controls.find(control => control.matches('[data-controller-primary]')) : undefined;
    (main ?? controls[0])?.focus();
    return;
  }

  const from = active.getBoundingClientRect();
  // Up/down stays inside the sidebar or the page; left/right (or LB/RB) crosses between them.
  const region = direction === 'up' || direction === 'down' ? active.closest('.sidebar, .content-area') : null;
  let nearest: HTMLElement | undefined;
  let nearestRect: DOMRect | undefined;
  for (const control of controls) {
    // The Continue dock floats over the page: Y (or Space) reaches it, the D-pad passes it by.
    if (control === active || control.hasAttribute('data-dpad-skip') || (region && !region.contains(control))) continue;
    // A scrolling region that holds controls is not a stop of its own: the D-pad goes
    // straight to the controls inside it, which would otherwise be out of reach.
    if (!control.matches(interactive) && controls.some(inner => inner !== control && control.contains(inner))) continue;
    const to = control.getBoundingClientRect();
    if (!towards(direction, from, to)) continue;
    if (!nearestRect || betterCandidate(direction, from, to, nearestRect)) { nearest = control; nearestRect = to; }
  }
  nearest?.focus();
}

// Row-then-beam spatial navigation, as used by TV and console UI toolkits. Up and
// down go to the nearest row; within rows that overlap, a control in line with the
// focused one wins. Wide panels therefore do not skip the controls inside them.
type Box = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>;

function towards(direction: Direction, from: Box, to: Box) {
  switch (direction) {
    case 'down': return (from.top < to.top || from.bottom <= to.top) && from.bottom < to.bottom;
    case 'up': return (from.bottom > to.bottom || from.top >= to.bottom) && from.top > to.top;
    case 'right': return (from.left < to.left || from.right <= to.left) && from.right < to.right;
    case 'left': return (from.right > to.right || from.left >= to.right) && from.left > to.left;
  }
}

function inBeam(direction: Direction, from: Box, to: Box) {
  return direction === 'up' || direction === 'down'
    ? to.right > from.left && to.left < from.right
    : to.bottom > from.top && to.top < from.bottom;
}

function majorGap(direction: Direction, from: Box, to: Box) {
  const gap = direction === 'down' ? to.top - from.bottom : direction === 'up' ? from.top - to.bottom
    : direction === 'right' ? to.left - from.right : from.left - to.right;
  return Math.max(0, gap);
}

function majorFarEdge(direction: Direction, from: Box, to: Box) {
  const gap = direction === 'down' ? to.bottom - from.bottom : direction === 'up' ? from.top - to.top
    : direction === 'right' ? to.right - from.right : from.left - to.left;
  return Math.max(1, gap);
}

/** Sideways distance, measured from the nearest edge so a wide panel does not favour its centre. */
function minorOffset(direction: Direction, from: Box, to: Box) {
  const vertical = direction === 'up' || direction === 'down';
  const gap = vertical ? Math.max(0, to.left - from.right, from.left - to.right)
    : Math.max(0, to.top - from.bottom, from.top - to.bottom);
  // Ties go to the control that starts nearest the focused one's own start edge, so
  // leaving a full-width row lands on the first control of the next row, not its middle.
  const start = vertical ? Math.abs(to.left - from.left) : Math.abs(to.top - from.top);
  return gap + start * .05;
}

/** Up/down only: `first` lies wholly in a row nearer than `second`, and is not beside the focused control. */
function earlierRow(direction: Direction, from: Box, first: Box, second: Box) {
  if (direction === 'down') return first.top >= from.bottom - 1 && first.bottom <= second.top + 1;
  if (direction === 'up') return first.bottom <= from.top + 1 && first.top >= second.bottom - 1;
  return false;
}

function beamBeats(direction: Direction, from: Box, first: Box, second: Box) {
  if (!inBeam(direction, from, first) || inBeam(direction, from, second)) return false;
  if (direction === 'left' || direction === 'right') return true;
  return majorGap(direction, from, first) < majorFarEdge(direction, from, second);
}

function betterCandidate(direction: Direction, from: Box, candidate: Box, current: Box) {
  // Rows are visited in order: a control alone on a nearer row is never skipped
  // for one that happens to line up further down the page.
  if (earlierRow(direction, from, candidate, current)) return true;
  if (earlierRow(direction, from, current, candidate)) return false;
  if (beamBeats(direction, from, candidate, current)) return true;
  if (beamBeats(direction, from, current, candidate)) return false;
  const weight = (box: Box) => 13 * majorGap(direction, from, box) ** 2 + minorOffset(direction, from, box) ** 2;
  return weight(candidate) < weight(current);
}

function changeSelection(select: HTMLSelectElement, step: number) {
  const options = Array.from(select.options).filter(option => !option.matches(':disabled'));
  if (!options.length) return;
  const index = options.indexOf(select.selectedOptions[0]);
  setSelection(select, options[(index + step + options.length) % options.length].value);
}

function setSelection(select: HTMLSelectElement, value: string) {
  if (select.value === value) return;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

// Dropdowns, sliders and number fields work as on a console: A opens the control, the D-pad
// changes it, A keeps the choice and B puts the old one back. Closed, the control is
// passed over like any other, so a row of them never traps sideways movement.
type Adjustable = HTMLSelectElement | HTMLInputElement;
let editing: { control: Adjustable; original: string } | null = null;

function adjustable(el: Element | null): el is Adjustable {
  return el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && (el.type === 'number' || el.type === 'range') && !el.readOnly);
}

/** React tracks an input's value, so write through the native setter and report it as typed. */
function setNumber(input: HTMLInputElement, value: string) {
  if (input.value === value) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Left/right make a small step and up/down a large one, sized to the field's range. */
function changeNumber(input: HTMLInputElement, direction: Direction) {
  const step = Number(input.step) > 0 ? Number(input.step) : 1;
  const min = input.min === '' ? -Infinity : Number(input.min);
  const max = input.max === '' ? Infinity : Number(input.max);
  const steps = (max - min) / step;
  const wide = Number.isFinite(steps) && steps > 200;
  // Scale in whole input steps so a converted wage always stays on its grid.
  const large = wide ? step * 10 ** Math.floor(Math.log10(steps / 50)) : steps > 20 ? step * 5 : step;
  const small = wide ? Math.max(step, large / 10) : step;
  const size = direction === 'up' || direction === 'down' ? large : small;
  const sign = direction === 'up' || direction === 'right' ? 1 : -1;
  if (input.value === '') {
    // An optional field ("Auto") starts from its lowest value.
    setNumber(input, String(Number.isFinite(min) ? min : 0));
    return;
  }
  const current = Number(input.value);
  // Stepping below the lowest value clears an optional field back to its placeholder.
  if (sign < 0 && current <= min && input.placeholder && !input.required) { setNumber(input, ''); return; }
  const next = Math.min(max, Math.max(min, Math.round((current + sign * size) / small) * small));
  setNumber(input, String(Number(next.toFixed(6))));
}

function restore(control: Adjustable, value: string) {
  if (control instanceof HTMLSelectElement) setSelection(control, value);
  else setNumber(control, value);
}

function stopEditing(undo = false) {
  if (!editing) return;
  const { control, original } = editing;
  editing = null;
  delete control.dataset.controllerEditing;
  if (undo && control.isConnected) restore(control, original);
}

function startEditing(control: Adjustable) {
  stopEditing();
  editing = { control, original: control.value };
  control.dataset.controllerEditing = '';
  control.addEventListener('blur', () => { if (editing?.control === control) stopEditing(); }, { once: true });
}

function adjust(control: Adjustable, direction: Direction) {
  if (control instanceof HTMLSelectElement) changeSelection(control, direction === 'up' || direction === 'left' ? -1 : 1);
  else changeNumber(control, direction);
}

function padDirection(pad: Gamepad, held: Direction | null): Direction | null {
  const dpad = directions.find((_, index) => pad.buttons[12 + index]?.pressed);
  if (dpad) return dpad;
  const [x = 0, y = 0] = pad.axes ?? [];
  const horizontal = Math.abs(x) > Math.abs(y);
  const axis = horizontal ? x : y;
  const direction = horizontal ? (axis < 0 ? 'left' : 'right') : (axis < 0 ? 'up' : 'down');
  return Math.abs(axis) >= (held === direction ? .35 : .55) ? direction : null;
}

/** LT/RT: open the previous or next front-office page, like tab switching in console sports games. */
function cyclePage(step: number) {
  if (document.querySelector('dialog:modal') || !document.querySelector('.gm-career-view')) return false;
  const pages = Array.from(document.querySelectorAll<HTMLButtonElement>('.sidebar-nav .nav-item[aria-label]'))
    .filter(item => item.getAttribute('aria-label') !== 'Main menu' && !item.disabled && !item.closest('[inert],[hidden]'));
  const current = pages.findIndex(item => item.getAttribute('aria-current') === 'page');
  if (current < 0 || pages.length < 2) return false;
  pages[(current + step + pages.length) % pages.length].click();
  // Land on the new page's first action once React has rendered it.
  requestAnimationFrame(() => requestAnimationFrame(() => focusCareerArea('screen')));
  return true;
}

/** Match the browser's Escape behavior. A direct close bypasses cancel handlers,
 * leaving profile state mounted or abandoning an in-flight report. Required
 * decisions are never dismissed by an unrelated controller button. */
function requestDialogClose(dialog: HTMLDialogElement) {
  if (dialog.hasAttribute('data-controller-required')) return;
  // requestClose dispatches a cancelable cancel event before closing; older
  // browsers need the same sequence explicitly.
  if (typeof dialog.requestClose === 'function') dialog.requestClose();
  else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true })) && dialog.open) dialog.close();
}

/** Menu/Start: open settings, or request cancellation of the open dialog. */
function toggleMenu() {
  const dialog = currentDialog();
  if (dialog) { requestDialogClose(dialog); return; }
  const trigger = document.querySelector<HTMLButtonElement>('[data-controller-menu]');
  if (trigger && !trigger.disabled && trigger.getClientRects().length) trigger.click();
}

/** The Settings key closes only Settings: an open question or report is not thrown away by a stray key. */
function toggleSettings() {
  const dialog = document.querySelector<HTMLDialogElement>('dialog:modal');
  if (dialog && !dialog.matches('.gm-settings-dialog')) return false;
  const trigger = document.querySelector('[data-controller-menu]');
  if (!dialog && !trigger) return false;
  toggleMenu();
  return true;
}

function openPhone() {
  const phone = document.querySelector<HTMLButtonElement>('.gm-phone-launch');
  if (!phone || !usable(phone) || document.querySelector('dialog:modal')) return false;
  phone.click();
  return true;
}

/** Y / Triangle: jump to the page's main "continue" action; A then confirms it. The Continue button
 *  (marked "continue") wins when it is shown; otherwise the page's first marked action is used, such as
 *  the next playoff game. An action marked "press" (play and pause in a live match) is pressed straight away. */
function focusPrimary(pressIfThere = false) {
  if (document.querySelector('dialog:modal')) return false;
  const marked = Array.from(document.querySelectorAll<HTMLElement>('[data-controller-primary]')).filter(usable);
  const target = marked.find((control) => control.dataset.controllerPrimary === 'continue') ?? marked[0];
  if (!target) return false;
  if (pressIfThere && target === document.activeElement) { target.click(); return true; }
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'center', behavior: 'instant' });
  if (target.dataset.controllerPrimary === 'press') target.click();
  return true;
}

/** Right stick scrolls the open dialog or the page, so long reports never need the mouse. */
function scrollContent(pad: Gamepad) {
  const y = pad.axes?.[3] ?? 0;
  if (Math.abs(y) < .25) return false;
  const target = currentDialog() ?? document.querySelector<HTMLElement>('body.controller-input .live-match-workspace') ?? document.scrollingElement;
  target?.scrollBy({ top: Math.sign(y) * (Math.abs(y) - .2) * 30, behavior: 'instant' });
  return true;
}

/** The pad in use went away (flat battery, unplugged): pause a running live match and say so, as console games must. */
function controllerLost() {
  const playing = document.querySelector('.live-coaching-page .broadcast-state[data-playing="true"]');
  const pause = document.querySelector<HTMLElement>('.live-coaching-page [data-controller-primary="press"]');
  if (!playing || !pause) return;
  pause.click();
  document.body.dataset.controllerLost = 'paused';
}

/** A sticky bar stays where it is while the match scrolls, so it cannot mark a place in it. */
function pinned(el: Element, area: Element) {
  for (let node: Element | null = el; node && node !== area; node = node.parentElement) {
    if (getComputedStyle(node).position === 'sticky') return true;
  }
  return false;
}

/** Show or hide the pad prompts. While they show, a live match scrolls inside its own area so the
 *  prompts sit below it; without them the page scrolls. Either way the same part of the match stays in view. */
function showPadPrompts(show: boolean, keep?: Element | null) {
  const body = document.body;
  if (body.classList.contains('controller-input') === show) return;
  const area = document.querySelector<HTMLElement>('.live-match-workspace');
  // Something that scrolls with the match: what was pressed or focused, or whatever is mid-screen.
  const mark = area && [keep, document.elementFromPoint(innerWidth / 2, innerHeight / 2)]
    .find(el => el && el !== area && area.contains(el) && !pinned(el, area));
  const top = mark?.getBoundingClientRect().top;
  body.classList.toggle('controller-input', show);
  if (!mark || top === undefined) return;
  const moved = mark.getBoundingClientRect().top - top;
  if (moved) (show ? area : document.scrollingElement)?.scrollBy({ top: moved, behavior: 'instant' });
}

function padFace(id: string) {
  // Steam Input presents every pad (including Steam Deck) as a Valve virtual pad: A/B faces, L1/R1 shoulders.
  if (/28de|steam|valve/i.test(id)) return 'steam';
  if (/dualsense|dualshock|playstation|054c/i.test(id)) return 'symbols';
  return /xbox|xinput|045e/i.test(id) ? 'letters' : 'positions';
}

function back(fromPad: boolean) {
  const dialog = currentDialog();
  if (dialog) {
    if (fromPad) requestDialogClose(dialog);
    return fromPad;
  }
  // Several bids can have draft replies open. Cancel the one being edited first.
  const local = document.activeElement?.closest('[data-controller-step]')?.querySelector<HTMLButtonElement>('button[data-controller-back]');
  if (local && !usable(local)) return false;
  const target = local ?? Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-controller-back]')).find(usable);
  if (target) { target.click(); return true; }
  // Dashboard is a semantic Back destination even when the new group or mobile nav
  // is closed. Dispatch only this specific navigation action, never a hidden purchase.
  const home = fromPad ? document.querySelector<HTMLButtonElement>('button[data-controller-dashboard]') : null;
  if (!home || home.disabled || home.closest('[hidden],[inert]')) return false;
  home.click();
  return true;
}

export function enableControllerFocus() {
  let frame = 0;
  const session = createControllerSession();
  let confirmHeld = false;
  let backHeld = false;
  let bumperHeld = false;
  let triggerHeld = false;
  let menuHeld = false;
  let primaryHeld = false;
  let eraseHeld = false;
  let heldDirection: Direction | null = null;
  let nextRepeat = 0;
  let directionSamples = 0;
  const hideHints = () => { stopEditing(); showPadPrompts(false); };

  function poll(now: number) {
    frame = 0;
    let pads: (Gamepad | null)[] = [];
    try { pads = Array.from(navigator.getGamepads?.() ?? []); } catch { /* The browser may withhold controller access. */ }
    const { pad, lost } = session.sample(pads, document.hasFocus());
    if (lost && document.body.classList.contains('controller-input')) {
      controllerLost();
      hideHints();
    }
    if (!pad) {
      confirmHeld = backHeld = bumperHeld = triggerHeld = menuHeld = primaryHeld = eraseHeld = false;
      heldDirection = null;
      directionSamples = 0;
      stopEditing();
      // Keep polling while any standard pad is connected, including an idle backup.
      if (pads.some(p => p?.connected && p.mapping === 'standard')) frame = requestAnimationFrame(poll);
      return;
    }

    const confirm = Boolean(pad.buttons[0]?.pressed);
    const cancel = Boolean(pad.buttons[1]?.pressed);
    const bumper = pad.buttons[4]?.pressed ? 'menu' : pad.buttons[5]?.pressed ? 'screen' : null;
    const trigger = pad.buttons[6]?.pressed ? -1 : pad.buttons[7]?.pressed ? 1 : 0;
    const menu = Boolean(pad.buttons[9]?.pressed);
    const primary = Boolean(pad.buttons[3]?.pressed);
    // X / Square deletes a character while the on-screen keyboard is up.
    const erase = Boolean(pad.buttons[2]?.pressed) && controllerKeyboardOpen();
    const direction = padDirection(pad, heldDirection);
    const firstMove = direction !== heldDirection;
    // A long render between the press and the next sample is not evidence
    // that a tap was intended to repeat. Require one more held sample.
    directionSamples = !direction ? 0 : firstMove ? 1 : directionSamples + 1;
    const move = direction && (firstMove || (directionSamples >= 3 && now >= nextRepeat));
    const scrolled = document.hasFocus() && scrollContent(pad);
    if (document.hasFocus() && (scrolled || move || (confirm && !confirmHeld) || (cancel && !backHeld) || (bumper && !bumperHeld)
      || (trigger && !triggerHeld) || (menu && !menuHeld) || (primary && !primaryHeld) || (erase && !eraseHeld))) {
      const active = document.activeElement;
      clearLost();
      showPadPrompts(true, active);
      document.body.dataset.controllerFace = padFace(pad.id ?? '');
      // Focus moved by mouse, or the page re-rendered: the dropdown is no longer open.
      if (editing && editing.control !== active) stopEditing();
      let handled = Boolean(editing);
      if (editing) {
        if (cancel && !backHeld) stopEditing(true);
        else if (confirm && !confirmHeld) stopEditing();
        else if (move && direction) {
          adjust(editing.control, direction);
          nextRepeat = now + (firstMove ? 410 : 150);
        } else if ((bumper && !bumperHeld) || (trigger && !triggerHeld) || (menu && !menuHeld) || (primary && !primaryHeld)) {
          // Any other button keeps the choice, closes the dropdown and then does its own job.
          stopEditing();
          handled = false;
        }
      }
      if (handled) { /* the open dropdown took this input */ }
      else if (erase && !eraseHeld) controllerKeyboardErase();
      else if (cancel && !backHeld) back(true);
      else if (menu && !menuHeld) toggleMenu();
      else if (trigger && !triggerHeld) cyclePage(trigger);
      else if (primary && !primaryHeld) focusPrimary();
      else if (confirm && !confirmHeld) {
        if (adjustable(active)) startEditing(active);
        else if (textField(active)) openControllerKeyboard(active);
        else if (active instanceof HTMLElement && active.matches('button, input, a[href], summary, textarea, [role="button"]')) active.click();
        else moveFocus('down');
      } else if (bumper && !bumperHeld) {
        focusCareerArea(bumper);
      } else if (move && direction) {
        moveFocus(direction);
        nextRepeat = now + (firstMove ? 410 : 150);
      }
    }
    confirmHeld = confirm;
    backHeld = cancel;
    bumperHeld = !!bumper;
    triggerHeld = trigger !== 0;
    menuHeld = menu;
    primaryHeld = primary;
    eraseHeld = erase;
    heldDirection = direction;
    frame = requestAnimationFrame(poll);
  }
  const clearLost = () => { delete document.body.dataset.controllerLost; };
  // A press that starts on a live match with pad prompts showing finishes on that layout. Hiding the
  // prompts as the button goes down would move the match under the pointer and the click would be lost.
  let leaving: (() => void) | null = null;
  function pointer(event: PointerEvent) {
    clearLost();
    stopEditing();
    if (leaving) return;
    if (!document.body.classList.contains('controller-input') || !document.querySelector('.live-match-workspace')) {
      showPadPrompts(false);
      return;
    }
    const pressed = event.target instanceof Element ? event.target : null;
    let timer = 0;
    // A press that ends without a click (a drag, a scroll by touch) still hides the prompts.
    const released = () => { window.clearTimeout(timer); timer = window.setTimeout(leave, 350); };
    const leave = () => {
      window.clearTimeout(timer);
      document.removeEventListener('click', leave, true);
      document.removeEventListener('pointerup', released);
      document.removeEventListener('pointercancel', released);
      leaving = null;
      showPadPrompts(false, pressed);
    };
    leaving = leave;
    // By now the browser has chosen what was clicked, so the layout can change before the click is handled.
    document.addEventListener('click', leave, true);
    document.addEventListener('pointerup', released);
    document.addEventListener('pointercancel', released);
  }
  const start = () => { clearLost(); if (!frame) frame = requestAnimationFrame(poll); };
  const disconnect = (event: GamepadEvent) => session.disconnect(event.gamepad);
  const blur = () => {
    session.blur();
    confirmHeld = backHeld = bumperHeld = triggerHeld = menuHeld = primaryHeld = eraseHeld = false;
    heldDirection = null;
    directionSamples = 0;
    stopEditing();
  };
  // TV remotes report arrow keys. Native fields and scrolling tables keep their own keys.
  function arrow(event: KeyboardEvent) {
    clearLost();
    hideHints();
    if (event.defaultPrevented || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey ||
      !(event.target instanceof HTMLElement)) return;
    // Search fields are single-line fields in spatial menus. Up/down leave them;
    // left/right still edit text until the caret reaches the relevant edge.
    if (!event.isComposing && event.target instanceof HTMLInputElement && event.target.type === 'search') {
      const search = event.target;
      const clubFinder = search.closest('.club-finder');
      // Escape leaves club search without discarding its query or career setup.
      if (event.key === 'Escape' && clubFinder) {
        clubFinder.querySelector<HTMLButtonElement>('.shortlist-switch')?.focus();
        event.preventDefault();
        return;
      }
      const dir = event.key.slice(5).toLowerCase() as Direction;
      const atEdge = search.selectionStart === search.selectionEnd &&
        (dir === 'left' ? search.selectionStart === 0 : search.selectionEnd === search.value.length);
      if (event.key.startsWith('Arrow') && directions.includes(dir) &&
          (dir === 'up' || dir === 'down' || atEdge)) {
        event.preventDefault();
        // Go to the first actual result rather than jumping into the adjacent league list.
        if (dir === 'down' && clubFinder) {
          const result = clubFinder.closest('.team-select-screen')?.querySelector<HTMLElement>('[data-club-offer]:not(:disabled)');
          const target = result && usable(result) ? result : clubFinder.querySelector<HTMLElement>('.shortlist-switch');
          if (target) { target.focus(); return; }
        }
        moveFocus(dir);
        // Empty result lists can leave no control geometrically below the search.
        // In that case take the next (or previous) usable control in this area.
        if (document.activeElement === search && (dir === 'up' || dir === 'down')) {
          const area = currentDialog() ?? search.closest('.content-area, .team-select-screen') ?? document;
          const items = Array.from(area.querySelectorAll<HTMLElement>(focusable))
            .filter(control => usable(control) && !control.hasAttribute('data-dpad-skip'));
          const index = items.indexOf(search);
          if (index >= 0 && items.length > 1) items[(index + (dir === 'down' ? 1 : -1) + items.length) % items.length]?.focus();
        }
        return;
      }
    }
    if (event.key === 'Escape' && !event.repeat && !event.isComposing && !event.target.closest('select, [contenteditable]')) {
      if (back(false)) event.preventDefault();
      return;
    }
    // PC keys that mirror the pad. Typing in a field, and the pad keyboard, keep every key.
    if (!event.repeat && !event.isComposing && !event.target.closest('input, select, textarea, [contenteditable], dialog.hd-osk')) {
      // A focused button, tick box or scrolling table keeps its own Space.
      const action = event.key === ' ' && event.target !== document.body ? undefined : actionForKey(event.key);
      if (action) {
        // The pages are LT and RT, the main action Y and Settings the Menu button. The main action is found by
        // one press and pressed by the next; Space does the second part by itself, as the button's own key.
        const done = action === 'previousPage' ? cyclePage(-1) : action === 'nextPage' ? cyclePage(1)
          : action === 'mainAction' ? focusPrimary(event.key !== ' ') : action === 'settings' ? toggleSettings() : openPhone();
        if (done) event.preventDefault();
        if (done || event.key !== ' ') return;
      }
    }
    if (event.target.closest('input, select, textarea, [contenteditable], [role="tablist"], .table-scroll')) return;
    const dir = event.key.slice(5).toLowerCase() as Direction;
    if (event.key.startsWith('Arrow') && directions.includes(dir)) {
      event.preventDefault();
      moveFocus(dir);
    }
  }
  document.addEventListener('keydown', arrow);
  document.addEventListener('pointerdown', pointer);
  window.addEventListener('gamepadconnected', start);
  window.addEventListener('gamepaddisconnected', disconnect);
  window.addEventListener('blur', blur);
  // A pad can already be connected when returning to the title screen after a reload.
  if (navigator.getGamepads) {
    try { if (Array.from(navigator.getGamepads()).some(Boolean)) start(); } catch { /* Embedded preview may disable Gamepad API. */ }
  }
  return () => {
    document.removeEventListener('keydown', arrow);
    document.removeEventListener('pointerdown', pointer);
    leaving?.();
    window.removeEventListener('gamepadconnected', start);
    window.removeEventListener('gamepaddisconnected', disconnect);
    window.removeEventListener('blur', blur);
    cancelAnimationFrame(frame);
  };
}
