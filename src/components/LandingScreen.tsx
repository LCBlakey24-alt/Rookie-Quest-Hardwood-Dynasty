import { useEffect, useRef, useState } from 'react';
import { decodeLocalSeasonSave, readCareerSlot, type LocalSeasonSave } from '../game/localSave';
import { careerName, deleteNamedCareer, listNamedCareers, namedSaveError, readNamedBackup, readNamedCareer, renameNamedCareer, type CareerCard } from '../game/namedSaves';

import { clubThemeProperties } from '../game/clubTheme';
import { TeamLogo } from './TeamLogo';
import type { Team } from '../types/basketball';

export type TitlePage = 'title' | 'load' | 'settings' | 'playtest';
declare const __HARDWOOD_BUILD__: string;
const displays = ['Normal', 'Compact', 'Ultra', 'TV'] as const;
type Display = typeof displays[number];
type Motion = 'Standard' | 'Reduced';
type Focus = 'My Team' | 'League';

type LandingProps = {
  initialPage: TitlePage;
  current: { team: Team; season: number; phase: string; savedAt: string | null; saving?: boolean; warning?: string } | null;
  activeName: string | null;
  activeId?: string;
  storageNotice?: string;
  teamName: (save: Pick<LocalSeasonSave, 'selectedTeamId' | 'selectedTeamState'>) => string;
  onContinue: () => void;
  onNewCareer: () => void;
  onLoad: (save: LocalSeasonSave, name: string | null) => Promise<void>;
  onOpenNamed: (id: string) => Promise<void>;
  onCopyCurrent: (name: string) => Promise<void>;
  onActiveRename: (name: string) => void;
  onExport: (save?: LocalSeasonSave) => void;
  display: Display; onDisplay: (selection: Display) => void;
  motion: Motion; onMotion: (selection: Motion) => void;
  focus: Focus; onFocus: (selection: Focus) => void;
};

