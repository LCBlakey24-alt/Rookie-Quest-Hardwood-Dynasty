import { currencyCodes, currencyChoice, currencies, currencyFor } from '../game/currency';
import { useEffect, useState } from 'react';
import { Check, Maximize, Minimize } from 'lucide-react';
import { desktopBridge, type InterfaceScale } from '../game/gameStorage';
import { brightnessLevels, defaultPresentation, screenTints, textSizes, type PresentationPreferences, type SoundPreferences } from '../game/presentationPreferences';
import { playMenuSound } from '../audio/sound';
import { keyLabel } from '../game/keyBindings';
import { KeySettings } from './KeySettings';

type Display = 'Normal' | 'Compact' | 'Ultra' | 'TV' | 'Console';
type Focus = 'My Team' | 'League';
type Motion = 'Standard' | 'Reduced';

export type GameSettingsProps = {
  display: Display; onDisplay: (value: Display) => void;
  focus: Focus; onFocus: (value: Focus) => void;
  motion: Motion; onMotion: (value: Motion) => void;
  presentation: PresentationPreferences;
  onPresentation: (value: PresentationPreferences) => void;
};

const percent = (scale: number) => `${Math.round(scale * 100)}%`;

function Choices<T extends string>({ title, value, choices, change, label }: {
  title: string; value: T; choices: readonly T[]; change: (value: T) => void; label?: (value: T) => string;
}) {
  return <fieldset className="hd-options-row hd-options-choices">
    <legend>{title}</legend>
    <div className="hd-options-segments">
      {choices.map(choice => <button key={choice} type="button" aria-pressed={choice === value}
        onClick={() => change(choice)}>{choice === value && <Check size={14} aria-hidden="true" />}{label ? label(choice) : choice}</button>)}
    </div>
  </fieldset>;
}

const volumes = [['master', 'Overall volume'], ['music', 'Music'], ['effects', 'Menus and match effects'], ['crowd', 'Crowd']] as const;

function SoundSettings({ sound, change }: { sound: SoundPreferences; change: (value: SoundPreferences) => void }) {
  return <section className="hd-options-section">
    <h3>Sound</h3>
    <label className="hd-options-check">
      <input type="checkbox" checked={sound.on} onChange={event => change({ ...sound, on: event.target.checked })}/>
      <span>Sound</span>
    </label>
    {volumes.map(([name, title]) => <label key={name} className="hd-options-row">{title}
      <span className="hd-options-slider">
        <input type="range" min={0} max={100} step={5} value={sound[name]} disabled={!sound.on} aria-label={title}
          aria-valuetext={`${sound[name]}%`} onChange={event => {
            change({ ...sound, [name]: Number(event.target.value) });
            // Something to judge the new level by. Music and the crowd are heard as they change.
            if (name === 'effects' || name === 'master') playMenuSound('ui-confirm');
          }}/>
        <span aria-hidden="true">{sound[name]}%</span>
      </span>
    </label>)}
    <label className="hd-options-check">
      <input type="checkbox" checked={sound.matchMusic !== false} disabled={!sound.on} onChange={event=>change({...sound,matchMusic:event.target.checked})}/>
      <span>Background music during matches</span>
    </label>
    <label className="hd-options-check">
      <input type="checkbox" checked={sound.muteInBackground} onChange={event => change({ ...sound, muteInBackground: event.target.checked })}/>
      <span>Mute when another window is in front</span>
    </label>
  </section>;
}

/** The licences of the software and fonts in the game. The file also ships as plain text beside the game. */
export function LicenceNotices() {
  const [notices, setNotices] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  function open(isOpen: boolean) {
    if (!isOpen || notices) return;
    setFailed(false);
    fetch(`${import.meta.env.BASE_URL}legal/open-source-licences.txt`)
      .then(response => response.ok ? response.text() : Promise.reject(new Error(String(response.status))))
      .then(setNotices, () => setFailed(true));
  }
  return <details className="hd-options-instructions" onToggle={event => open(event.currentTarget.open)}>
    <summary>Open-source licences</summary>
    {notices ? <pre className="hd-options-licences" tabIndex={0} aria-label="Open-source licences">{notices}</pre>
      : <p role="status">{failed ? 'The licence file could not be read. Close and reopen this section to try again.' : 'Opening…'}</p>}
  </details>;
}

