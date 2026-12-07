import { useRef } from 'react';
import { Settings } from 'lucide-react';

type Display = 'Normal' | 'Compact' | 'Ultra' | 'TV';
type Focus = 'My Team' | 'League';
type Motion = 'Standard' | 'Reduced';

function Choices<T extends string>({ title, value, choices, change }: {
  title: string; value: T; choices: readonly T[]; change: (value: T) => void;
}) {
  return <fieldset className="gm-settings-group">
    <legend>{title}</legend>
    <div className="option-row">
      {choices.map((choice) => <button key={choice} type="button" aria-pressed={choice === value}
        className={choice === value ? 'option-button active' : 'option-button'} onClick={() => change(choice)}>{choice}</button>)}
    </div>
  </fieldset>;
}

export function GMDashboardSettings({ display, focus, motion, onDisplay, onFocus, onMotion }: {
  display: Display; focus: Focus; motion: Motion;
  onDisplay: (value: Display) => void; onFocus: (value: Focus) => void; onMotion: (value: Motion) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={trigger} className="nav-item gm-settings-trigger" type="button" aria-label="Settings" aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}>
      <Settings size={16} aria-hidden="true" /><span className="nav-label">Settings</span>
    </button>
    <dialog ref={dialog} className="gm-settings-dialog" aria-labelledby="gm-settings-title" onClose={() => trigger.current?.focus()}>
      <h2 id="gm-settings-title">Settings</h2>
      <Choices title="Display" value={display} change={onDisplay} choices={['Normal', 'Compact', 'Ultra', 'TV']} />
      <Choices title="Focus" value={focus} change={onFocus} choices={['My Team', 'League']} />
      <p className="muted">Controller: D-pad to move, A to select, B to close a panel. On a list, left and right change the selection.</p>
      <Choices title="Motion" value={motion} change={onMotion} choices={['Standard', 'Reduced']} />
      <button type="button" className="primary-action" onClick={() => dialog.current?.close()}>Done</button>
    </dialog>
  </>;
}
