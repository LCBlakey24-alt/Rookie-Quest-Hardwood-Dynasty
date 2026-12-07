type Direction = 'up' | 'down' | 'left' | 'right';
const focusable = 'a[href], button, input, select, textarea, summary, [tabindex]';

function moveFocus(direction: Direction) {
  const active = document.activeElement;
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
  const controls = Array.from(scope.querySelectorAll<HTMLElement>(focusable)).filter(el =>
    el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert],[hidden]') &&
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible');
  if (!(active instanceof HTMLElement) || !controls.includes(active)) {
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

export function enableControllerFocus() {
  const directions: Direction[] = ['up', 'down', 'left', 'right'];
  let frame = 0;
  let previous = new Set<number>();
  const reset = () => { previous.clear(); document.body.classList.remove('controller-input'); };
  function poll() {
    frame = 0;
    const pad = Array.from(navigator.getGamepads()).find(p => p?.connected && p.mapping === 'standard');
    if (!pad) { reset(); return; }
    const pressed = new Set([0, 1, 12, 13, 14, 15].filter(i => pad.buttons[i]?.pressed));
    if (document.hasFocus()) for (const index of pressed) {
      if (previous.has(index)) continue;
      document.body.classList.add('controller-input');
      const active = document.activeElement;
      if (index >= 12) {
        if (active instanceof HTMLSelectElement && index >= 14) changeSelection(active, index === 14 ? -1 : 1);
        else moveFocus(directions[index - 12]);
      } else if (index === 1) {
        document.querySelector<HTMLDialogElement>('dialog:modal')?.close();
      } else if (active instanceof HTMLSelectElement) changeSelection(active, 1);
      else if (active instanceof HTMLElement && active.matches(focusable)) active.click();
      else moveFocus('down');
    }
    previous = pressed;
    frame = requestAnimationFrame(poll);
  }
  const start = () => { if (!frame) frame = requestAnimationFrame(poll); };
  // TV remotes report arrow keys. Native fields and scrolling tables keep their own keys.
  function arrow(event: KeyboardEvent) {
    if (event.defaultPrevented || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey ||
      !(event.target instanceof HTMLElement) || event.target.closest('input, select, textarea, [contenteditable], [role="tablist"], .table-scroll')) return;
    const dir = event.key.slice(5).toLowerCase() as Direction;
    if (event.key.startsWith('Arrow') && directions.includes(dir)) {
      event.preventDefault();
      moveFocus(dir);
    }
  }
  document.addEventListener('keydown', arrow);
  document.addEventListener('pointerdown', reset);
  window.addEventListener('gamepadconnected', start);
  // A pad can already be connected when returning to the title screen after a reload.
  if (navigator.getGamepads) {
    try { if (Array.from(navigator.getGamepads()).some(Boolean)) start(); } catch { /* Embedded preview may disable Gamepad API. */ }
  }
  return () => {
    document.removeEventListener('keydown', arrow);
    document.removeEventListener('pointerdown', reset);
    window.removeEventListener('gamepadconnected', start);
    cancelAnimationFrame(frame);
  };
}
