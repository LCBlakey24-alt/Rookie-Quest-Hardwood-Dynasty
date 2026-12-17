import { useRef } from 'react';
import { Settings } from 'lucide-react';
import { GameSettingsControls, type GameSettingsProps } from './GameSettingsControls';
import { desktopBridge } from '../game/gameStorage';

type CareerSave = { savedAt: string | null; onExport: () => void; onLoad: () => void };

export function GMDashboardSettings({ save, ...props }: GameSettingsProps & { save?: CareerSave }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className="nav-item gm-settings-trigger" type="button" aria-label="Settings" aria-haspopup="dialog" data-controller-menu
      onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        dialog.current?.showModal();
      }}>
      <Settings size={16} aria-hidden="true" /><span className="nav-label">Settings</span>
    </button>
    <dialog ref={dialog} className="gm-settings-dialog" aria-labelledby="gm-settings-title">
      <header className="hd-settings-heading">
        <h2 id="gm-settings-title">Settings</h2>
        <button type="button" className="primary-action" onClick={() => dialog.current?.close()}>Done</button>
      </header>
      <GameSettingsControls {...props} />
      {save && <section className="gm-settings-save" aria-labelledby="gm-settings-save-title">
        <h3 id="gm-settings-save-title">Career save</h3>
        <p className="muted">Auto-saves {desktopBridge() ? 'to this PC' : 'in this browser'}. {save.savedAt
          ? `Last saved ${new Date(save.savedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.` : 'No saved season yet.'}</p>
        <div className="option-row">
          <button type="button" className="option-button" onClick={save.onExport}>Export Save</button>
          <button type="button" className="option-button" onClick={() => { dialog.current?.close(); save.onLoad(); }}>Load or import a save</button>
        </div>
      </section>}
    </dialog>
  </>;
}
