import { useRef } from 'react';
import { Settings } from 'lucide-react';
import { GameSettingsControls, type GameSettingsProps } from './GameSettingsControls';

export function GMDashboardSettings(props: GameSettingsProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={trigger} className="nav-item gm-settings-trigger" type="button" aria-label="Settings" aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}>
      <Settings size={16} aria-hidden="true" /><span className="nav-label">Settings</span>
    </button>
    <dialog ref={dialog} className="gm-settings-dialog" aria-labelledby="gm-settings-title" onClose={() => trigger.current?.focus()}>
      <header className="hd-settings-heading">
        <h2 id="gm-settings-title">Settings</h2>
        <button type="button" className="primary-action" onClick={() => dialog.current?.close()}>Done</button>
      </header>
      <GameSettingsControls {...props} />
    </dialog>
  </>;
}