export function GameSettingsControls(props: GameSettingsProps) {
  const { presentation, onPresentation } = props;
  const desktop = desktopBridge();
  const [fullscreen, setFullscreen] = useState(desktop ? false : Boolean(document.fullscreenElement));
  const [fullscreenNotice, setFullscreenNotice] = useState('');
  const [folderNotice, setFolderNotice] = useState('');
  const [scale, setScale] = useState<InterfaceScale | null>(null);
  useEffect(() => {
    if (!desktop?.display.scale) return;
    let live = true;
    void desktop.display.scale().then(state => { if (live) setScale(state); });
    const stop = desktop.display.onScale?.(setScale);
    return () => { live = false; stop?.(); };
  }, [desktop]);
  useEffect(() => {
    if (desktop) {
      // The desktop window owns display mode, so F11 / Alt+Enter and this control agree.
      let live = true;
      void desktop.display.isFullscreen().then(value => { if (live) setFullscreen(value); });
      const stop = desktop.display.onChange(setFullscreen);
      return () => { live = false; stop(); };
    }
    function changed() { setFullscreen(Boolean(document.fullscreenElement)); setFullscreenNotice(''); }
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, [desktop]);
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setFullscreenNotice('Full screen is unavailable in this window. You can open the game in its own browser tab.');
    }
  }

  function reset() {
    props.onDisplay('Compact');
    props.onFocus('My Team');
    props.onMotion('Standard');
    onPresentation({ ...defaultPresentation });
  }
  return <div className="hd-options">
    <section className="hd-options-section">
      <h3>Display</h3>
      <Choices title="Interface layout" value={props.display} choices={['Normal', 'Compact', 'Ultra', 'TV', 'Console']} change={props.onDisplay} label={name => name === "Ultra" ? "Extra compact" : name === "Normal" ? "Standard" : name} />
      <p className="hd-options-help">Compact layouts show more rows. TV uses larger controls. Console preview uses tighter spacing and paged club selection.</p>
      <label className="hd-options-row">Text size
        <select value={presentation.textSize} onChange={e => onPresentation({ ...presentation,
          textSize: Number(e.target.value) as PresentationPreferences['textSize'] })}>
          {textSizes.map(size => <option key={size} value={size}>{size}%</option>)}
        </select>
      </label>
      {desktop && <>
        <Choices title="Display mode" value={fullscreen ? 'Fullscreen' : 'Windowed'} choices={['Windowed', 'Fullscreen'] as const}
          change={mode => void desktop.display.setFullscreen(mode === 'Fullscreen').then(setFullscreen)} />
        <p className="hd-options-help">F11 or Alt+Enter also switches display mode.</p>
        {scale && <>
          <label className="hd-options-row">Interface scale
            <select id="hd-interface-scale" value={String(scale.setting)} onChange={event => {
              const value = event.target.value;
              void desktop.display.setScale?.(value === 'auto' ? 'auto' : Number(value)).then(state => { if (state) setScale(state); });
            }}>
              <option value="auto">Auto{scale.setting === 'auto' ? ` (${percent(scale.applied)})` : ''}</option>
              {scale.choices.map(choice => <option key={choice} value={choice}>{percent(choice)}</option>)}
              {scale.setting !== 'auto' && !scale.choices.includes(scale.setting)
                && <option value={scale.setting}>{percent(scale.setting)} (shown at {percent(scale.applied)})</option>}
            </select>
          </label>
          <p className="hd-options-help">Auto keeps the 1080p layout and enlarges it on bigger screens, so text does not shrink at 1440p or 4K.
            {' '}This window has room for up to {percent(scale.max)}.</p>
        </>}
      </>}
      {!desktop && document.fullscreenEnabled && <div className="hd-options-row">
        <span>Window</span>
        <button className="hd-options-window" type="button" onClick={() => void toggleFullscreen()}>
          {fullscreen ? <Minimize size={16} aria-hidden="true" /> : <Maximize size={16} aria-hidden="true" />}
          {fullscreen ? 'Exit full screen' : 'Enter full screen'}
        </button>
      </div>}
      {fullscreenNotice && <p role="status">{fullscreenNotice}</p>}
    </section>
    <SoundSettings sound={presentation.sound} change={sound => onPresentation({ ...presentation, sound })} />
    <section className="hd-options-section">
      <h3>Finances</h3>
      <label className="hd-options-row">Currency
        <select aria-label="Currency" value={presentation.currency}
          onChange={event => onPresentation({ ...presentation, currency: currencyChoice(event.target.value) })}>
          <option value="league">Automatic</option>
          {currencyCodes.map(code => <option key={code} value={code}>{code} · {currencies[code][0]}</option>)}
        </select>
      </label>
      <p className="hd-options-help" aria-live="polite">{presentation.currency === 'league'
        ? 'Use each league’s currency, or choose one to compare clubs worldwide.'
        : presentation.currency === 'GBP' ? 'All amounts are shown in British pounds.'
        : 'At the fixed game rate, £100 equals ' + currencyFor(presentation.currency).exact(100) + '.'}
        {' '}Applies to all careers on this device. Changing currency keeps budgets and contracts intact.</p>
    </section>
    <section className="hd-options-section">
      <h3>Accessibility</h3>
      <label className="hd-options-row">Brightness
        <select value={presentation.brightness} onChange={e => onPresentation({ ...presentation,
          brightness: Number(e.target.value) as PresentationPreferences['brightness'] })}>
          {brightnessLevels.map(level => <option key={level} value={level}>{level}%</option>)}
        </select>
      </label>
      <Choices title="Screen tint" value={presentation.tint} choices={screenTints}
        change={tint => onPresentation({ ...presentation, tint })} />
      <label className="hd-options-check">
        <input type="checkbox" checked={presentation.highContrast}
          onChange={e => onPresentation({ ...presentation, highContrast: e.target.checked })}/>
        <span>High contrast</span>
      </label>
      <Choices title="Motion" value={props.motion} choices={['Standard', 'Reduced']} change={props.onMotion} />
    </section>
    <section className="hd-options-section">
      <h3>Game preferences</h3>
      <Choices title="Default information view" value={props.focus} choices={['My Team', 'League']} change={props.onFocus} />
      <label className="hd-options-check">
        <input type="checkbox" checked={presentation.playIntro}
          onChange={e => onPresentation({ ...presentation, playIntro: e.target.checked })}/>
        <span>Play opening sequence on launch</span>
      </label>
      <label className="hd-options-row"><span>Title practice backdrop</span>
        <select aria-label="Title practice backdrop" value={presentation.practiceBackground ?? 'Auto'}
          onChange={e => onPresentation({ ...presentation, practiceBackground: e.target.value === '3D' ? '3D' : e.target.value === 'Static' ? 'Static' : 'Auto' })}>
          <option>Auto</option><option>3D</option><option>Static</option>
        </select>
      </label>
      <p className="hd-options-help">Auto animates the saved club on capable graphics devices. Reduced motion and unavailable 3D use a still arena.</p>
      <div className="hd-options-row"><span>Interface language</span><strong lang="en-GB">English (UK)</strong></div>
    </section>
    <KeySettings keys={presentation.keys} change={keys => onPresentation({ ...presentation, keys })} />
    {desktop && <section className="hd-options-section">
      <h3>Save files</h3>
      <p className="hd-options-help">Careers are saved as files on this PC and stay there when the game closes. The previous version of each file is kept beside it.</p>
      <div className="hd-options-row"><span>Location</span><code className="hd-options-path">{desktop.info().savesPath}</code></div>
      <div className="hd-options-row"><span>Back up or share</span>
        <button className="hd-options-window" type="button" onClick={() => void desktop.openSavesFolder().then(problem => setFolderNotice(problem))}>Open save folder</button>
      </div>
      {folderNotice && <p role="status">{folderNotice}</p>}
    </section>}
    <details className="hd-options-instructions">
      <summary>Keyboard and controller</summary>
      <p>Use Tab, the D-pad or the left stick to move focus. Enter or the bottom face button selects a control. On a dropdown or number field, the bottom face button opens it, the D-pad changes the value (in a number field, up and down make larger steps), the bottom face button keeps it and the right face button puts the old value back. On a text field, the bottom face button opens an on-screen keyboard. Escape or the right face button closes a dialog or goes back in setup. In a player profile, Back returns to the roster. From the main career screens, the right face button returns to the dashboard.</p>
      <p>Keyboard shortcuts: {keyLabel(presentation.keys.previousPage)} and {keyLabel(presentation.keys.nextPage)} open the previous and next page. {keyLabel(presentation.keys.mainAction)} jumps to the day's main action, and plays or pauses a live match. {keyLabel(presentation.keys.settings)} opens Settings and {keyLabel(presentation.keys.phone)} opens the phone. Space only acts as a shortcut when nothing else is selected. Arrow keys move between controls and Escape goes back. Shortcuts are off while you type in a field.</p>
      <p>In the front office, use the left shoulder button to focus the navigation menu and the right shoulder button to reach the actions on the current screen. The triggers open the previous or next page, the top face button jumps to the day's main action (Advance One Day or Go to match day), the Menu button opens Settings, and the right stick scrolls long pages. Button prompts appear at the bottom of the screen while a controller is in use.</p>
    </details>
    <LicenceNotices />
    <button type="button" className="hd-options-reset" onClick={reset}>Restore default preferences</button>
  </div>;
}
