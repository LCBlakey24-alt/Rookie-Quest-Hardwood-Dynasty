import { SavedCourtReplay } from './CourtReplay';
import { regulationPeriods } from '../game/competitionRules';
import { pressOptions, pressLines, pressQuote, type PressLine } from '../game/broadcast';
import { ChartColumn, MessagesSquare, Table2 } from 'lucide-react';
import { livePeriodLabel } from '../game/liveCoaching';
import { MatchAnalysisPanel } from './MatchAnalysisPanel';
import { StaffMatchReviews } from './StaffMatchReviews';
import type { StaffDepartment } from '../game/staffDepartment';
import { PlaybookReportPanel } from './PlaybookReportPanel';
import { ResultScorecard } from './ResultScorecard';
import { StatsTable } from './StatsTable';
import { shotZones, zoneLabels } from '../game/playerSkills';
import { describePractice, PRACTICE_SLOTS } from '../game/managerRoutine';
import { useEffect, useMemo, useState } from 'react';
import type { PlayerBoxScore, SimulatedGameResult } from '../game/simulateGame';
import type { PlayerConditionChange, Team } from '../types/basketball';

type MatchResultScreenProps = {
  focusMode: 'My Team' | 'League';
  latestConditionReport: PlayerConditionChange[];
  latestResult: SimulatedGameResult | null;
  latestLiveResult?: SimulatedGameResult | null;
  results: SimulatedGameResult[];
  selectedTeamId: string;
  teams: Team[];
  openTactics: () => void;
  openStaff: () => void;
  reportDepartment?: StaffDepartment;
  onPressReply: (game: SimulatedGameResult, line: PressLine) => void;
  requestReview: (game: SimulatedGameResult, staffIds: string[]) => void;
};

