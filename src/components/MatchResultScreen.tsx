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
  results: SimulatedGameResult[];
  selectedTeamId: string;
  teams: Team[];
};

export function MatchResultScreen({ focusMode, latestConditionReport, latestResult, results, selectedTeamId, teams }: MatchResultScreenProps) {
  const [historyFilter, setHistoryFilter] = useState<'All' | 'My Team'>(focusMode === 'League' ? 'All' : 'My Team');
  const [feedIndex, setFeedIndex] = useState(0);
  const [autoFeed, setAutoFeed] = useState(true);
  useEffect(() => {
    setHistoryFilter(focusMode === 'League' ? 'All' : 'My Team');
  }, [focusMode]);
  useEffect(() => {
    setFeedIndex(0);
    setAutoFeed(true);
  }, [latestResult?.homeTeamId, latestResult?.awayTeamId, latestResult?.homeScore, latestResult?.awayScore]);

  const feedLines = latestResult?.playByPlay ?? [];

  useEffect(() => {
    if (!autoFeed || feedLines.length <= 1 || feedIndex >= feedLines.length - 1) return;
    const timer = window.setTimeout(() => setFeedIndex((current) => Math.min(feedLines.length - 1, current + 1)), 900);
    return () => window.clearTimeout(timer);
  }, [autoFeed, feedIndex, feedLines.length]);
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
  const homeBoxScore = latestResult.homeBoxScore ?? latestResult.topPerformers.filter((player) => player.teamId === homeTeam.id);
  const awayBoxScore = latestResult.awayBoxScore ?? latestResult.topPerformers.filter((player) => player.teamId === awayTeam.id);
  const factors = getMatchFactors(homeBoxScore, awayBoxScore, homeTeam.id === selectedTeamId ? 'home' : awayTeam.id === selectedTeamId ? 'away' : 'neutral');
  const expandedFactors = getExpandedFactors(homeBoxScore, awayBoxScore, homeTeam.shortName, awayTeam.shortName);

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

      {latestResult.firstHalf && latestResult.secondHalf && (
        <article className="panel" aria-label="Score by period">
          <h3>Score by period</h3>
          <p>Half-time: {latestResult.firstHalf.homeScore}–{latestResult.firstHalf.awayScore}</p>
          <p>Second half: {latestResult.secondHalf.homeScore}–{latestResult.secondHalf.awayScore}
            {latestResult.secondHalfPace && (
              <> · {homeTeam.shortName}: {latestResult.secondHalfPace.home} pace · {awayTeam.shortName}: {latestResult.secondHalfPace.away} pace</>
            )}
          </p>
          {latestResult.overtime && <p>Overtime: {latestResult.overtime.homeScore}–{latestResult.overtime.awayScore}</p>}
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
        <SummaryCard label="Result Type" value={resultType} helper={getResultTypeHelper(margin)} />
        <SummaryCard label="Top Scorer" value={topPerformer?.playerName ?? '—'} helper={topPerformer ? `${topPerformer.points} PTS · ${topPerformer.teamName}` : 'No box score'} />
        <SummaryCard label="Matchup Read" value={latestResult.matchupLabel} helper="Pre-game simulation read" />
      </section>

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
              <p className="eyebrow">Report</p>
              <h3>Match notes</h3>
            </div>
            <span className="chip">Assistant</span>
          </div>

          <div className="assistant-notes">
            <ResultNote title="Result read" body={`${winner.name} beat ${loser.name} by ${margin}. ${getResultTypeHelper(margin)}`} />
            <ResultNote title="Player spotlight" body={topPerformer ? `${topPerformer.playerName} led the game with ${topPerformer.points} points, ${topPerformer.rebounds} rebounds and ${topPerformer.assists} assists.` : 'No standout performer was recorded.'} />
            <ResultNote title="Box score" body="Full player scoring, minutes, rebounding and assist totals are stored for newly simulated games." />
            {Array.isArray(latestResult.managerPreparation) && PRACTICE_SLOTS.map(({ slot, label }) => {
              const session = latestResult.managerPreparation?.find((entry) => entry?.slot === slot);
              return session && <ResultNote title={`${label} practice`} key={slot} body={describePractice(session)} />;
            })}
          </div>
        </article>

        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Match Factors</p>
              <h3>Why this happened</h3>
            </div>
            <span className="chip">Analysis</span>
          </div>
          <div className="assistant-notes">
            {factors.map((factor) => (
              <ResultNote key={factor.title} title={factor.title} body={factor.body} />
            ))}
          </div>
        </article>

        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Advanced Notes</p>
              <h3>Deeper game split</h3>
            </div>
            <span className="chip">Expanded</span>
          </div>
          <div className="assistant-notes">
            {expandedFactors.map((factor) => (
              <ResultNote key={factor.title} title={factor.title} body={factor.body} />
            ))}
          </div>
        </article>
      </section>

      <ConditionReportPanel conditionReport={latestConditionReport} />

      <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Live Match Feed</p>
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
      </article>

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

function getLineupPoints(boxScore: PlayerBoxScore[]) {
  if (boxScore.length === 0 || boxScore.some((player) => typeof player.isStarter !== 'boolean')) return null;
  return boxScore.reduce((total, player) => {
    total[player.isStarter ? 'starters' : 'bench'] += player.points;
    return total;
  }, { starters: 0, bench: 0 });
}

function getExpandedFactors(
  homeBoxScore: PlayerBoxScore[],
  awayBoxScore: PlayerBoxScore[],
  homeShortName: string,
  awayShortName: string,
) {
  const homeLineup = getLineupPoints(homeBoxScore);
  const awayLineup = getLineupPoints(awayBoxScore);
  const homeAssistTotal = homeBoxScore.reduce((sum, player) => sum + player.assists, 0);
  const awayAssistTotal = awayBoxScore.reduce((sum, player) => sum + player.assists, 0);
  const homeReboundTotal = homeBoxScore.reduce((sum, player) => sum + player.rebounds, 0);
  const awayReboundTotal = awayBoxScore.reduce((sum, player) => sum + player.rebounds, 0);

  return [
    {
      title: 'Bench Impact',
      body: homeLineup && awayLineup
        ? `${homeShortName} bench ${homeLineup.bench} pts vs ${awayShortName} bench ${awayLineup.bench} pts. Starter scoring: ${homeLineup.starters}-${awayLineup.starters}.`
        : 'Starting lineups were not stored for this older result.',
    },
    {
      title: 'Ball Movement',
      body: `Assist totals were ${homeAssistTotal}-${awayAssistTotal}. The side with cleaner passing often controlled shot quality late.`,
    },
    {
      title: 'Glass Battle',
      body: `Rebounds finished ${homeReboundTotal}-${awayReboundTotal}. Second-chance control likely influenced momentum swings.`,
    },
  ];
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
      <TeamLogo teamId={team.id} teamName={team.name} logoSrc={team.logoUrl ?? team.miniLogoUrl} size={58} decorative />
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
              <span>{report.note}</span>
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
        <span>{player.teamName}{typeof player.isStarter === 'boolean' ? (player.isStarter ? ' · Starter' : ' · Bench') : ''}</span>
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

function getResultTypeHelper(margin: number) {
  if (margin <= 3) return 'A one-possession finish with late-game pressure.';
  if (margin <= 9) return 'A competitive game decided by execution and composure.';
  if (margin <= 17) return 'A controlled win with clear separation.';
  return 'A dominant performance and a major confidence boost.';
}

function findTeam(teamId: string, teams: Team[]) {
  const team = teams.find((candidate) => candidate.id === teamId);

  if (!team) {
    throw new Error(`Team not found: ${teamId}`);
  }

  return team;
}

function getMatchFactors(homeBoxScore: PlayerBoxScore[], awayBoxScore: PlayerBoxScore[], userSide: 'home' | 'away' | 'neutral') {
  const homeRebounds = homeBoxScore.reduce((sum, player) => sum + player.rebounds, 0);
  const awayRebounds = awayBoxScore.reduce((sum, player) => sum + player.rebounds, 0);
  const homeAssists = homeBoxScore.reduce((sum, player) => sum + player.assists, 0);
  const awayAssists = awayBoxScore.reduce((sum, player) => sum + player.assists, 0);
  const homeLineup = getLineupPoints(homeBoxScore);
  const awayLineup = getLineupPoints(awayBoxScore);
  const sideLabel = userSide === 'home' ? 'your team' : userSide === 'away' ? 'your team (away)' : 'the selected side';

  return [
    {
      title: 'Rebounding Battle',
      body: `${homeRebounds >= awayRebounds ? 'Home side' : 'Away side'} won rebounds ${homeRebounds}-${awayRebounds}. Extra possessions often decide close games.`,
    },
    {
      title: 'Ball Movement',
      body: `${homeAssists >= awayAssists ? 'Home side' : 'Away side'} created better assist flow (${homeAssists}-${awayAssists}), indicating cleaner shot generation.`,
    },
    {
      title: 'Bench Impact',
      body: !homeLineup || !awayLineup
        ? 'Starting lineups were not stored for this older result.'
        : homeLineup.bench === awayLineup.bench
          ? `The benches tied on ${homeLineup.bench} points.`
          : `${homeLineup.bench > awayLineup.bench ? 'Home bench' : 'Away bench'} outscored the other second unit. Home–away bench points: ${homeLineup.bench}–${awayLineup.bench}. Monitor this for ${sideLabel}.`,
    },
  ];
}
