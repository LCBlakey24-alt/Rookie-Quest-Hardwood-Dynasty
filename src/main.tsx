import './styles/club-visuals.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { initialiseSidebarToggle } from './sidebarToggle';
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

initialiseSidebarToggle();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