export function MatchResultScreen({ onPressReply, focusMode, latestConditionReport, latestResult, latestLiveResult, results, selectedTeamId, teams, openTactics, openStaff, reportDepartment, requestReview }: MatchResultScreenProps) {
  const [historyFilter, setHistoryFilter] = useState<'All' | 'My Team'>(focusMode === 'League' ? 'All' : 'My Team');
  const [feedIndex, setFeedIndex] = useState(0);
  const [autoFeed, setAutoFeed] = useState(false);
  useEffect(() => {
    setHistoryFilter(focusMode === 'League' ? 'All' : 'My Team');
  }, [focusMode]);
  useEffect(() => {
    setFeedIndex(Math.max(0, (latestResult?.playByPlay?.length ?? 0) - 1));
    setAutoFeed(false);
  }, [latestResult?.fixtureId, latestResult?.homeTeamId, latestResult?.awayTeamId, latestResult?.homeScore, latestResult?.awayScore, latestResult?.playByPlay?.length]);

  const feedLines = latestResult?.playByPlay ?? [];
  const replay = latestLiveResult?.liveReplay;
  const recapComplete = feedIndex >= feedLines.length - 1;

  useEffect(() => {
    if (replay || !autoFeed || feedLines.length <= 1 || feedIndex >= feedLines.length - 1) return;
    const timer = window.setTimeout(() => setFeedIndex((current) => Math.min(feedLines.length - 1, current + 1)), 900);
    return () => window.clearTimeout(timer);
  }, [autoFeed, feedIndex, feedLines.length, replay]);
  const filteredHistory = useMemo(() => {
    const base = [...results].reverse();

    if (historyFilter === 'All') return base;

    return base.filter((result) => result.homeTeamId === selectedTeamId || result.awayTeamId === selectedTeamId);
  }, [historyFilter, results, selectedTeamId]);

  if (!latestResult) {
    return (
      <section className="match-result-screen">
        <div className="screen-heading">
          <div>
            <p className="eyebrow">Match Centre</p>
            <h3>No result yet</h3>
            <p className="muted">Simulate a fixture from the dashboard to generate your first post-match report.</p>
          </div>
          <span className="chip">Awaiting tip-off</span>
        </div>

        <article className="panel empty-result-panel">
          <p className="eyebrow">Next Step</p>
          <h3>Go to Dashboard</h3>
          <p className="muted">Play your next game or use Quick Sim to create a result here.</p>
        </article>
      </section>
    );
  }

  const won = latestResult.winnerTeamId === selectedTeamId;
  const quote = pressQuote(latestResult, selectedTeamId);
  const homeTeam = findTeam(latestResult.homeTeamId, teams);
  const awayTeam = findTeam(latestResult.awayTeamId, teams);
  const sortedPerformers = [...latestResult.topPerformers].sort((a, b) => b.points - a.points);
  const teamFouls = latestResult.teamFouls;
  const managedExceptions = latestResult.workloadExceptions?.filter(row =>
    (row.side === 'home' ? latestResult.homeTeamId : latestResult.awayTeamId) === selectedTeamId) ?? [];
  const homeBoxScore = latestResult.homeBoxScore ?? latestResult.topPerformers.filter((player) => player.teamId === homeTeam.id);
  const awayBoxScore = latestResult.awayBoxScore ?? latestResult.topPerformers.filter((player) => player.teamId === awayTeam.id);

  return (
    <section className="match-result-screen">
      <ResultScorecard game={latestResult} home={homeTeam} away={awayTeam} />
      <nav className="result-report-links" aria-label="Match report sections">
        {latestLiveResult === latestResult && <SavedCourtReplay game={latestResult} teams={teams} />}
        <a href="#report-scoring"><ChartColumn aria-hidden="true" />Scoring breakdown</a>
        <a href="#report-staff"><MessagesSquare aria-hidden="true" />Staff reviews</a>
        <a href="#report-box"><Table2 aria-hidden="true" />Player box scores</a>
      </nav>
      <details className="panel broadcast-press">
        <summary>Press conference · {quote ? 'On the record' : 'Take a question'}</summary>
        <h3>What’s your message after this {Math.abs(latestResult.homeScore - latestResult.awayScore)}-point {won ? 'win' : 'loss'}?</h3>
        {quote ? <blockquote>“{quote}”</blockquote> : <>
          <p>Pick one answer for Club TV. Your statement stays with this game and won’t change player ratings.</p>
          {pressOptions(won).map(line => <button className="secondary-action" key={line}
            onClick={e => {
              e.currentTarget.closest('details')?.querySelector('summary')?.focus({ preventScroll: true });
              onPressReply(latestResult, line);
            }}>{pressLines[line]}</button>)}
        </>}
      </details>
      <div className="result-report-section" id="report-scoring" tabIndex={-1}>
        <MatchAnalysisPanel game={latestResult} selectedTeamId={selectedTeamId} homeTeam={homeTeam} awayTeam={awayTeam} />
      </div>
      <div className="result-report-section" id="report-staff" tabIndex={-1}>
        <StaffMatchReviews game={latestResult} teamId={selectedTeamId} department={reportDepartment}
          request={(staffIds) => requestReview(latestResult, staffIds)} openTactics={openTactics} openStaff={openStaff} />
      </div>
      <PlaybookReportPanel game={latestResult} teamId={selectedTeamId} openTactics={openTactics} />

      {[...homeBoxScore, ...awayBoxScore].some((row) => row.shooting) && (
        <article className="panel player-shot-panel" aria-label="Shot zones and ball handling">
          <h3>Player shooting and ball handling</h3>
          <p className="muted">Actual makes/attempts, not ability ratings. Turnovers are shown per recorded ball-handling chance.</p>
          {([[homeTeam, homeBoxScore], [awayTeam, awayBoxScore]] as const).map(([club, rows]) => (
            <details key={club.id} open={club.id === selectedTeamId}>
              <summary>{club.name}</summary>
              <div className="player-shot-table-wrap" role="region" aria-label={`${club.name} shooting table`} tabIndex={0}>
                <table className="player-shot-table" aria-label={`${club.name} makes and attempts`}>
                  <thead><tr><th scope="col">Player</th><th scope="col">MIN</th><th scope="col">PTS</th>
                    {shotZones.map((zone) => <th scope="col" key={zone}>{zone === 'paint' ? 'Short paint' : zoneLabels[zone]}</th>)}
                    <th scope="col">Free throws</th><th scope="col">Turnovers</th><th scope="col">OREB</th>
                  </tr></thead>
                  <tbody>{rows.flatMap((row) => row.shooting ? (
                    <tr key={row.playerId}><th scope="row">{row.playerName}</th><td>{row.minutes}</td><td>{row.points}</td>
                      {shotZones.map((zone) => <td key={zone}>{row.shooting!.zones[zone].join('/')}</td>)}
                      <td>{row.shooting.ft.join('/')}</td><td>{row.shooting.turnovers}/{row.shooting.used}</td><td>{row.shooting.oreb}</td>
                    </tr>
                  ) : [])}</tbody>
                </table>
              </div>
            </details>
          ))}
        </article>
      )}

      {managedExceptions.length > 0 && <section className="panel" aria-label="Workload exceptions">
        <h4>Workload exceptions</h4>
        <ul>{managedExceptions.map(row => <li key={row.playerId + row.cause + row.cap}>
          {row.playerName}: {row.minutes} min on a {row.cap} min limit · {row.cause}
        </li>)}</ul>
      </section>}
      <section className="result-grid">
        <article className="panel result-detail-panel result-player-box">
          <div className="panel-header">
            <div>
              <h3>Game leaders</h3>
            </div>
          </div>
          {sortedPerformers.length > 0 ? <PlayerStatTable label="Game leaders" rows={sortedPerformers} showClub />
            : <p className="muted">No individual leaders were recorded.</p>}
        </article>

        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Game records</p>
              <h3>Match facts and preparation</h3>
            </div>
          </div>

          <div className="assistant-notes">
            <ResultNote title="Pre-game matchup" body={latestResult.matchupLabel} />
            {latestResult.firstHalf && <ResultNote title="Half-time score"
              body={`${homeTeam.shortName} ${latestResult.firstHalf.homeScore}–${latestResult.firstHalf.awayScore} ${awayTeam.shortName}`} />}
            {latestResult.secondHalf && <ResultNote title="Second-half score"
              body={`${homeTeam.shortName} ${latestResult.secondHalf.homeScore}–${latestResult.secondHalf.awayScore} ${awayTeam.shortName}`} />}
            {latestResult.secondHalfPace && <ResultNote title="Second-half pace"
              body={`${homeTeam.shortName} · ${latestResult.secondHalfPace.home} / ${awayTeam.shortName} · ${latestResult.secondHalfPace.away}`} />}
            {teamFouls && <ResultNote title={`Team fouls (${homeTeam.shortName}–${awayTeam.shortName})`}
              body={teamFouls.home.map((count, index) => `Q${index + 1}${index === 3 && latestResult.overtime ? ' + OT' : ''} · ${count}–${teamFouls.away[index]}`).join(' / ')} />}
            {Array.isArray(latestResult.managerPreparation) && PRACTICE_SLOTS.map(({ slot, label }) => {
              const session = latestResult.managerPreparation?.find((entry) => entry?.slot === slot);
              return session && <ResultNote title={`${label} practice`} key={slot} body={describePractice(session)} />;
            })}
          </div>
        </article>

      </section>

      <ConditionReportPanel conditionReport={latestConditionReport} />

      {latestLiveResult && replay && Array.isArray(replay.lines) && Number.isInteger(replay.periods) && replay.periods >= regulationPeriods(latestLiveResult.competitionRulesId)
        ? <CompletedLiveReplay showCourt={latestLiveResult !== latestResult} key={latestLiveResult.fixtureId ?? `${latestLiveResult.homeTeamId}:${latestLiveResult.awayTeamId}`} game={latestLiveResult} teams={teams} />
        : <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Match summary</p>
            <h3>Play-by-play recap</h3>
          </div>
          {feedLines.length > 0 && <span className="chip">{recapComplete ? 'Complete' : autoFeed ? 'Replaying' : 'Paused'}</span>}
        </div>
        {feedLines.length > 1 && <div className="option-row" style={{ marginBottom: '0.75rem' }}>
          <button className="option-button" onClick={() => {
            if (recapComplete) setFeedIndex(0);
            setAutoFeed(recapComplete || !autoFeed);
          }}>{recapComplete ? 'Replay recap' : autoFeed ? 'Pause Feed' : 'Resume Feed'}</button>
          <button className="option-button" disabled={feedIndex === 0}
            onClick={() => { setAutoFeed(false); setFeedIndex(feedIndex - 1); }}>Previous</button>
          <button className="option-button" disabled={recapComplete}
            onClick={() => { setAutoFeed(false); setFeedIndex(feedIndex + 1); }}>Next</button>
        </div>}
        <div className="assistant-notes">
          {(feedLines.length ? feedLines.slice(0, feedIndex + 1) : ['No live commentary available for this result yet.']).map((line, index) => (
            <div className="assistant-note" key={`pbp-${index}`}>
              <strong>{index + 1}.</strong>
              <span>{line}</span>
            </div>
          ))}
        </div>
      </article>}

      <section className="result-grid result-report-section" id="report-box" tabIndex={-1} aria-label="Player box scores">
        <TeamBoxScorePanel boxScore={homeBoxScore} team={homeTeam} partial={!latestResult.homeBoxScore} />
        <TeamBoxScorePanel boxScore={awayBoxScore} team={awayTeam} partial={!latestResult.awayBoxScore} />
      </section>

      <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Results History</p>
            <h3>Recent games log</h3>
          </div>
          <span className="chip">{filteredHistory.length} games</span>
        </div>

        <div className="option-row" style={{ marginBottom: '1rem' }}>
          {(['My Team', 'All'] as const).map((option) => (
            <button
              className={historyFilter === option ? 'option-button active' : 'option-button'}
              key={option}
              onClick={() => setHistoryFilter(option)}
            >
              {option}
            </button>
          ))}
        </div>

        <div className="box-score-list full-box-score-list">
          {filteredHistory.slice(0, 20).map((result, index) => {
            const home = findTeam(result.homeTeamId, teams);
            const away = findTeam(result.awayTeamId, teams);
            const winnerTeam = findTeam(result.winnerTeamId, teams);
            const historyMargin = Math.abs(result.homeScore - result.awayScore);
            return (
              <div className="box-score-row" key={`${result.homeTeamId}-${result.awayTeamId}-${index}`}>
                <div>
                  <strong>{home.shortName} {result.homeScore} - {result.awayScore} {away.shortName}</strong>
                  <span>{winnerTeam.name} won · {getResultType(historyMargin)} · {result.matchupLabel}</span>
                </div>
              </div>
            );
          })}
        </div>
      </article>
    </section>
  );
}

