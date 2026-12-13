import './styles/club-visuals.css';
import React from 'react';
import { enableControllerFocus } from './controllerFocus';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { namedSaveError, readSelectedCareer } from './game/namedSaves';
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


const removeControllerFocus = enableControllerFocus();
if (import.meta.hot) import.meta.hot.dispose(removeControllerFocus);

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(<main className="landing-screen"><p role="status">Opening career storage…</p></main>);
void readSelectedCareer().then(
  (career) => root.render(<React.StrictMode><App initialNamed={career} /></React.StrictMode>),
  (error) => root.render(<React.StrictMode><App initialNamed={null} storageNotice={namedSaveError(error)} /></React.StrictMode>),
);
