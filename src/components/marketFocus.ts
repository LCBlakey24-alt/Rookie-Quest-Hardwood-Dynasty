// A reply replaces the button that opened it. Keep pad and keyboard users on
// that bid without opening a phone keyboard or moving a pointer user's view.
export function marketFocus(root: HTMLElement | null, selector: string) {
  const origin = document.activeElement;
  if (!root || !(document.body.classList.contains('controller-input') || origin?.matches(':focus-visible'))) return false;
  requestAnimationFrame(() => {
    if (!root.isConnected || document.querySelector('dialog:modal')
      || (document.activeElement !== document.body && document.activeElement !== origin)) return;
    const target = root.querySelector<HTMLElement>(selector);
    if (!target || !target.getClientRects().length) return;
    target.focus({ preventScroll: true });
    // Keep the terms and the focused control together, above the pad legend.
    const card = target.closest<HTMLElement>('.market-bid');
    const area = card && card.offsetHeight < window.innerHeight * .8 ? card : target;
    area.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  return true;
}
