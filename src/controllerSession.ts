/** Browser/desktop controller ownership. Platform suspend and native user binding
 * require the real console SDK; this logic only hardens standard-mapped pads. */
export interface ControllerSessionSample {
  pad: Gamepad | null;
  lost: boolean;
}

/** Only controls that this game reads; exclude trigger analogue noise and stick drift. */
function hasInput(pad: Gamepad, threshold = .55) {
  return [0, 1, 2, 3, 4, 5, 6, 7, 9, 12, 13, 14, 15].some(i => pad.buttons[i]?.pressed) ||
    Math.abs(pad.axes[0] ?? 0) >= threshold || Math.abs(pad.axes[1] ?? 0) >= threshold || Math.abs(pad.axes[3] ?? 0) >= .25;
}

export function createControllerSession() {
  let owner: string | null = null;
  let ready = new Set<string>();
  let lost = false;
  let focusedBefore = true;
  const padKey = (pad: Gamepad, slot: number) => `${pad.index ?? slot}:${pad.id}`;

  return {
    /** Native browser blur can occur between animation frames. Disarm without losing the owner. */
    blur() { ready.clear(); focusedBefore = false; },
    /** Explicit disconnect events prevent an immediate reconnect in the same slot from inheriting held edges. */
    disconnect(pad: Gamepad) {
      if (typeof pad.index !== 'number') return;
      const key = padKey(pad, pad.index);
      ready.delete(key);
      if (owner === key) {
        owner = null;
        ready.clear();
        lost = true;
      }
    },
    sample(pads: readonly (Gamepad | null)[], focused: boolean): ControllerSessionSample {
      const candidates = pads.flatMap((pad, slot) => pad?.connected && pad.mapping === 'standard'
        ? [{ pad, key: padKey(pad, slot) }] : []);
      let ownerPad = candidates.find(candidate => candidate.key === owner);
      const ownerLost = lost || (owner !== null && !ownerPad);
      lost = false;
      if (ownerLost) {
        owner = null;
        ownerPad = undefined;
        ready.clear();
      }
      if (!focused) {
        ready.clear();
        focusedBefore = false;
        return { pad: null, lost: ownerLost };
      }
      // After a lost owner or window focus, every pad must pass through neutral.
      // An idle replacement can be armed immediately but cannot act until a new press.
      if (!focusedBefore) ready.clear();
      focusedBefore = true;
      ready = new Set([...ready].filter(key => candidates.some(candidate => candidate.key === key)));
      for (const candidate of candidates) {
        if (!hasInput(candidate.pad, .35)) ready.add(candidate.key);
      }
      if (ownerLost) return { pad: null, lost: true };
      if (ownerPad) return { pad: ready.has(ownerPad.key) ? ownerPad.pad : null, lost: false };
      const next = candidates.find(candidate => ready.has(candidate.key) && hasInput(candidate.pad));
      if (!next) return { pad: null, lost: false };
      owner = next.key;
      return { pad: next.pad, lost: false };
    },
  };
}