type Choice =
  | { kind: 'file' | 'backup' | 'legacy'; save: LocalSeasonSave }
  | { kind: 'copy' }
  | { kind: 'rename' | 'delete'; card: CareerCard };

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
  const [legacy] = useState(() => ({ current: readCareerSlot('current'), backup: readCareerSlot('backup') }));
  const [cards, setCards] = useState<CareerCard[] | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const focus = useRef<HTMLElement>(null);
  const feedbackField = useRef<HTMLTextAreaElement>(null);
  const feedbackTemplate = `Hardwood Dynasty browser playtest\nBuild: ${__HARDWOOD_BUILD__}\n\nWhat were you trying to do?\n\nWhat happened?\n\nWhat did you expect to happen?\n\nBrowser and device (optional):\n`;
  const [feedback, setFeedback] = useState(feedbackTemplate);
  const path = choice?.kind ?? page;

  useEffect(() => { focus.current?.focus({ preventScroll: true }); }, [path]);
  useEffect(() => {
    if (page !== 'load') return;
    let live = true;
    void listNamedCareers().then(
      (records) => { if (live) setCards(records); },
      (error) => { if (live) { setCards([]); setListError(namedSaveError(error)); } },
    );
    return () => { live = false; };
  }, [page]);

  function navigate(to: TitlePage) {
    setNotice(null);
    setChoice(null);
    setPage(to);
  }

  async function copyFeedback() {
    try {
      await navigator.clipboard.writeText(feedback);
      setNotice('Feedback copied. Nothing was sent.');
    } catch {
      feedbackField.current?.focus();
      feedbackField.current?.select();
      setNotice('Automatic copy is unavailable. Copy the selected text using your keyboard or browser.');
    }
  }

  function pick(selection: Choice, suggestedName = '') {
    setChoice(selection);
    setName(suggestedName);
    setNotice(null);
  }

  async function act(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setNotice(null);
    try { await work(); } catch (error) { setNotice(namedSaveError(error)); }
    finally { locked.current = false; setBusy(false); }
  }

  async function previewFile(file: File) {
    await act(async () => {
      const save = file.size <= 32 * 1024 * 1024 ? decodeLocalSeasonSave(await file.text()) : null;
      if (!save) throw new Error('This file could not be read as a Hardwood Dynasty save. Nothing was changed.');
      pick({ kind: 'file', save }, props.teamName(save));
    });
  }

  async function confirm() {
    await act(async () => {
      if (!choice) return;
      switch (choice.kind) {
        case 'legacy': await props.onLoad(choice.save, null); break;
        case 'backup':
        case 'file': await props.onLoad(choice.save, name); break;
        case 'copy': await props.onCopyCurrent(name); break;
        case 'rename': {
          const nextName = careerName(name, choice.card.name);
          await renameNamedCareer(choice.card.id, nextName);
          if (choice.card.id === props.activeId) props.onActiveRename(nextName);
          setCards((items) => items?.map((item) => item.id === choice.card.id ? { ...item, name: nextName } : item) ?? null);
          setChoice(null);
          break;
        }
        case 'delete':
          await deleteNamedCareer(choice.card.id);
          setCards((items) => items?.filter((item) => item.id !== choice.card.id) ?? null);
          setChoice(null);
          break;
      }
    });
  }

  return (
    <main className="landing-screen gm-title-screen">
      <div className="gm-title-frame" style={props.current ? clubThemeProperties(props.current.team) : undefined}>
        <header className="gm-title-brand">
          <p className="eyebrow">Rookie Quest Games</p>
          <h1>Hardwood Dynasty</h1>
        </header>
        {page === 'title' && (
          <section className="gm-title-menu" aria-label="Main menu">
            {props.current && <>
              <button ref={(node) => { focus.current = node; }} className="gm-menu-button gm-menu-primary" onClick={props.onContinue}>Continue</button>
              <div className="gm-menu-career">
                <TeamLogo teamId={props.current.team.id} teamName={props.current.team.name}
                  logoSrc={props.current.team.miniLogoUrl ?? props.current.team.logoUrl} size={32} variant="mono" decorative />
                <div>
                  <strong className="gm-menu-club">{props.current.team.name}</strong>
                  {props.activeName && props.activeName !== props.current.team.name && <p>{props.activeName}</p>}
                  <p>Season {props.current.season} · {props.current.phase} · {dateLabel(props.current.savedAt)}</p>
                  {props.current.saving && <p role="status">Saving career…</p>}
                  {props.current.warning && <p role="status">{props.current.warning}</p>}
                </div>
              </div>
            </>}
            <button ref={!props.current ? (node) => { focus.current = node; } : undefined}
              className={`gm-menu-button${props.current ? '' : ' gm-menu-primary'}`}
              onClick={props.onNewCareer}>New GM Career</button>
            <button className="gm-menu-button" onClick={() => navigate('load')}>Load Game</button>
            <button className="gm-menu-button" onClick={() => navigate('settings')}>Settings</button>
            <button className="gm-menu-button" onClick={() => navigate('playtest')}>Playtest &amp; feedback</button>
          </section>
        )}
        {page === 'load' && (
          <section className="gm-menu-pane" aria-labelledby="load-career-heading" aria-busy={busy}>
            <h2 ref={!choice ? (node) => { focus.current = node; } : undefined} id="load-career-heading" tabIndex={-1}>Load Game</h2>
            {props.current?.warning && <p role="status">{props.current.warning} <button className="gm-menu-button" onClick={() => props.onExport()}>Export current session</button></p>}
            {!choice ? <>
              <p>Careers are kept in this browser. Export a file to take a career to another device or keep a separate backup.</p>
              {listError && <p role="status">{listError}</p>}
              {!cards && <p role="status">Looking for named careers…</p>}
              {cards?.length === 0 && !listError && <p>No named careers yet.</p>}
              {cards?.map((card) => (
                <section key={card.id} className="gm-menu-slot">
                  <h3>{card.name}{card.id === props.activeId && <small> · Current</small>}</h3>
                  <p>{card.club === card.teamId ? props.teamName({ selectedTeamId: card.teamId, selectedTeamState: null }) : card.club} · Season {card.season} · {card.phase} · {dateLabel(card.savedAt)}</p>
                  <div className="gm-menu-actions">
                    <button className="gm-menu-button gm-menu-primary" disabled={busy} aria-label={`Open ${card.name}`} onClick={() => {
                      if (card.id === props.activeId) props.onContinue(); else void act(() => props.onOpenNamed(card.id));
                    }}>Open</button>
                    <button className="gm-menu-button" disabled={busy} aria-label={`Rename ${card.name}`} onClick={() => pick({ kind: 'rename', card }, card.name)}>Rename</button>
                    <button className="gm-menu-button" disabled={busy} aria-label={`Export ${card.name}`} onClick={() => void act(async () => {
                      if (card.id === props.activeId) props.onExport();
                      else props.onExport((await readNamedCareer(card.id)).save);
                      setNotice('Export requested. Check your downloads.');
                    })}>Export</button>
                    {card.backupAt && <button className="gm-menu-button" disabled={busy} aria-label={`Recover previous checkpoint for ${card.name}`}
                      onClick={() => void act(async () => {
                        const checkpoint = await readNamedBackup(card.id);
                        pick({ kind: 'backup', save: checkpoint.save }, careerName(`${checkpoint.name.slice(0, 48)} (Recovered)`, 'Recovered career'));
                      })}>Recover</button>}
                    {card.id !== props.activeId && <button className="gm-menu-button" disabled={busy} aria-label={`Delete ${card.name}`} onClick={() => pick({ kind: 'delete', card })}>Delete</button>}
                  </div>
                </section>
              ))}
              {props.current && <button className="gm-menu-button" disabled={busy} onClick={() => pick({ kind: 'copy' }, props.activeName ? `${props.activeName.slice(0, 52)} (Copy)` : props.current!.team.name)}>Make a named copy of current career</button>}
              {Object.values(legacy).some((entry) => entry.state !== 'empty') && <details className="gm-menu-slot" open={!props.activeId && cards?.length === 0}>
                <summary>Older browser saves</summary>
                {(['current', 'backup'] as const).map((slot) => {
                  const entry = legacy[slot];
                  const title = slot === 'current' ? 'Original save' : 'Original rolling backup';
                  return <section key={slot} className="gm-legacy-entry">
                    <h3>{title}</h3>
                    {entry.state === 'ready' ? <>
                      <p>{props.teamName(entry.save)} · {slotLabel(entry.save)} · {dateLabel(entry.save.savedAt)}</p>
                      <button className="gm-menu-button" disabled={busy} onClick={() => pick(
                        { kind: slot === 'current' ? 'legacy' : 'backup', save: entry.save },
                        `${props.teamName(entry.save)} (Recovered)`,
                      )}>{slot === 'current' ? 'Open original save' : 'Preview backup'}</button>
                    </> : <p>{entry.state === 'invalid' ? 'This save could not be read.' : entry.state === 'unavailable' ? 'Browser storage is unavailable.' : 'No save found.'}</p>}
                  </section>;
                })}
              </details>}
              <label className="gm-menu-import">Import a save file
                <input type="file" accept=".json,application/json" disabled={busy} onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void previewFile(file);
                }} />
              </label>
              <button className="gm-menu-button" disabled={busy} onClick={() => navigate('title')}>Back to main menu</button>
            </> : <form className="gm-menu-slot" onSubmit={(event) => { event.preventDefault(); void confirm(); }}>
              <h3 ref={(node) => { focus.current = node; }} tabIndex={-1}>
                {{ backup: 'Recover previous checkpoint?', file: 'Import this career?', legacy: 'Open original save?', copy: 'Copy this career?', rename: 'Rename career', delete: 'Delete this career?' }[choice.kind]}
              </h3>
              {'save' in choice && <p><strong>{props.teamName(choice.save)}</strong> · {slotLabel(choice.save)} · {dateLabel(choice.save.savedAt)}</p>}
              {'card' in choice && <p><strong>{choice.card.name}</strong></p>}
              {choice.kind === 'delete' ? <p>This permanently removes this career and its checkpoint from this browser. Export first to keep a copy.</p>
                : choice.kind === 'backup' ? <p>This opens the checkpoint as a new career. The latest save is kept untouched.</p>
                : choice.kind === 'legacy' ? <p>This opens the old browser save without changing your named careers.</p>
                : (choice.kind === 'copy' || choice.kind === 'file') && <p>This creates a separate named career without replacing any saves.</p>}
              {choice.kind !== 'legacy' && choice.kind !== 'delete' &&
                <label className="gm-career-name">Career name <input value={name} maxLength={60} disabled={busy} onChange={(event) => setName(event.target.value)} /></label>}
              <div className="gm-menu-actions">
                <button className={`gm-menu-button${choice.kind === 'delete' ? '' : ' gm-menu-primary'}`} disabled={busy} type="submit">
                  {{ backup: 'Recover as new career', file: 'Import and continue', legacy: 'Load and continue', copy: 'Copy and continue', rename: 'Save name', delete: 'Delete career' }[choice.kind]}
                </button>
                <button className="gm-menu-button" disabled={busy} type="button" onClick={() => navigate('load')}>Cancel</button>
              </div>
            </form>}
          </section>
        )}
        {page === 'playtest' && (
          <section className="gm-menu-pane" aria-labelledby="playtest-heading">
            <h2 ref={(node) => { focus.current = node; }} id="playtest-heading" tabIndex={-1}>Browser playtest</h2>
            <p>Start a GM career, pick a club and play your first game. Then reload and check you can continue where you left off.</p>
            <p>This early build is free to test. Saves are stored in this browser. Export a backup in Load Game before changing browsers or clearing site data.</p>
            <label>Feedback <textarea ref={feedbackField} rows={10} maxLength={4000}
              value={feedback} onChange={(event) => setFeedback(event.target.value)} /></label>
            <p>Copy this note to share with whoever invited you to test. Nothing is sent or saved by this form. Don’t include passwords or private information.</p>
            <div className="gm-menu-actions">
              <button className="gm-menu-button gm-menu-primary" onClick={() => void copyFeedback()}>Copy feedback</button>
              <button className="gm-menu-button" onClick={() => navigate('title')}>Back to main menu</button>
            </div>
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
        {(notice || props.storageNotice) && <p className="gm-menu-notice" role="status">{notice ?? props.storageNotice}</p>}
      </div>
    </main>
  );
}
