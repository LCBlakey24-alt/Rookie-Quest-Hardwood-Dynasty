import './styles/club-visuals.css';
import React from 'react';
import { enableControllerFocus } from './controllerFocus';
import { enableSound } from './audio/sound';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { AchievementNotice } from './components/Achievements';
import { matchSteamAchievements } from './game/achievementStore';
import { GameErrorBoundary } from './components/CrashScreen';
import { ReportIssueOverlay } from './components/ReportIssue';
import { watchProblems } from './problemReport';
import { namedSaveError, readSelectedCareer } from './game/namedSaves';
import { desktopBridge, desktopStorageProblems, gameStorage } from './game/gameStorage';
import './styles/global.css';
import './styles/sharp-corners.css';
import './styles/collapsible-sidebar.css';
import './styles/landing-menu.css';
import './styles/team-profiles.css';
import './styles/player-attributes.css';
import './styles/game-feel.css';
import './styles/player-attribute-panel.css';
import './styles/staff-screen.css';
import './styles/offseason-screen.css';
import './styles/career-rollover-preview.css';
import './styles/career-status-panel.css';
import './styles/no-glow.css';
import './styles/match-day.css';
import './styles/shooting-stats.css';
import './styles/live-coaching.css';
import './styles/club-theme.css';
import './styles/club-calendar.css';
import './styles/gm-phone.css';
import './styles/nabl.css';
import './styles/mobile-browser.css';
import './styles/front-office.css';
import './styles/game-settings.css';
import './styles/world-fonts.css';
import './styles/world-presentation.css';
import './styles/gm-layout.css';
import './styles/page-polish.css';
import './styles/game-reports.css';
import './styles/crash-screen.css';
import './styles/week-bar.css';
import './styles/page-pieces.css';
import './styles/interface.css';
import './styles/console-preview.css';
import './styles/mobile-landscape.css';
import './styles/single-screen.css';
import './styles/report-issue.css';


const removeControllerFocus = enableControllerFocus();
const removeSound = enableSound();
void matchSteamAchievements();
const stopWatchingProblems = watchProblems();
if (import.meta.hot) import.meta.hot.dispose(() => { removeControllerFocus(); removeSound(); stopWatchingProblems(); });

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(<main className="landing-screen"><p role="status">Opening career storage…</p></main>);
// Desktop builds load their save files once here; report anything unreadable.
let startupNotice: string | undefined;
if (desktopBridge()) {
  try { gameStorage(); startupNotice = desktopStorageProblems().join(' ') || undefined; }
  catch { startupNotice = 'The save folder could not be read. Check that it is not read-only.'; }
}
// The desktop shell reopens the game here after its window stopped unexpectedly.
let restartNotice: string | undefined;
if (new URLSearchParams(window.location.search).has('recovered')) {
  window.history.replaceState(null, '', window.location.pathname);
  restartNotice = 'The game stopped unexpectedly and has been restarted. Continue carries on from your last checkpoint.';
}
void readSelectedCareer().then(
  (career) => root.render(<React.StrictMode><GameErrorBoundary><App initialNamed={career} storageNotice={startupNotice} restartNotice={restartNotice} /></GameErrorBoundary><AchievementNotice /><ReportIssueOverlay /></React.StrictMode>),
  (error) => root.render(<React.StrictMode><GameErrorBoundary><App initialNamed={null} storageNotice={namedSaveError(error)} restartNotice={restartNotice} /></GameErrorBoundary><AchievementNotice /><ReportIssueOverlay /></React.StrictMode>),
);
