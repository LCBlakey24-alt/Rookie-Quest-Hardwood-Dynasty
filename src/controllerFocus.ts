type Direction = 'up' | 'down' | 'left' | 'right';
const focusable = 'a[href], button, input, select, textarea, summary, [tabindex]';
const directions: Direction[] = ['up', 'down', 'left', 'right'];

function usable(el: HTMLElement) {
  return el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert],[hidden],dialog:not([open]),details:not([open]) > :not(summary)') &&
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
}

function focusCareerArea(area: 'menu' | 'screen') {
  const view = document.querySelector<HTMLElement>('.gm-career-view');
  if (!view || document.querySelector('dialog:modal')) return;
  if (area === 'menu') {
    const menu = document.querySelector<HTMLElement>('.sidebar-nav [aria-current="page"]');
    if (menu && usable(menu)) menu.focus();
    return;
  }
  const action = view.querySelector<HTMLElement>('[data-opening-decision], .match-day-actions .primary-action:not(:disabled), .result-report-links a');
  const first = action && usable(action) ? action : Array.from(view.querySelectorAll<HTMLElement>(focusable)).find(usable);
  first?.focus();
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
  const scope = document.querySelector('dialog:modal') ?? document;
  const controls = Array.from(scope.querySelectorAll<HTMLElement>(focusable)).filter(usable);
  if (!(active instanceof HTMLElement) || (!controls.includes(active) && active.tabIndex !== -1) || active === document.body || !scope.contains(active)) {
    controls[0]?.focus();
    return;
  }

  const vertical = direction === 'up' || direction === 'down';
  const sign = direction === 'up' || direction === 'left' ? -1 : 1;
  const from = active.getBoundingClientRect();
  let nearest: HTMLElement | undefined;
  let best = Infinity;
  for (const control of controls) {
    if (control === active) continue;
    const to = control.getBoundingClientRect();
    const forward = sign * (vertical ? (to.top + to.bottom - from.top - from.bottom)
      : (to.left + to.right - from.left - from.right)) / 2;
    if (forward <= 1) continue;
    const across = vertical ? Math.max(0, to.left - from.right, from.left - to.right)
      : Math.max(0, to.top - from.bottom, from.top - to.bottom);
    const lateral = Math.abs(vertical ? (to.left + to.right - from.left - from.right)
      : (to.top + to.bottom - from.top - from.bottom)) / 2;
    const distance = forward + across * 4 + lateral * .5;
    if (distance < best) { best = distance; nearest = control; }
  }
  nearest?.focus();
}

function changeSelection(select: HTMLSelectElement, step: number) {
  const options = Array.from(select.options).filter(option => !option.matches(':disabled'));
  if (!options.length) return;
  const index = options.indexOf(select.selectedOptions[0]);
  select.value = options[(index + step + options.length) % options.length].value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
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

function back(fromPad: boolean) {
  const dialog = document.querySelector<HTMLDialogElement>('dialog:modal');
  if (dialog) {
    if (fromPad) dialog.close();
    return fromPad;
  }
  const target = document.querySelector<HTMLButtonElement>('button[data-controller-back]') ??
    (fromPad ? document.querySelector<HTMLButtonElement>('button[data-controller-dashboard]') : null);
  if (!target || target.disabled || target.closest('[hidden],[inert]') || !target.getClientRects().length) return false;
  target.click();
  return true;
}

export function enableControllerFocus() {
  let frame = 0;
  let confirmHeld = false;
  let backHeld = false;
  let bumperHeld = false;
  let heldDirection: Direction | null = null;
  let nextRepeat = 0;
  const hideHints = () => { document.body.classList.remove('controller-input'); };

  function poll(now: number) {
    frame = 0;
    const pad = Array.from(navigator.getGamepads()).find(p => p?.connected && p.mapping === 'standard');
    if (!pad) {
      confirmHeld = backHeld = bumperHeld = false;
      heldDirection = null;
      hideHints();
      return;
    }

    const confirm = Boolean(pad.buttons[0]?.pressed);
    const cancel = Boolean(pad.buttons[1]?.pressed);
    const bumper = pad.buttons[4]?.pressed ? 'menu' : pad.buttons[5]?.pressed ? 'screen' : null;
    const direction = padDirection(pad, heldDirection);
    const firstMove = direction !== heldDirection;
    const move = direction && (firstMove || now >= nextRepeat);
    if (document.hasFocus() && (move || (confirm && !confirmHeld) || (cancel && !backHeld) || (bumper && !bumperHeld))) {
      document.body.classList.add('controller-input');
      const padId = pad.id ?? '';
      document.body.dataset.controllerFace = /dualsense|dualshock|playstation|054c/i.test(padId) ? 'symbols'
        : /xbox|xinput|045e/i.test(padId) ? 'letters' : 'positions';
      const active = document.activeElement;
      if (cancel && !backHeld) back(true);
      else if (confirm && !confirmHeld) {
        if (active instanceof HTMLSelectElement) changeSelection(active, 1);
        else if (active instanceof HTMLElement && active.matches('button, input, a[href], summary, textarea, [role="button"]')) active.click();
        else moveFocus('down');
      } else if (bumper && !bumperHeld) {
        focusCareerArea(bumper);
      } else if (move && direction) {
        if (active instanceof HTMLSelectElement && (direction === 'left' || direction === 'right')) {
          changeSelection(active, direction === 'left' ? -1 : 1);
        } else moveFocus(direction);
        nextRepeat = now + (firstMove ? 410 : 150);
      }
    }
    confirmHeld = confirm;
    backHeld = cancel;
    bumperHeld = !!bumper;
    heldDirection = direction;
    frame = requestAnimationFrame(poll);
  }
  const start = () => { if (!frame) frame = requestAnimationFrame(poll); };
  // TV remotes report arrow keys. Native fields and scrolling tables keep their own keys.
  function arrow(event: KeyboardEvent) {
    hideHints();
    if (event.defaultPrevented || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey ||
      !(event.target instanceof HTMLElement)) return;
    if (event.key === 'Escape' && !event.repeat && !event.isComposing && !event.target.closest('select, [contenteditable]')) {
      if (back(false)) event.preventDefault();
      return;
    }
    if (event.target.closest('input, select, textarea, [contenteditable], [role="tablist"], .table-scroll')) return;
    const dir = event.key.slice(5).toLowerCase() as Direction;
    if (event.key.startsWith('Arrow') && directions.includes(dir)) {
      event.preventDefault();
      moveFocus(dir);
    }
  }
  document.addEventListener('keydown', arrow);
  document.addEventListener('pointerdown', hideHints);
  window.addEventListener('gamepadconnected', start);
  // A pad can already be connected when returning to the title screen after a reload.
  if (navigator.getGamepads) {
    try { if (Array.from(navigator.getGamepads()).some(Boolean)) start(); } catch { /* Embedded preview may disable Gamepad API. */ }
  }
  return () => {
    document.removeEventListener('keydown', arrow);
    document.removeEventListener('pointerdown', hideHints);
    window.removeEventListener('gamepadconnected', start);
    cancelAnimationFrame(frame);
  };
}
