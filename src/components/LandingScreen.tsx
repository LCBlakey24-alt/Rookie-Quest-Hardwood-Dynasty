import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Info, UserRound, LockKeyhole, BriefcaseBusiness, UsersRound, ChevronRight, ChevronsRight, FolderOpen, LogOut, MessageSquare, Plus, SlidersHorizontal, Trophy } from 'lucide-react';
import { decodeLocalSeasonSave, readCareerSlot, type LocalSeasonSave } from '../game/localSave';
import { careerName, deleteNamedCareer, listNamedCareers, namedSaveError, readNamedBackup, readNamedCareer, renameNamedCareer, type CareerCard } from '../game/namedSaves';

import { clubThemeProperties } from '../game/clubTheme';
import { ReportIssueButton } from './ReportIssue';
import { PracticeMenuBackground, type PracticeVenue } from './PracticeMenuBackground';
import { TeamLogo } from './TeamLogo';
import { ClubWordmark } from './ClubWordmark';
import { ControllerHints } from './ControllerHints';
import type { Team } from '../types/basketball';
import { GameSettingsControls, LicenceNotices, type GameSettingsProps } from './GameSettingsControls';
import { AchievementList } from './Achievements';
import { desktopBridge } from '../game/gameStorage';
import { cloudEnabled, cloudReturnMode } from '../game/cloudConfig';
import { releaseNotes } from '../data/releaseNotes';

const CloudCareers = lazy(async () => ({ default: (await import('./CloudCareers')).CloudCareers }));
// Keep the unfinished player-career implementation and saves for private QA.
// Only an explicit separate build mode enables entry; normal web and desktop builds are locked.
const soloCareerAvailable = import.meta.env.MODE === 'solo-qa';
const SoloCareerScreen = soloCareerAvailable ? lazy(async () => ({ default: (await import('./SoloCareerScreen')).SoloCareerScreen })) : null;

export type TitlePage = 'title' | 'load' | 'settings' | 'playtest' | 'solo' | 'achievements' | 'credits' | 'updates';
const normalTitlePages = new Set<TitlePage>(['title', 'load', 'settings', 'playtest', 'achievements', 'credits', 'updates']);
function canOpenTitlePage(page: TitlePage) {
  return normalTitlePages.has(page) || (page === 'solo' && soloCareerAvailable);
}

const futureModes = [
  { id: 'player', title: 'Player Mode', Icon: UserRound },
  { id: 'gm-career', title: 'GM Career Mode', Icon: BriefcaseBusiness },
  { id: 'solo', title: 'Player Career Mode', Icon: UserRound },
  { id: 'gm-multiplayer', title: 'GM Multiplayer', Icon: UsersRound },
  { id: 'player-multiplayer', title: 'Player Multiplayer', Icon: UsersRound },
] as const;
declare const __HARDWOOD_BUILD__: string;
declare const __HARDWOOD_VERSION__: string;
type LandingProps = GameSettingsProps & {
  initialPage: TitlePage;
  fromSetup: boolean;
  current: { team: Team; practice?: PracticeVenue; season: number; phase: string; resumeDetail?: string; record?: string; savedAt: string | null; saving?: boolean; warning?: string } | null;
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
};

type Choice =
  | { kind: 'file' | 'backup' | 'legacy'; save: LocalSeasonSave }
  | { kind: 'copy' }
  | { kind: 'rename' | 'delete'; card: CareerCard };

