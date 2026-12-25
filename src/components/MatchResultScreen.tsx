import { GameReportButton } from './GameReportButton';
import { ReplayButton } from './CourtReplay';
import { savedCourtGame } from './savedCourtGame';
import type { CourtGame } from './TacticalCourt';
import { calendarModeFor, regulationPeriods } from '../game/competitionRules';
import type { PressLine } from '../game/broadcast';
import type { ClubBook } from '../game/clubStory';
import type { CareerHistory } from '../types/careerSave';
import { PostgameInterview } from './PostgameInterview';
import { ChartColumn, MessagesSquare, Table2 } from 'lucide-react';
import { describeIntervalTalk, talkOptions } from '../game/intervalTalks';
import { livePeriodLabel } from '../game/liveCoaching';
import { MatchAnalysisPanel } from './MatchAnalysisPanel';
import { StaffMatchReviews } from './StaffMatchReviews';
import type { StaffDepartment } from '../game/staffDepartment';
import { PlaybookReportPanel } from './PlaybookReportPanel';
import { ResultScorecard, ResultShotMaps } from './ResultScorecard';
import { TeamBoxScorePanel } from './TeamBoxScorePanel';
import { PlayerPortrait } from './PlayerPortrait';
import { shotZones, zoneLabels } from '../game/playerSkills';
import { describePractice, PRACTICE_SLOTS, practiceSlotLabel } from '../game/managerRoutine';
import { useEffect, useMemo, useState } from 'react';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { PlayerConditionChange, Team } from '../types/basketball';

