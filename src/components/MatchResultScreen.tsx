import { livePeriodLabel } from '../game/liveCoaching';
import { MatchAnalysisPanel } from './MatchAnalysisPanel';
import { StaffMatchReviews } from './StaffMatchReviews';
import type { StaffDepartment } from '../game/staffDepartment';
import { PlaybookReportPanel } from './PlaybookReportPanel';
import { TeamLogo } from './TeamLogo';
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
  requestReview: (game: SimulatedGameResult, staffIds: string[]) => void;
};

export function MatchResultScreen({ focusMode, latestConditionReport, latestResult, latestLiveResult, results, selectedTeamId, teams, openTactics, openStaff, reportDepartment, requestReview }: MatchResultScreenProps) {
  const [historyFilter, setHistoryFilter] = useState<'All' | 'My Team'>(focusMode === 'League' ? 'All' : 'My Team');
  const [feedIndex, setFeedIndex] = useState(0);
  const [autoFeed, setAutoFeed] = useState(true);
  useEffect(() => {
    setHistoryFilter(focusMode === 'League' ? 'All' : 'My Team');
  }, [focusMode]);
  useEffect(() => {
    setFeedIndex(0);
    setAutoFeed(true);
  }, [latestResult?.fixtureId, latestResult?.homeTeamId, latestResult?.awayTeamId, latestResult?.homeScore, latestResult?.awayScore]);

  const feedLines = latestResult?.playByPlay ?? [];
  const replay = latestLiveResult?.liveReplay;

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

  const homeTeam = findTeam(latestResult.homeTeamId, teams);
  const awayTeam = findTeam(latestResult.awayTeamId, teams);
  const winner = findTeam(latestResult.winnerTeamId, teams);
  const loser = latestResult.winnerTeamId === homeTeam.id ? awayTeam : homeTeam;
  const margin = Math.abs(latestResult.homeScore - latestResult.awayScore);
  const resultType = getResultType(margin);
  const sortedPerformers = [...latestResult.topPerformers].sort((a, b) => b.points - a.points);
  const topPerformer = sortedPerformers[0];
  const teamFouls = latestResult.teamFouls;
  const managedExceptions = latestResult.workloadExceptions?.filter(row =>
    (row.side === 'home' ? latestResult.homeTeamId : latestResult.awayTeamId) === selectedTeamId) ?? [];
  const homeBoxScore = latestResult.homeBoxScore ?? latestResult.topPerformers.filter((player) => player.teamId === homeTeam.id);
  const awayBoxScore = latestResult.awayBoxScore ?? latestResult.topPerformers.filter((player) => player.teamId === awayTeam.id);

  return (
    <section className="match-result-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Match Centre</p>
          <h3>{winner.name} win</h3>
          <p className="muted">{latestResult.summary}</p>
        </div>
        <span className="chip">{resultType}</span>
      </div>

      <article className="panel result-hero-panel">
        <div className="result-score-layout">
          <ResultTeam team={homeTeam} score={latestResult.homeScore} />
          <div className="result-centre-label">
            <span>{resultType}</span>
            <strong>{margin}</strong>
            <span>POINT MARGIN</span>
          </div>
          <ResultTeam team={awayTeam} score={latestResult.awayScore} align="right" />
        </div>
      </article>

      {latestResult.neutralVenue && <p className="muted">Neutral court · No home advantage</p>}
      <MatchAnalysisPanel game={latestResult} selectedTeamId={selectedTeamId} homeTeam={homeTeam}
        awayTeam={awayTeam} />
      <StaffMatchReviews game={latestResult} teamId={selectedTeamId} department={reportDepartment}
        request={(staffIds) => requestReview(latestResult, staffIds)} openTactics={openTactics} openStaff={openStaff} />
      <PlaybookReportPanel game={latestResult} teamId={selectedTeamId} openTactics={openTactics} />

      {latestResult.firstHalf && latestResult.secondHalf && (
        <article className="panel" aria-label="Score by period">
          <h3>Score by period</h3>
          {latestResult.quarterScores && <p aria-label="Regulation quarter scores">{latestResult.quarterScores.map((period, index) =>
            `Q${index + 1}: ${period.homeScore}–${period.awayScore}`).join(' · ')}</p>}
          {teamFouls && <p aria-label="Team fouls by period">Team fouls ({homeTeam.shortName}–{awayTeam.shortName}):{' '}
            {teamFouls.home.map((count, index) =>
              `Q${index + 1}${index === 3 && latestResult.overtime ? ' + OT' : ''}: ${count}–${teamFouls.away[index]}`).join(' · ')}</p>}
          <p>Half-time: {latestResult.firstHalf.homeScore}–{latestResult.firstHalf.awayScore}</p>
          <p>Second half: {latestResult.secondHalf.homeScore}–{latestResult.secondHalf.awayScore}
            {latestResult.secondHalfPace && (
              <> · {homeTeam.shortName}: {latestResult.secondHalfPace.home} pace · {awayTeam.shortName}: {latestResult.secondHalfPace.away} pace</>
            )}
          </p>
          {latestResult.overtimePeriods?.length
            ? <p aria-label="Overtime scoring">{latestResult.overtimePeriods.map((period, index) =>
              `OT${index + 1}: ${period.homeScore}–${period.awayScore}`).join(' · ')}</p>
            : latestResult.overtime && <p>Overtime: {latestResult.overtime.homeScore}–{latestResult.overtime.awayScore}</p>}
        </article>
      )}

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

      <section className="league-summary-grid">
        <SummaryCard label="Winner" value={winner.shortName} helper={`${winner.name} by ${margin}`} />
        <SummaryCard label="Result Type" value={resultType} helper={`${margin}-point margin`} />
        <SummaryCard label="Top Scorer" value={topPerformer?.playerName ?? '—'} helper={topPerformer ? `${topPerformer.points} PTS · ${topPerformer.teamName}` : 'No box score'} />
        <SummaryCard label="Matchup Read" value={latestResult.matchupLabel} helper="Pre-game simulation read" />
      </section>

      {managedExceptions.length > 0 && <section className="panel" aria-label="Workload exceptions">
        <h4>Workload exceptions</h4>
        <ul>{managedExceptions.map(row => <li key={row.playerId + row.cause + row.cap}>
          {row.playerName}: {row.minutes} min on a {row.cap} min limit · {row.cause}
        </li>)}</ul>
      </section>}
      <section className="result-grid">
        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Top Performers</p>
              <h3>Game leaders</h3>
            </div>
            <span className="chip">Top 5</span>
          </div>

          <div className="box-score-list">
            {sortedPerformers.map((player) => (
              <BoxScoreRow player={player} key={player.playerId} />
            ))}
          </div>
        </article>

        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Game records</p>
              <h3>Match facts and preparation</h3>
            </div>
          </div>

          <div className="assistant-notes">
            <ResultNote title="Final result" body={`${winner.name} beat ${loser.name} by ${margin}.`} />
            <ResultNote title="Top scorer" body={topPerformer ? `${topPerformer.playerName} led the game with ${topPerformer.points} points, ${topPerformer.rebounds} rebounds and ${topPerformer.assists} assists.` : 'No scoring leader was recorded.'} />
            <ResultNote title="Box score" body="Full player scoring, minutes, rebounding and assist totals are stored for newly simulated games." />
            {Array.isArray(latestResult.managerPreparation) && PRACTICE_SLOTS.map(({ slot, label }) => {
              const session = latestResult.managerPreparation?.find((entry) => entry?.slot === slot);
              return session && <ResultNote title={`${label} practice`} key={slot} body={describePractice(session)} />;
            })}
          </div>
        </article>

      </section>

      <ConditionReportPanel conditionReport={latestConditionReport} />

      {latestLiveResult && replay && Array.isArray(replay.lines) && Number.isInteger(replay.periods) && replay.periods >= 4
        ? <CompletedLiveReplay key={latestLiveResult.fixtureId ?? `${latestLiveResult.homeTeamId}:${latestLiveResult.awayTeamId}`} game={latestLiveResult} teams={teams} />
        : <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Match summary</p>
            <h3>Play-by-play recap</h3>
          </div>
          <span className="chip">{autoFeed ? 'Live' : 'Paused'}</span>
        </div>
        <div className="option-row" style={{ marginBottom: '0.75rem' }}>
          <button className="option-button" onClick={() => setAutoFeed((current) => !current)}>{autoFeed ? 'Pause Feed' : 'Resume Feed'}</button>
          <button className="option-button" onClick={() => setFeedIndex((current) => Math.max(0, current - 1))}>Previous</button>
          <button className="option-button" onClick={() => setFeedIndex((current) => Math.min(feedLines.length - 1, current + 1))}>Next</button>
        </div>
        <div className="assistant-notes">
          {(feedLines.length ? feedLines.slice(0, feedIndex + 1) : ['No live commentary available for this result yet.']).map((line, index) => (
            <div className="assistant-note" key={`pbp-${index}`}>
              <strong>{index + 1}.</strong>
              <span>{line}</span>
            </div>
          ))}
        </div>
      </article>}

      <section className="result-grid">
        <TeamBoxScorePanel boxScore={homeBoxScore} team={homeTeam} />
        <TeamBoxScorePanel boxScore={awayBoxScore} team={awayTeam} />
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

function SummaryCard({ label, value, helper }: { label: string; value: string; helper: string }) {
  return (
    <article className="panel league-summary-card">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      <span className="muted">{helper}</span>
    </article>
  );
}

type ResultTeamProps = {
  align?: 'left' | 'right';
  score: number;
  team: Team;
};

function ResultTeam({ align = 'left', score, team }: ResultTeamProps) {
  return (
    <div className={align === 'right' ? 'result-team right' : 'result-team'}>
      <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl ?? team.miniLogoUrl} size={58} decorative />
      <div>
        <strong>{team.name}</strong>
        <span>{team.city}</span>
      </div>
      <em>{score}</em>
    </div>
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
          <div className="box-score-row" key={report.playerId}>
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
};

function TeamBoxScorePanel({ boxScore, team }: TeamBoxScorePanelProps) {
  const sortedBoxScore = [...boxScore].sort((a, b) => b.points - a.points);
  const totalPoints = sortedBoxScore.reduce((total, player) => total + player.points, 0);
  const totalRebounds = sortedBoxScore.reduce((total, player) => total + player.rebounds, 0);
  const totalAssists = sortedBoxScore.reduce((total, player) => total + player.assists, 0);

  return (
    <article className="panel result-detail-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Team Box Score</p>
          <h3>{team.shortName} players</h3>
        </div>
        <span className="chip">{totalPoints} PTS · {totalRebounds} REB · {totalAssists} AST</span>
      </div>

      <div className="box-score-list full-box-score-list">
        {sortedBoxScore.length > 0 ? sortedBoxScore.map((player) => (
          <BoxScoreRow player={player} key={player.playerId} />
        )) : (
          <div className="box-score-row">
            <div>
              <strong>Legacy result</strong>
              <span>This saved match was created before full box scores existed.</span>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

type BoxScoreRowProps = {
  player: PlayerBoxScore;
};

function BoxScoreRow({ player }: BoxScoreRowProps) {
  return (
    <div className="box-score-row">
      <div>
        <strong>{player.playerName}</strong>
        <span>{player.teamName}{typeof player.isStarter === 'boolean' ? (player.isStarter ? ' · Starter' : ' · Bench') : ''}{player.personalFouls !== undefined ? ` · ${player.personalFouls} PF` : ''}</span>
      </div>
      <StatBlock label="MIN" value={player.minutes ?? 0} />
      <StatBlock label="PTS" value={player.points} />
      <StatBlock label="REB" value={player.rebounds} />
      <StatBlock label="AST" value={player.assists} />
    </div>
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


function CompletedLiveReplay({ game, teams }: { game: SimulatedGameResult; teams: Team[] }) {
  const replay = game.liveReplay!;
  const [period, setPeriod] = useState(Math.max(0, replay.periods - 1));
  const teamName = (id: string) => teams.find((team) => team.id === id)?.name ?? id;
  const label = livePeriodLabel(period);
  const events = replay.lines.filter((line) => typeof line === 'string' && line.startsWith(label + ' '));
  return <article className="panel result-detail-panel live-coaching" aria-label="Latest live replay">
    <div className="panel-header">
      <div>
        <p className="eyebrow">Latest Coach Live match</p>
        <h3>Play-by-play replay</h3>
        <p>{teamName(game.homeTeamId)} {game.homeScore}–{game.awayScore} {teamName(game.awayTeamId)}</p>
      </div>
      <label>Quarter <select aria-label="Replay quarter" value={period} onChange={(event) => setPeriod(Number(event.target.value))}>
        {Array.from({ length: replay.periods }, (_, i) => <option key={i} value={i}>{livePeriodLabel(i)}</option>)}
      </select></label>
    </div>
    {events.length ? <ol className="live-feed" aria-label={`${label} play-by-play`} tabIndex={0}>
      {events.map((event, i) => <li key={i}>{event}</li>)}
    </ol> : <p>No saved plays for this period.</p>}
  </article>;
}