type ConditionReportPanelProps = {
  conditionReport: PlayerConditionChange[];
};

function ConditionReportPanel({ conditionReport }: ConditionReportPanelProps) {
  const notableReports = [...conditionReport]
    .sort((a, b) => Number(Boolean(b.injury)) - Number(Boolean(a.injury)) || b.nextFatigue - a.nextFatigue)
    .slice(0, 8);

  return (
    <article className="panel result-detail-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Fitness & Injury Report</p>
          <h3>Post-game condition</h3>
        </div>
        <span className="chip">{conditionReport.length ? `${conditionReport.length} players` : 'No report'}</span>
      </div>

      <div className="box-score-list full-box-score-list">
        {notableReports.length > 0 ? notableReports.map((report) => (
          <div className="box-score-row result-condition-row" key={report.playerId}>
            <div>
              <strong>{report.playerName}</strong>
              <span>{report.injury ? `${report.injury.severity}: ${report.injury.type}` : `Fatigue change: ${report.fatigueChange > 0 ? '+' : ''}${report.fatigueChange}`}</span>
            </div>
            <StatBlock label="MIN" value={report.minutes} />
            <StatBlock label="FAT" value={report.nextFatigue} />
            <StatBlock label="FORM" value={report.nextForm} />
            <StatBlock label="MOR" value={report.nextMorale} />
          </div>
        )) : (
          <div className="box-score-row">
            <div>
              <strong>No condition report yet</strong>
              <span>Simulate one of your own games to generate player fatigue and injury notes.</span>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

type TeamBoxScorePanelProps = {
  boxScore: PlayerBoxScore[];
  team: Team;
  partial: boolean;
};

function TeamBoxScorePanel({ boxScore, team, partial }: TeamBoxScorePanelProps) {
  const sortedBoxScore = [...boxScore].sort((a, b) => b.points - a.points);
  const totalPoints = sortedBoxScore.reduce((total, player) => total + player.points, 0);
  const totalRebounds = sortedBoxScore.reduce((total, player) => total + player.rebounds, 0);
  const totalAssists = sortedBoxScore.reduce((total, player) => total + player.assists, 0);

  return (
    <article className="panel result-detail-panel result-player-box">
      <header><h3>{team.name}</h3>
        <span>{partial ? 'Recorded performers' : `${totalPoints} PTS · ${totalRebounds} REB · ${totalAssists} AST`}</span>
      </header>
      {sortedBoxScore.length > 0 ? <PlayerStatTable label={`${team.name} player box score`} rows={sortedBoxScore} /> : <p className="muted">This saved match has no recorded player totals.</p>}
    </article>
  );
}

function PlayerStatTable({ rows, label, showClub = false }: { rows: PlayerBoxScore[]; label: string; showClub?: boolean }) {
  return <StatsTable label={label} columns={['Player', 'MIN', 'PTS', 'REB', 'AST', 'PF']}>
    {rows.map(player => <tr key={player.playerId}>
      <th scope="row">{player.playerName}
        {showClub && <small>{player.teamName}</small>}
        {typeof player.isStarter === 'boolean' && <small>{player.isStarter ? 'Starter' : 'Bench'}</small>}
      </th>
      <td>{player.minutes ?? '—'}</td><td><strong>{player.points}</strong></td>
      <td>{player.rebounds}</td><td>{player.assists}</td><td>{player.personalFouls ?? '—'}</td>
    </tr>)}
  </StatsTable>;
}

type StatBlockProps = {
  label: string;
  value: number;
};

function StatBlock({ label, value }: StatBlockProps) {
  return (
    <div className="stat-block">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

type ResultNoteProps = {
  title: string;
  body: string;
};

function ResultNote({ title, body }: ResultNoteProps) {
  return (
    <div className="assistant-note">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}

function getResultType(margin: number) {
  if (margin <= 3) return 'Close Game';
  if (margin <= 9) return 'Competitive Win';
  if (margin <= 17) return 'Comfortable Win';
  return 'Statement Win';
}

function findTeam(teamId: string, teams: Team[]) {
  const team = teams.find((candidate) => candidate.id === teamId);

  if (!team) {
    throw new Error(`Team not found: ${teamId}`);
  }

  return team;
}


function CompletedLiveReplay({ game, teams, showCourt }: { showCourt: boolean; game: SimulatedGameResult; teams: Team[] }) {
  const replay = game.liveReplay!;
  const [period, setPeriod] = useState(Math.max(0, replay.periods - 1));
  const teamName = (id: string) => teams.find((team) => team.id === id)?.name ?? id;
  const label = livePeriodLabel(period,game.competitionRulesId);
  const events = replay.lines.filter((line) => typeof line === 'string' && line.startsWith(label + ' '));
  return <article className="panel result-detail-panel live-coaching" aria-label="Latest live replay">
    <div className="panel-header">
      <div>
        <p className="eyebrow">Latest Coach Live match</p>
        <h3>Play-by-play replay</h3>
        <p>{teamName(game.homeTeamId)} {game.homeScore}–{game.awayScore} {teamName(game.awayTeamId)}</p>
      </div>
      {showCourt && <SavedCourtReplay game={game} teams={teams}/>}
      <label>Period <select aria-label="Replay quarter" value={period} onChange={(event) => setPeriod(Number(event.target.value))}>
        {Array.from({ length: replay.periods }, (_, i) => <option key={i} value={i}>{livePeriodLabel(i,game.competitionRulesId)}</option>)}
      </select></label>
    </div>
    {events.length ? <ol className="live-feed" aria-label={`${label} play-by-play`} tabIndex={0}>
      {events.map((event, i) => <li key={i}>{event}</li>)}
    </ol> : <p>No saved plays for this period.</p>}
  </article>;
}