type MatchResultScreenProps = {
  clubBook: ClubBook; history: CareerHistory; season: number;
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

export function MatchResultScreen({ clubBook, history, season, onPressReply, focusMode, latestConditionReport, latestResult, latestLiveResult, results, selectedTeamId, teams, openTactics, openStaff, reportDepartment, requestReview }: MatchResultScreenProps) {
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
  const recording = useMemo(() => latestLiveResult ? savedCourtGame(latestLiveResult, teams) : undefined, [latestLiveResult, teams]);
  const currentFilm = latestLiveResult === latestResult ? recording : undefined;
  const currentReplay = hasReplay(latestResult) ? latestResult : null;
  const priorReplay = hasReplay(latestLiveResult) && latestLiveResult !== currentReplay &&
    (!latestLiveResult.fixtureId || latestLiveResult.fixtureId !== latestResult?.fixtureId) ? latestLiveResult : null;
  const recapComplete = feedIndex >= feedLines.length - 1;

  useEffect(() => {
    if (currentReplay || !autoFeed || feedLines.length <= 1 || feedIndex >= feedLines.length - 1) return;
    const timer = window.setTimeout(() => setFeedIndex((current) => Math.min(feedLines.length - 1, current + 1)), 900);
    return () => window.clearTimeout(timer);
  }, [autoFeed, feedIndex, feedLines.length, currentReplay]);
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
            <p className="muted">Play or simulate a game from the dashboard to see the score and stats.</p>
          </div>
          <span className="chip">Awaiting tip-off</span>
        </div>

      </section>
    );
  }

  const homeTeam = findTeam(latestResult.homeTeamId, teams);
  const awayTeam = findTeam(latestResult.awayTeamId, teams);
  const teamFouls = latestResult.teamFouls;
  const managedExceptions = latestResult.workloadExceptions?.filter(row =>
    (row.side === 'home' ? latestResult.homeTeamId : latestResult.awayTeamId) === selectedTeamId) ?? [];
  const homeBoxScore = latestResult.homeBoxScore ?? latestResult.topPerformers.filter((player) => player.teamId === homeTeam.id);
  const awayBoxScore = latestResult.awayBoxScore ?? latestResult.topPerformers.filter((player) => player.teamId === awayTeam.id);

  return (
    <section className="match-result-screen">
      <ResultScorecard game={latestResult} home={homeTeam} away={awayTeam} recording={currentFilm} />
      <nav className="result-report-links" aria-label="Match report sections">
        {currentFilm && <ReplayButton game={currentFilm} />}
        <a href="#report-scoring"><ChartColumn aria-hidden="true" />Scoring breakdown</a>
        <a href="#report-staff"><MessagesSquare aria-hidden="true" />Staff reviews</a>
        <a href="#report-box"><Table2 aria-hidden="true" />Player box scores</a>
      </nav>
      <PostgameInterview book={clubBook} history={history} season={season} game={latestResult}
        team={homeTeam.id === selectedTeamId ? homeTeam : awayTeam} opponent={homeTeam.id === selectedTeamId ? awayTeam : homeTeam}
        onAnswer={line => onPressReply(latestResult, line)} />
      <section className="result-grid result-report-section" id="report-box" tabIndex={-1} aria-label="Player box scores">
        <TeamBoxScorePanel boxScore={homeBoxScore} team={homeTeam} partial={!latestResult.homeBoxScore} />
        <TeamBoxScorePanel boxScore={awayBoxScore} team={awayTeam} partial={!latestResult.awayBoxScore} />
      </section>

      <div className="report-columns">
        <div className="result-report-section" id="report-scoring" tabIndex={-1}>
          <MatchAnalysisPanel game={latestResult} selectedTeamId={selectedTeamId} homeTeam={homeTeam} awayTeam={awayTeam} />
        </div>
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
            {latestResult.timeoutGrants?.length ? <ResultNote title="Charged timeouts"
              body={latestResult.timeoutGrants.map(g=>`${livePeriodLabel(g.period,latestResult.competitionRulesId)} · ${g.remaining}:00 (${g.reason})`).join(' / ')} /> : null}
            {latestResult.intervalTalks?.map(talk => <ResultNote key={talk.afterPeriod}
              title={`Team talk after ${livePeriodLabel(talk.afterPeriod, latestResult.competitionRulesId)} · ${talkOptions[talk.tone].label}`}
              body={describeIntervalTalk(talk)} />)}
            {latestResult.secondHalfPace && <ResultNote title="Second-half pace"
              body={`${homeTeam.shortName} · ${latestResult.secondHalfPace.home} / ${awayTeam.shortName} · ${latestResult.secondHalfPace.away}`} />}
            {teamFouls && <ResultNote title={`Team fouls (${homeTeam.shortName}–${awayTeam.shortName})`}
              body={teamFouls.home.map((count, index) => `Q${index + 1}${index === 3 && latestResult.overtime ? ' + OT' : ''} · ${count}–${teamFouls.away[index]}`).join(' / ')} />}
            {Array.isArray(latestResult.managerPreparation) && PRACTICE_SLOTS.map(({ slot }) => {
              const session = latestResult.managerPreparation?.find((entry) => entry?.slot === slot);
              // Named as this career's calendar names it: a weekday in Britain, a prep slot elsewhere.
              return session && <ResultNote title={`${practiceSlotLabel(slot, calendarModeFor(history.competitionRulesId))} practice`} key={slot} body={describePractice(session)} />;
            })}
          </div>
        </article>
      </div>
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
      <ConditionReportPanel conditionReport={latestConditionReport} team={homeTeam.id === selectedTeamId ? homeTeam : awayTeam} />
      <div className="report-columns">
        <div className="result-report-section" id="report-staff" tabIndex={-1}>
          <StaffMatchReviews game={latestResult} teamId={selectedTeamId} department={reportDepartment}
            request={(staffIds) => requestReview(latestResult, staffIds)} openTactics={openTactics} openStaff={openStaff} />
        </div>
        <PlaybookReportPanel game={latestResult} teamId={selectedTeamId} openTactics={openTactics} />
      </div>

      {currentReplay
        ? <CompletedLiveReplay key={currentReplay.fixtureId ?? `${currentReplay.homeTeamId}:${currentReplay.awayTeamId}`} game={currentReplay} teams={teams} />
        : <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Match summary</p>
            <h3>Play-by-play recap</h3>
          </div>
          {feedLines.length > 0 && <span className="chip">{recapComplete ? 'Complete' : autoFeed ? 'Replaying' : 'Paused'}</span>}
        </div>
        {feedLines.length > 1 && <div className="page-actions">
          <button className="option-button" onClick={() => {
            if (recapComplete) setFeedIndex(0);
            setAutoFeed(recapComplete || !autoFeed);
          }}>{recapComplete ? 'Replay recap' : autoFeed ? 'Pause Feed' : 'Resume Feed'}</button>
          <button className="option-button" disabled={feedIndex === 0}
            onClick={() => { setAutoFeed(false); setFeedIndex(feedIndex - 1); }}>Previous</button>
          <button className="option-button" disabled={recapComplete}
            onClick={() => { setAutoFeed(false); setFeedIndex(feedIndex + 1); }}>Next</button>
        </div>}
        {feedLines.length ? <ol className="recap-list">{feedLines.slice(0, feedIndex + 1).map((line, index) => <li key={`pbp-${index}`}>{line}</li>)}</ol>
          : <p className="muted">No play-by-play was saved for this game.</p>}
      </article>}

      {priorReplay && <details className="panel">
        <summary>Last coached game · {findTeam(priorReplay.homeTeamId, teams).shortName} {priorReplay.homeScore}–{priorReplay.awayScore} {findTeam(priorReplay.awayTeamId, teams).shortName}</summary>
        <CompletedLiveReplay recording={recording} key={priorReplay.fixtureId ?? `${priorReplay.homeTeamId}:${priorReplay.awayTeamId}`} game={priorReplay} teams={teams} archived />
      </details>}

      <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Results History</p>
            <h3>Recent games log</h3>
          </div>
          <span className="chip">{filteredHistory.length} {filteredHistory.length === 1 ? 'game' : 'games'}</span>
        </div>

        <div className="option-row" role="group" aria-label="Which games to list">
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
                <GameReportButton game={result} teams={teams} />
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
  team: Team;
};

