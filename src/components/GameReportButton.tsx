import { ChevronRight, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { readRecording } from '../game/replayArchive';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { ReplayButton } from './CourtReplay';
import { ResultScorecard } from './ResultScorecard';
import { savedCourtGame } from './savedCourtGame';
import { TeamBoxScorePanel } from './TeamBoxScorePanel';

type Match = { game: SimulatedGameResult; teams: readonly Team[] };

// A full season in league view can have over a thousand results. Only build the
// selected report, and keep it outside the score row's layout and text styles.
export function GameReportButton({ game, teams, children, className = '' }: Match & {
  children?: ReactNode; className?: string;
}) {
  const [host, setHost] = useState<Element | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const home = teams.find(team => team.id === game.homeTeamId);
  const away = teams.find(team => team.id === game.awayTeamId);
  if (!home || !away) return <>{children}</>;
  return <>
    <button ref={button} type="button" className={'game-report-open ' + className} aria-haspopup="dialog"
      aria-label={`Match report · ${home.name} ${game.homeScore}–${game.awayScore} ${away.name}`}
      onClick={event => setHost(event.currentTarget.closest('.gm-career-view') ?? document.body)}>
      {children ?? <>Report <ChevronRight size={16} aria-hidden="true" /></>}
    </button>
    {host && createPortal(<PastReport game={game} home={home} away={away} teams={teams} close={() => {
      setHost(null);
      button.current?.focus({ preventScroll: true });
    }} />, host)}
  </>;
}

// Saved facts only. Staff requests, press choices and today's fitness report
// belong to the current game and must never be attached to an older fixture.
function PastReport({ game: result, teams, home, away, close }: Match & { home: Team; away: Team; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const game = useMemo(() => result.recording ? readRecording(result) ?? result : result, [result]);
  const recording = useMemo(() => savedCourtGame(game, teams), [game, teams]);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  return <dialog className="past-report" ref={dialog} onClose={close} aria-label={`Match report · ${home.name} vs ${away.name}`}>
    <header>
      <strong>{home.shortName} {game.homeScore}–{game.awayScore} {away.shortName}</strong>
      <button type="button" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /> Close report</button>
    </header>
    <div className="match-result-screen">
      <ResultScorecard game={game} home={home} away={away} recording={recording} />
      {recording && <ReplayButton game={recording} />}
      {game.recording && !recording && <p role="status">Recording unavailable. Only saved match details are shown.</p>}
      <section className="result-grid result-report-section" aria-label="Player box scores">
        <TeamBoxScorePanel team={home} partial={!game.homeBoxScore}
          boxScore={game.homeBoxScore ?? game.topPerformers.filter(row => row.teamId === home.id)} />
        <TeamBoxScorePanel team={away} partial={!game.awayBoxScore}
          boxScore={game.awayBoxScore ?? game.topPerformers.filter(row => row.teamId === away.id)} />
      </section>
    </div>
  </dialog>;
}
