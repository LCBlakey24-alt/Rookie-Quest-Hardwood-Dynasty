import { DynastyBrand } from './DynastyBrand';
import { ArrowUpRight, FolderOpen, Settings2, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { decodeLocalSeasonSave, readCareerSlot, type LocalSeasonSave } from '../game/localSave';

export type TitlePage = 'title' | 'load' | 'settings' | 'new';
const displays = ['Normal', 'Compact', 'Ultra', 'TV'] as const;
type Display = typeof displays[number];
type Motion = 'Standard' | 'Reduced';
type Focus = 'My Team' | 'League';

type LandingProps = {
  initialPage: TitlePage;
  current: { club: string; season: number; phase: string; savedAt: string | null; warning?: string } | null;
  teamName: (save: LocalSeasonSave) => string;
  onContinue: () => void;
  onNewCareer: () => void;
  onLoad: (save: LocalSeasonSave, source: 'current' | 'backup' | 'file') => string | undefined;
  onExport: () => void;
  display: Display; onDisplay: (selection: Display) => void;
  motion: Motion; onMotion: (selection: Motion) => void;
  focus: Focus; onFocus: (selection: Focus) => void;
};

function dateLabel(date: string | null) {
  if (!date) return 'Not saved yet';
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? 'Save time unavailable' : `Saved ${parsed.toLocaleString()}`;
}

function slotLabel(save: LocalSeasonSave) {
  return `Season ${save.currentSeason} · ${save.pendingMatch ? 'Paused match' : save.careerPhase}`;
}

export function LandingScreen(props: LandingProps) {
  const [page, setPage] = useState<TitlePage>(props.initialPage);
  const [slots] = useState(() => ({ current: readCareerSlot('current'), backup: readCareerSlot('backup') }));
  const [preview, setPreview] = useState<{ save: LocalSeasonSave; source: 'current' | 'backup' | 'file' } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const request = useRef(0);
  const focus = useRef<HTMLElement>(null);
  const path = preview ? 'preview' : page;
  const occupied = !!props.current || slots.current.state === 'ready' || slots.current.state === 'invalid';
  useEffect(() => {
    focus.current?.focus({ preventScroll: true });
  }, [path]);

  function navigate(to: TitlePage) {
    request.current++;
    setReading(false);
    setNotice(null);
    setPreview(null);
    setPage(to);
  }

  async function previewFile(file: File) {
    const generation = ++request.current;
    setNotice(null);
    setReading(true);
    try {
      const save = file.size <= 32 * 1024 * 1024 ? decodeLocalSeasonSave(await file.text()) : null;
      if (request.current !== generation) return;
      if (!save) {
        setNotice('This file could not be read as a Hardwood Dynasty save. Nothing was replaced.');
        return;
      }
      setPreview({ save, source: 'file' });
    } catch {
      if (request.current === generation) setNotice('Could not read the file. Nothing was replaced.');
    } finally {
      if (request.current === generation) setReading(false);
    }
  }

  return (
    <main className={`landing-screen gm-title-screen gm-title-${page}`}>
      <div className="title-arena" aria-hidden="true"><div className="arena-court"><div className="court-circle" /><div className="court-key court-key-left" /><div className="court-key court-key-right" /></div><span className="arena-word">DYNASTY</span></div>
      <div className="title-topline"><span>ROOKIE QUEST GAMES</span><span>BASKETBALL MANAGEMENT · BUILD 0.1</span></div>
      <div className="gm-title-frame">
        <header className="gm-title-brand">
          <p className="eyebrow">THE GAME IS YOURS TO BUILD</p>
          <h1 aria-label="Hardwood Dynasty"><DynastyBrand /></h1>
          <p>Build a contender. Leave a legacy.</p>
        </header>
        {page === 'title' && (
          <section className="gm-title-menu" aria-label="Main menu">
            {props.current && <>
              <button ref={(node) => { focus.current = node; }} className="gm-menu-button gm-menu-primary" onClick={props.onContinue}><span>Continue career</span><Play size={19} aria-hidden="true" /></button>
              <div className="gm-menu-career">
                <strong>{props.current.club}</strong>
                <p>Season {props.current.season} · {props.current.phase} · {dateLabel(props.current.savedAt)}</p>
                {props.current.warning && <p role="status">{props.current.warning}</p>}
              </div>
            </>}
            <button ref={!props.current ? (node) => { focus.current = node; } : undefined}
              className={`gm-menu-button${props.current ? '' : ' gm-menu-primary'}`}
              onClick={() => occupied ? navigate('new') : props.onNewCareer()}><span>New GM Career</span><ArrowUpRight size={21} aria-hidden="true" /></button>
            <button className="gm-menu-button" onClick={() => navigate('load')}><span>Load Game</span><FolderOpen size={19} aria-hidden="true" /></button>
            <button className="gm-menu-button" onClick={() => navigate('settings')}><span>Settings</span><Settings2 size={19} aria-hidden="true" /></button>
          </section>
        )}
        {page === 'new' && (
          <section className="gm-menu-pane" aria-labelledby="new-career-choice">
            <h2 ref={(node) => { focus.current = node; }} tabIndex={-1} id="new-career-choice">Start a new GM career?</h2>
            <p>Hardwood Dynasty has one active local career. The old career stays untouched while you browse clubs. Accepting a new job replaces the active save.</p>
            <p>Export the current career first if you want a copy you can return to later. The rolling backup is not a permanent slot.</p>
            <div className="gm-menu-actions">
              {props.current && <button className="gm-menu-button" onClick={() => { props.onExport(); setNotice('Export requested. Check your downloads before replacing a career.'); }}>Export current career</button>}
              <button className="gm-menu-button" onClick={props.onNewCareer}>Choose a club</button>
              <button className="gm-menu-button" onClick={() => navigate('title')}>Back to main menu</button>
            </div>
          </section>
        )}
        {page === 'load' && (
          <section className="gm-menu-pane" aria-labelledby="load-career-heading">
            <h2 ref={!preview ? (node) => { focus.current = node; } : undefined} id="load-career-heading" tabIndex={-1}>Load Game</h2>
            {!preview ? <>
              {(['current', 'backup'] as const).map((slot) => {
                const entry = slots[slot];
                return <section key={slot} className="gm-menu-slot">
                  <h3>{slot === 'current' ? 'Current save' : 'Rolling backup'}</h3>
                  {entry.state === 'ready' ? <>
                    <strong>{props.teamName(entry.save)}</strong>
                    <p>{slotLabel(entry.save)} · {dateLabel(entry.save.savedAt)}</p>
                    <button className="gm-menu-button" onClick={() => { setNotice(null); setPreview({ save: entry.save, source: slot }); }}>
                      {slot === 'current' ? 'Open current save' : 'Preview backup'}
                    </button>
                  </> : <p>{entry.state === 'invalid' ? 'This save could not be read.' : entry.state === 'unavailable' ? 'Browser storage is unavailable.' : 'No save found.'}</p>}
                </section>;
              })}
              <label className="gm-menu-import">Import a save file
                <input type="file" accept=".json,application/json" disabled={reading} onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void previewFile(file);
                }} />
              </label>
              {reading && <p role="status">Reading save file…</p>}
              <button className="gm-menu-button" onClick={() => navigate('title')}>Back to main menu</button>
            </> : <section className="gm-menu-slot">
              <h3 ref={(node) => { focus.current = node; }} tabIndex={-1}>
                {preview.source === 'backup' ? 'Restore backup?' : preview.source === 'file' ? 'Import this career?' : 'Open saved career?'}
              </h3>
              <strong>{props.teamName(preview.save)}</strong>
              <p>{slotLabel(preview.save)} · {dateLabel(preview.save.savedAt)}</p>
              <p>{preview.source === 'current'
                ? 'This opens the stored career. Export first to keep any progress that has not saved.'
                : 'This replaces the active save. The previously readable save becomes the rolling backup. Export it first to keep a permanent copy.'}</p>
              <div className="gm-menu-actions">
                {props.current && <button className="gm-menu-button" onClick={() => { props.onExport(); setNotice('Export requested. Check your downloads.'); }}>Export current career</button>}
                <button className="gm-menu-button gm-menu-primary" onClick={() => setNotice(props.onLoad(preview.save, preview.source) ?? null)}>
                  {preview.source === 'backup' ? 'Restore and continue' : preview.source === 'file' ? 'Import and continue' : 'Load and continue'}
                </button>
                <button className="gm-menu-button" onClick={() => navigate('load')}>Cancel</button>
              </div>
            </section>}
          </section>
        )}
        {page === 'settings' && (
          <section className="gm-menu-pane" aria-labelledby="menu-settings-heading">
            <h2 ref={(node) => { focus.current = node; }} tabIndex={-1} id="menu-settings-heading">Settings</h2>
            <label>Display layout <select value={props.display} onChange={(event) => props.onDisplay(event.target.value as Display)}>
              {displays.map((display) => <option key={display}>{display}</option>)}
            </select></label>
            <p>TV uses larger text and controls. Normal, Compact and Ultra change the density of the game screens.</p>
            <label>Motion <select value={props.motion} onChange={(event) => props.onMotion(event.target.value as Motion)}>
              <option>Standard</option><option>Reduced</option>
            </select></label>
            <label>Default focus <select value={props.focus} onChange={(event) => props.onFocus(event.target.value as Focus)}>
              <option>My Team</option><option>League</option>
            </select></label>
            <p>Preferences are saved on this browser. Changing them does not start or replace a career.</p>
            <button className="gm-menu-button" onClick={() => navigate('title')}>Back to main menu</button>
          </section>
        )}
        {notice && <p className="gm-menu-notice" role="status">{notice}</p>}
      </div>
      {page === 'title' && <aside className="title-story"><span className="title-story-index">01 / THE FRONT OFFICE</span><h2>A club.<br />A vision.<br /><em>Your dynasty.</em></h2><p>Scout the talent. Shape the system.<br />Make every possession matter.</p><div className="title-story-rule" /><span>12 CLUBS · ONE CHAMPIONSHIP</span></aside>}
      <footer className="title-footer"><span>HARDWOOD DYNASTY</span><span>LOCAL CAREER · AUTO-SAVE</span><span>GM EDITION / EARLY DEVELOPMENT</span></footer>
    </main>
  );
}