function ConditionReportPanel({ conditionReport, team }: ConditionReportPanelProps) {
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

      {notableReports.length > 0 ? <ul className="condition-list">
        {notableReports.map((report) => {
          const player = team.roster.find((one) => one.id === report.playerId);
          return <li key={report.playerId} data-hurt={report.injury ? true : undefined}>
            {player && <PlayerPortrait player={player} team={team} compact decorative />}
            <div>
              <strong>{report.playerName}</strong>
              <span>{report.injury ? `${report.injury.severity}: ${report.injury.type}` : `Fatigue ${report.fatigueChange > 0 ? '+' : ''}${report.fatigueChange}`}</span>
            </div>
            <StatBlock label="Min" value={report.minutes} />
            <StatBlock label="Fatigue" value={report.nextFatigue} />
            <StatBlock label="Form" value={report.nextForm} />
            <StatBlock label="Morale" value={report.nextMorale} />
          </li>;
        })}
      </ul> : <p className="muted">No condition report yet. Play one of your own games to see fatigue and injuries here.</p>}
    </article>
  );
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


function hasReplay(game: SimulatedGameResult | null | undefined): game is SimulatedGameResult {
  const replay = game?.liveReplay;
  return Boolean(game && replay && Array.isArray(replay.lines) && Number.isInteger(replay.periods) && replay.periods >= regulationPeriods(game.competitionRulesId));
}

function CompletedLiveReplay({ game, teams, recording, archived = false }: { recording?: CourtGame; game: SimulatedGameResult; teams: Team[]; archived?: boolean }) {
  const replay = game.liveReplay!;
  const [period, setPeriod] = useState(Math.max(0, replay.periods - 1));
  const teamName = (id: string) => teams.find((team) => team.id === id)?.name ?? id;
  const label = livePeriodLabel(period,game.competitionRulesId);
  const events = replay.lines.filter((line) => typeof line === 'string' && line.startsWith(label + ' '));
  return <article className="panel result-detail-panel live-coaching" aria-label={archived ? "Previous coached game replay" : "Latest live replay"}>
    <div className="panel-header">
      <div>
        <p className="eyebrow">{archived ? "Previous game" : "This game"}</p>
        <h3>Play-by-play replay</h3>
        <p>{teamName(game.homeTeamId)} {game.homeScore}–{game.awayScore} {teamName(game.awayTeamId)}</p>
      </div>
      {recording && <ReplayButton game={recording} />}
      <label>Period <select aria-label="Replay quarter" value={period} onChange={(event) => setPeriod(Number(event.target.value))}>
        {Array.from({ length: replay.periods }, (_, i) => <option key={i} value={i}>{livePeriodLabel(i,game.competitionRulesId)}</option>)}
      </select></label>
    </div>
    {recording && <ResultShotMaps game={game} home={recording.home} away={recording.away} recording={recording} />}
    {events.length ? <ol className="live-feed" aria-label={`${label} play-by-play`} tabIndex={0}>
      {events.map((event, i) => <li key={i}>{event}</li>)}
    </ol> : <p>No saved plays for this period.</p>}
  </article>;
}