function dateLabel(date: string | null) {
  if (!date) return 'Not saved yet';
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? 'Save time unavailable' : `Saved ${parsed.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;
}

function slotLabel(save: LocalSeasonSave) {
  return `Season ${save.currentSeason} · ${save.pendingMatch ? 'Paused match' : save.careerPhase}`;
}

const introSessionKey = 'hardwood-dynasty-opening-seen';
let introSeenOnPage = false;

function hasSeenIntro() {
  if (introSeenOnPage) return true;
  try { return sessionStorage.getItem(introSessionKey) === '1'; } catch { return false; }
}

function StudioSignature() {
  return <span className="hd-studio-signature">
    <img src={`${import.meta.env.BASE_URL}branding/hardwood-dynasty/rookie-quest-games-symbol.svg`} width="512" height="512" alt="" />
    <span>Rookie Quest <strong>Games</strong></span>
  </span>;
}

function GameWordmark({ tagline = false }: { tagline?: boolean }) {
  return <h1 className="hd-wordmark">
    <img className="hd-wordmark-logo" src={`${import.meta.env.BASE_URL}branding/hardwood-champions/${tagline ? 'hardwood-champions-tagline-dark.svg' : 'hardwood-champions-logo-dark.svg'}`} width="1752" height={tagline ? 630 : 538} alt="" />
    <span className="hd-wordmark-text">Hardwood Champions</span>
  </h1>;
}

export function LandingScreen(props: LandingProps) {
  const [page, setPage] = useState<TitlePage>(()=>cloudReturnMode()?'load':canOpenTitlePage(props.initialPage) ? props.initialPage : 'title');
  const [legacy] = useState(() => ({ current: readCareerSlot('current'), backup: readCareerSlot('backup') }));
  const [cards, setCards] = useState<CareerCard[] | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [name, setName] = useState('');
  const [updatePage, setUpdatePage] = useState(0);
  const updatePages = releaseNotes.flatMap(release => release.pages.map(section => ({ ...section, version: release.version, releaseTitle: release.title, date: release.date })));
  const update = updatePages[updatePage]!;
  const [notice, setNotice] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const focus = useRef<HTMLElement>(null);
  const skipIntro = useRef<HTMLButtonElement>(null);
  const introLogo = useRef<HTMLDivElement>(null);
  const menuLogo = useRef<HTMLDivElement>(null);
  const titleReturn = useRef<TitlePage | 'new' | null>(props.fromSetup ? 'new' : null);
  const choiceReturn = useRef<string | null>(null);
  const feedbackField = useRef<HTMLTextAreaElement>(null);
  const feedbackTemplate = `Hardwood Champions ${desktopBridge() ? '' : 'browser '}playtest\nBuild: ${__HARDWOOD_VERSION__} ${__HARDWOOD_BUILD__}\n\nWhat were you trying to do?\n\nWhat happened?\n\nWhat did you expect to happen?\n\n${desktopBridge() ? 'PC' : 'Browser and device'} (optional):\n`;
  const [feedback, setFeedback] = useState(feedbackTemplate);
  const path = choice?.kind ?? page;
  const [intro, setIntro] = useState(() => props.initialPage === 'title' && !cloudReturnMode() && props.presentation.playIntro
    && props.motion !== 'Reduced' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !hasSeenIntro());
  useEffect(() => {
    introSeenOnPage = true;
    try { sessionStorage.setItem(introSessionKey, '1'); } catch { /* The current page still remembers. */ }
    if (!intro) return;
    const finish = () => setIntro(false);
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => { if (media.matches) finish(); };
    const timer = window.setTimeout(finish, 3400);
    media.addEventListener('change', reduced);
    return () => { window.clearTimeout(timer); media.removeEventListener('change', reduced); };
  }, [intro]);

  // Target the actual final title image, not an assumed desktop coordinate.
  useLayoutEffect(() => {
    if (!intro) return;
    const measure = () => {
      const frame = introLogo.current;
      const target = menuLogo.current?.querySelector<HTMLImageElement>('.hd-wordmark-logo');
      if (!frame || !target) return;
      const from = frame.getBoundingClientRect(), to = target.getBoundingClientRect();
      if (!from.width || !from.height || !to.width || !to.height) return;
      frame.style.setProperty('--hd-logo-x', `${to.left + to.width / 2 - from.left - from.width / 2}px`);
      frame.style.setProperty('--hd-logo-y', `${to.top + to.height / 2 - from.top - from.height / 2}px`);
      frame.style.setProperty('--hd-logo-scale', String(Math.min(to.width / from.width, to.height / from.height)));
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : undefined;
    if (introLogo.current) observer?.observe(introLogo.current);
    const target = menuLogo.current?.querySelector('.hd-wordmark-logo');
    if (target) observer?.observe(target);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [intro]);

  useEffect(() => {
    let target: HTMLElement | null = intro ? skipIntro.current : focus.current;
    if (!intro && path === 'title' && titleReturn.current) {
      target = document.getElementById('hd-title-' + titleReturn.current) ?? target;
    } else if (path === 'load' && choiceReturn.current) {
      target = document.getElementById(choiceReturn.current) ?? target;
    }
    target?.focus({ preventScroll: path !== 'load' });
  }, [path, intro]);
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
    if (!canOpenTitlePage(to)) return;
    if (page === 'title' && to !== 'title') {
      titleReturn.current = to;
      if (to === 'updates') setUpdatePage(0);
      choiceReturn.current = null;
    }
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
    choiceReturn.current = document.activeElement?.id || null;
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
      if (!save) throw new Error('This file could not be read as a Hardwood Champions save. Nothing was changed.');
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

  if (page === 'solo' && SoloCareerScreen) return <Suspense fallback={<main className="landing-screen"><p role="status">Opening player career…</p></main>}>
    <SoloCareerScreen back={() => navigate('title')} />
  </Suspense>;

  return (
    <main className={`landing-screen gm-title-screen ${page === 'title' ? 'hd-launch' : 'hd-title-subpage'}${page === 'updates' ? ' hd-updates-screen' : ''}`} onKeyDown={event => {
      if (intro && event.key === 'Escape') { event.preventDefault(); setIntro(false); }
    }}>
      {page === 'title' && props.current?.practice && props.current.savedAt && <PracticeMenuBackground
        team={props.current.team} venue={props.current.practice} preference={props.presentation.practiceBackground ?? 'Auto'}
        quiet={intro || props.motion === 'Reduced'} />}
      {intro && <div className="hd-opening">
        <div className="hd-opening-studio">
          <svg className="hd-opening-court" viewBox="0 0 600 330" fill="none" aria-hidden="true">
            <g stroke="currentColor" strokeWidth="1.2">
              <rect pathLength="1" x="16" y="16" width="568" height="298" />
              <path pathLength="1" d="M300 16v298M16 118h105v94H16m568-94H479v94h105M16 40h48a134 134 0 0 1 0 250H16m568-250h-48a134 134 0 0 0 0 250h48" />
              <circle pathLength="1" cx="300" cy="165" r="37" /><circle pathLength="1" cx="121" cy="165" r="32" /><circle pathLength="1" cx="479" cy="165" r="32" />
            </g>
          </svg>
          <StudioSignature />
          <span className="hd-presents">Presents</span>
        </div>
        <div className="hd-opening-logo-stage" aria-hidden="true">
          <div className="hd-opening-logo-frame" ref={introLogo}>
            <img src={`${import.meta.env.BASE_URL}branding/hardwood-champions/hardwood-champions-tagline-dark.svg`} width="1752" height="630" alt="" />
          </div>
        </div>
        <button className="hd-skip" data-controller-back ref={skipIntro} onClick={() => setIntro(false)}>
          Skip intro <ChevronsRight size={16} aria-hidden="true" />
        </button>
      </div>}
      <div className="gm-title-frame" inert={intro} style={props.current ? clubThemeProperties(props.current.team) : undefined}>
        <header className="hd-studio-bar"><StudioSignature />
          <div className="hd-studio-actions"><ControllerHints back={page !== 'title'} /><ReportIssueButton screen={page === 'title' ? 'Main menu' : page} /><span className="hd-mode-label">{page === 'title' ? 'Career modes' : 'Hardwood Champions'}</span></div>
        </header>
        {page === 'title' ? <div className="hd-launch-layout">
          <div ref={menuLogo} className={`hd-launch-command${intro ? ' hd-opening-game' : ''}`}>
            <GameWordmark tagline />
            <section className="gm-title-menu" aria-label="Main menu">
              <h2 className="hd-mode-heading">GM Mode <small>Available now</small></h2>
              {props.current && <aside className="gm-menu-career" aria-label="Current career">
                <button ref={node => { focus.current = node; }} className="gm-menu-button gm-menu-primary hd-continue" onClick={props.onContinue}
                  aria-label="Continue" aria-describedby="hd-career-club hd-career-summary">
                  <span className="hd-career-mark">
                    <TeamLogo club={props.current.team} teamId={props.current.team.id} teamName={props.current.team.name}
                      logoSrc={props.current.team.logoUrl ?? props.current.team.miniLogoUrl} size={48} variant="badge" decorative />
                  </span>
                  <span className="hd-career-detail">
                    <span className="hd-career-label">Continue</span>
                    <strong id="hd-career-club" className="gm-menu-club"><ClubWordmark team={props.current.team} compact /></strong>
                    <span id="hd-career-summary">Season {props.current.season} · {props.current.phase}
                      {props.current.record && <span title="League wins and losses"> · {props.current.record}</span>}
                      {props.current.resumeDetail && <span className="hd-resume-detail">{props.current.resumeDetail}</span>}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" size={20} />
                </button>
                <div className="hd-career-footnote">
                  {props.activeName && props.activeName !== props.current.team.name && <><span>{props.activeName}</span>{' · '}</>}
                  {props.current.savedAt && Number.isFinite(Date.parse(props.current.savedAt))
                    ? <time dateTime={props.current.savedAt}>{dateLabel(props.current.savedAt)}</time>
                    : <span>{dateLabel(props.current.savedAt)}</span>}
                  {props.current.saving && <p role="status">Saving career…</p>}
                  {props.current.warning && <p role="status">{props.current.warning}</p>}
                </div>
              </aside>}
              <button id="hd-title-new" ref={!props.current ? node => { focus.current = node; } : undefined}
                className={`gm-menu-button${props.current ? '' : ' gm-menu-primary'}`} onClick={props.onNewCareer}>
                <Plus aria-hidden="true" size={20} />New GM Career<ChevronRight aria-hidden="true" size={20} />
              </button>
              <button id="hd-title-load" className="gm-menu-button" onClick={() => navigate('load')}>
                <FolderOpen aria-hidden="true" size={18} />Load Game<ChevronRight aria-hidden="true" size={20} />
              </button>
              <button id="hd-title-settings" className="gm-menu-button" onClick={() => navigate('settings')}>
                <SlidersHorizontal aria-hidden="true" size={18} />Settings<ChevronRight aria-hidden="true" size={20} />
              </button>
              <div className="hd-menu-pair">
                <button id="hd-title-achievements" className="gm-menu-button" onClick={() => navigate('achievements')}>
                  <Trophy aria-hidden="true" size={18} />Achievements<ChevronRight aria-hidden="true" size={20} />
                </button>
                {desktopBridge() && <button id="hd-title-quit" className="gm-menu-button" onClick={() => desktopBridge()?.quit()}>
                  <LogOut aria-hidden="true" size={18} />Quit to Desktop
                </button>}
              </div>
            </section>
          </div>
          <section className="hd-future-modes" aria-label="Upcoming game modes">
            <h2>Coming Soon</h2>
            <div className="hd-mode-grid">
              {futureModes.map(({ id, title, Icon }) => {
                const qa = id === 'solo' && soloCareerAvailable;
                return <button key={id} id={`hd-title-${id}`} type="button" className="hd-mode-card"
                  disabled={!qa} aria-label={qa ? 'Solo Player Career' : `${title} — Coming Soon`}
                  onClick={qa ? () => navigate('solo') : undefined}>
                  <Icon size={20} aria-hidden="true" />
                  <span><strong>{title}</strong><small>{qa ? 'Private QA preview' : 'Coming Soon'}</small></span>
                  {qa ? <ChevronRight size={18} aria-hidden="true" /> : <LockKeyhole size={18} aria-hidden="true" />}
                </button>;
              })}
            </div>
          </section>
        </div> : <div className="hd-subpage-brand"><GameWordmark /></div>}
        {page === 'load' && (
          <section className="gm-menu-pane" aria-labelledby="load-career-heading" aria-busy={busy}>
            <h2 ref={!choice ? (node) => { focus.current = node; } : undefined} id="load-career-heading" tabIndex={-1}>Load Game</h2>
            {props.current?.warning && <p role="status">{props.current.warning} <button className="gm-menu-button" onClick={() => props.onExport()}>Export current session</button></p>}
            {!choice ? <>
              <p>{desktopBridge() ? 'Careers are saved as files on this PC.' : 'Careers are kept in this browser.'} Export a file to take a career to another device or keep a separate backup.</p>
              {listError && <p role="status">{listError}</p>}
              {!cards && <p role="status">Looking for named careers…</p>}
              {cards?.length === 0 && !listError && <div className="gm-menu-slot"><p>{desktopBridge() ? "No named careers saved on this PC yet." : "No named careers saved in this browser yet."}</p><button className="gm-menu-button" disabled={busy} onClick={props.onNewCareer}>Start a GM career</button></div>}
              {cards?.map((card) => (
                <section key={card.id} className="gm-menu-slot">
                  <h3>{card.name}{card.id === props.activeId && <small> · Current</small>}</h3>
                  {card.damaged ? <p role="status">Damaged career · {card.backupAt
                    ? 'Previous copy available · ' + dateLabel(card.backupAt)
                    : 'No readable previous copy found. You can still import an exported save.'}</p> :
                  <p>{card.club === card.teamId ? props.teamName({ selectedTeamId: card.teamId, selectedTeamState: null }) : card.club} · Season {card.season} · {card.phase} · {dateLabel(card.savedAt)}</p>}
                  <div className="gm-menu-actions">
                    {!card.damaged && <>
                    <button className="gm-menu-button gm-menu-primary" disabled={busy} aria-label={`Open ${card.name}`} onClick={() => {
                      if (card.id === props.activeId) props.onContinue(); else void act(() => props.onOpenNamed(card.id));
                    }}>Open</button>
                    <button className="gm-menu-button" disabled={busy} id={`hd-rename-${card.id}`} aria-label={`Rename ${card.name}`} onClick={() => pick({ kind: 'rename', card }, card.name)}>Rename</button>
                    <button className="gm-menu-button" disabled={busy} aria-label={`Export ${card.name}`} onClick={() => void act(async () => {
                      if (card.id === props.activeId) props.onExport();
                      else props.onExport((await readNamedCareer(card.id)).save);
                      setNotice('Export requested. Check your downloads.');
                    })}>Export</button>
                    </>}
                    {card.backupAt && <button className="gm-menu-button" disabled={busy} id={`hd-recover-${card.id}`} aria-label={`Recover previous checkpoint for ${card.name}`}
                      onClick={() => void act(async () => {
                        const checkpoint = await readNamedBackup(card.id, card.damaged);
                        pick({ kind: 'backup', save: checkpoint.save }, careerName(`${checkpoint.name.slice(0, 48)} (Recovered)`, 'Recovered career'));
                      })}>{card.damaged ? 'Recover as copy' : 'Recover'}</button>}
                    {!card.damaged && card.id !== props.activeId && <button className="gm-menu-button" disabled={busy} id={`hd-delete-${card.id}`} aria-label={`Delete ${card.name}`} onClick={() => pick({ kind: 'delete', card })}>Delete</button>}
                  </div>
                </section>
              ))}
              {props.current && <button className="gm-menu-button" disabled={busy} id="hd-copy-current" onClick={() => pick({ kind: 'copy' }, props.activeName ? `${props.activeName.slice(0, 52)} (Copy)` : props.current!.team.name)}>Make a named copy of current career</button>}
              {Object.values(legacy).some((entry) => entry.state !== 'empty') && <details className="gm-menu-slot" open={!props.activeId && cards?.length === 0}>
                <summary>Older browser saves</summary>
                {(['current', 'backup'] as const).map((slot) => {
                  const entry = legacy[slot];
                  const title = slot === 'current' ? 'Original save' : 'Original rolling backup';
                  return <section key={slot} className="gm-legacy-entry">
                    <h3>{title}</h3>
                    {entry.state === 'ready' ? <>
                      <p>{props.teamName(entry.save)} · {slotLabel(entry.save)} · {dateLabel(entry.save.savedAt)}</p>
                      <button className="gm-menu-button" id={`hd-legacy-${slot}`} disabled={busy} onClick={() => pick(
                        { kind: slot === 'current' ? 'legacy' : 'backup', save: entry.save },
                        `${props.teamName(entry.save)} (Recovered)`,
                      )}>{slot === 'current' ? 'Open original save' : 'Preview backup'}</button>
                    </> : <p>{entry.state === 'invalid' ? 'This save could not be read.' : entry.state === 'unavailable' ? 'Browser storage is unavailable.' : 'No save found.'}</p>}
                  </section>;
                })}
              </details>}
              {cloudEnabled() && <Suspense fallback={<p role="status">Opening cloud backups…</p>}><CloudCareers cards={cards ?? []} localSaving={!!props.current?.saving || !!props.current?.warning} onRestore={(save, cloudName) => pick({ kind: 'file', save }, cloudName)} /></Suspense>}
              <label className="gm-menu-import">Import a save file
                <input id="hd-import-save" type="file" accept=".json,application/json" disabled={busy} onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void previewFile(file);
                }} />
              </label>
              <button className="gm-menu-button" disabled={busy} data-controller-back onClick={() => navigate('title')}>Back to main menu</button>
            </> : <form className="gm-menu-slot" onSubmit={(event) => { event.preventDefault(); void confirm(); }}>
              <h3 ref={(node) => { focus.current = node; }} tabIndex={-1}>
                {{ backup: 'Recover previous checkpoint?', file: 'Import this career?', legacy: 'Open original save?', copy: 'Copy this career?', rename: 'Rename career', delete: 'Delete this career?' }[choice.kind]}
              </h3>
              {'save' in choice && <p><strong>{props.teamName(choice.save)}</strong> · {slotLabel(choice.save)} · {dateLabel(choice.save.savedAt)}</p>}
              {'card' in choice && <p><strong>{choice.card.name}</strong></p>}
              {choice.kind === 'delete' ? <p>This permanently removes this career and its checkpoint from this {desktopBridge() ? 'PC' : 'browser'}. Export first to keep a copy.</p>
                : choice.kind === 'backup' ? <p>This opens the checkpoint as a new career. The latest save is kept untouched.</p>
                : choice.kind === 'legacy' ? <p>This opens the old browser save without changing your named careers.</p>
                : (choice.kind === 'copy' || choice.kind === 'file') && <p>This creates a separate named career without replacing any saves.</p>}
              {choice.kind !== 'legacy' && choice.kind !== 'delete' &&
                <label className="gm-career-name">Career name <input value={name} maxLength={60} disabled={busy} onChange={(event) => setName(event.target.value)} /></label>}
              <div className="gm-menu-actions">
                <button className={`gm-menu-button${choice.kind === 'delete' ? '' : ' gm-menu-primary'}`} disabled={busy} type="submit">
                  {{ backup: 'Recover as new career', file: 'Import and continue', legacy: 'Load and continue', copy: 'Copy and continue', rename: 'Save name', delete: 'Delete career' }[choice.kind]}
                </button>
                <button className="gm-menu-button" disabled={busy} type="button" data-controller-back onClick={() => navigate('load')}>Cancel</button>
              </div>
            </form>}
          </section>
        )}
        {page === 'playtest' && (
          <section className="gm-menu-pane" aria-labelledby="playtest-heading">
            <h2 ref={(node) => { focus.current = node; }} id="playtest-heading" tabIndex={-1}>{desktopBridge() ? 'Playtest' : 'Browser playtest'}</h2>
            <p>Start a GM career, pick a club and play your first game. Then reload and check you can continue where you left off.</p>
            <p>{desktopBridge() ? 'Careers are saved as files on this PC. Settings shows the folder.'
              : 'This early build is free to test. Saves are stored in this browser. Export a backup in Load Game before changing browsers or clearing site data.'}</p>
            <label>Feedback <textarea ref={feedbackField} rows={10} maxLength={4000}
              value={feedback} onChange={(event) => setFeedback(event.target.value)} /></label>
            <p>Copy this note to share with whoever invited you to test. Nothing is sent or saved by this form. Don’t include passwords or private information.</p>
            <div className="gm-menu-actions">
              <button className="gm-menu-button gm-menu-primary" onClick={() => void copyFeedback()}>Copy feedback</button>
              <button className="gm-menu-button" data-controller-back onClick={() => navigate('title')}>Back to main menu</button>
            </div>
          </section>
        )}
        {page === 'settings' && (
          <section className="gm-menu-pane" aria-labelledby="menu-settings-heading">
            <h2 ref={(node) => { focus.current = node; }} tabIndex={-1} id="menu-settings-heading">Settings</h2>
            <GameSettingsControls {...props} />
            <button className="gm-menu-button" data-controller-back onClick={() => navigate('title')}>Back to main menu</button>
          </section>
        )}
        {page === 'achievements' && (
          <section className="gm-menu-pane" aria-labelledby="achievements-heading">
            <div ref={(node) => { focus.current = node?.querySelector('h2') ?? null; }}><AchievementList id="achievements-heading" /></div>
            <button className="gm-menu-button" data-controller-back onClick={() => navigate('title')}>Back to main menu</button>
          </section>
        )}
        {page === 'updates' && (
          <section className="gm-menu-pane hd-updates" aria-labelledby="updates-heading">
            <div className="hd-update-heading">
              <h2 ref={node => { focus.current = node; }} id="updates-heading" tabIndex={-1}>What's new</h2>
              <span>Version {__HARDWOOD_VERSION__} · Playtest</span>
            </div>
            <div className="hd-update-content" aria-live="polite">
              <div className="hd-update-meta">
                <strong>{update.releaseTitle}</strong>
                <span>v{update.version} · <time dateTime={update.date}>{new Date(update.date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time></span>
              </div>
              <h3>{update.title}</h3>
              <ul>{update.changes.map(change => <li key={change}>{change}</li>)}</ul>
            </div>
            <div className="hd-update-controls">
              <button className="gm-menu-button" disabled={updatePage === 0} onClick={() => setUpdatePage(p => Math.max(0, p - 1))}>Previous</button>
              <span aria-label="Update page">{updatePage + 1} / {updatePages.length}</span>
              <button className="gm-menu-button" disabled={updatePage === updatePages.length - 1} onClick={() => setUpdatePage(p => Math.min(updatePages.length - 1, p + 1))}>Next</button>
              <button className="gm-menu-button" data-controller-back onClick={() => navigate('title')}>Back to main menu</button>
            </div>
          </section>
        )}
        {page === 'credits' && (
          <section className="gm-menu-pane hd-credits" aria-labelledby="credits-heading">
            <h2 ref={(node) => { focus.current = node; }} id="credits-heading" tabIndex={-1}>Credits</h2>
            <dl>
              <div><dt>A game by</dt><dd>Rookie Quest Games</dd></div>
              <div><dt>Version</dt><dd>{__HARDWOOD_VERSION__} <small>({__HARDWOOD_BUILD__})</small></dd></div>
              <div><dt>Sound and music</dt><dd>Made for this game</dd></div>
              <div><dt>3D players</dt><dd>Based on free models from the MakeHuman project</dd></div>
              <div><dt>Built with</dt><dd>{desktopBridge() ? 'React, three.js, Lucide and Electron' : 'React, three.js and Lucide'}</dd></div>
            </dl>
            <p className="muted">Every club, player, member of staff and result in Hardwood Champions is made up. The game is not connected with any real league, club or player.</p>
            <LicenceNotices />
            <button className="gm-menu-button" data-controller-back onClick={() => navigate('title')}>Back to main menu</button>
          </section>
        )}
        {page === 'title' && <footer className="hd-title-footer">
          <button id="hd-title-updates" className="hd-feedback-action hd-update-badge" onClick={() => navigate('updates')}>
            <Info size={15} aria-hidden="true" />v{__HARDWOOD_VERSION__} · What's new
          </button>
          <button id="hd-title-credits" className="hd-feedback-action" onClick={() => navigate('credits')}>
            <Info size={15} aria-hidden="true" />Credits
          </button>
          <button id="hd-title-playtest" className="hd-feedback-action" onClick={() => navigate('playtest')}>
            <MessageSquare size={15} aria-hidden="true" />Playtest &amp; feedback
          </button>
        </footer>}
        {(notice || props.storageNotice) && <p className="gm-menu-notice" role="status">{notice ?? props.storageNotice}</p>}
      </div>
    </main>
  );
}
