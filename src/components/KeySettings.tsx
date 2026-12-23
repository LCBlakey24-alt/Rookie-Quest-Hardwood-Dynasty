import { useEffect, useState } from 'react';
import { assignKey, keyActions, keyLabel, keyName, keyRefusal, standardKeys, type KeyAction, type KeyBindings } from '../game/keyBindings';

export function KeySettings({ keys, change }: { keys: KeyBindings; change: (keys: KeyBindings) => void }) {
  const [listening, setListening] = useState<KeyAction | null>(null);
  const [notice, setNotice] = useState('');
  const label = (id: KeyAction) => keyActions.find(action => action.id === id)!.label;
  useEffect(() => {
    if (!listening) return;
    // Ahead of every other listener, so the pressed key does nothing but answer the question.
    const pressed = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat || event.isComposing || ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'].includes(event.key)) return;
      if (event.key === 'Escape') { setNotice('Nothing changed.'); setListening(null); return; }
      if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) { setNotice('Press one key on its own.'); return; }
      const key = keyName(event.key);
      const refusal = keyRefusal(key);
      if (refusal) { setNotice(refusal); return; }
      const next = assignKey(keys, listening, key);
      change(next.bindings);
      setNotice(`${label(listening)}: ${keyLabel(key)}.${next.swapped ? ` ${label(next.swapped)} moved to ${keyLabel(next.bindings[next.swapped])}.` : ''}`);
      setListening(null);
    };
    window.addEventListener('keydown', pressed, true);
    return () => window.removeEventListener('keydown', pressed, true);
  }, [listening, keys, change]);
  return <section className="hd-options-section">
    <h3>Keyboard shortcuts</h3>
    {keyActions.map(({ id, label: title }) => <div key={id} className="hd-options-row"><span id={`hd-key-${id}`}>{title}</span>
      <button type="button" className="hd-options-key" data-listening={listening === id || undefined}
        aria-labelledby={`hd-key-${id} hd-key-${id}-value`} onBlur={() => setListening(current => current === id ? null : current)}
        onClick={() => { setNotice(''); setListening(current => current === id ? null : id); }}>
        <span id={`hd-key-${id}-value`}>{listening === id ? 'Press a key…' : keyLabel(keys[id])}</span>
      </button>
    </div>)}
    <p className="hd-options-help">Select a shortcut, then press its new key. Escape keeps the old one. Tab, Enter, Escape and the arrow keys always work the same way.</p>
    <p className="hd-options-help" role="status" aria-label="Keyboard shortcuts">{notice}</p>
    <button type="button" className="hd-options-reset" onClick={() => { change({ ...standardKeys }); setNotice('The standard keys are back.'); }}>Use the standard keys</button>
  </section>;
}
