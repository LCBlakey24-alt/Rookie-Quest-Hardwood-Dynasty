import { useRef, useState } from 'react';
import type { LeagueKey } from '../data/competitions';
import { fixtureDate, fixtureIsoDate, restBetweenFixtures, scheduledRoundDay } from '../game/fixtureCalendar';
import { coversFixture } from '../game/seasonProgress';
import { FullMonthCalendar } from './FullMonthCalendar';
import { TeamLogo } from './TeamLogo';
import type { Fixture, Team } from '../types/basketball';
import type { SimulatedGameResult } from '../game/simulateGame';

type ScheduleScreenProps = {
  currentRound: number;
  fixtures: Fixture[];
  focusMode: 'My Team' | 'League';
  results: SimulatedGameResult[];
  selectedTeamId: string;
  teams: Team[];
  totalRounds: number;
  leagueName: LeagueKey;
  season: number;
  today?: number;
  onPlanTraining?: (day: number) => void;
  onPlanFixture?: (id: string) => void;
};

export function ScheduleScreen({ currentRound, fixtures, focusMode, results, selectedTeamId, teams, totalRounds, leagueName, season, today, onPlanTraining, onPlanFixture }: ScheduleScreenProps) {
  const [mode, setMode] = useState<'list' | 'month'>('list');
  const nextRow = useRef<HTMLElement | null>(null);
  const groupedFixtures = groupFixturesByRound(fixtures);
  const dated = (round: number) => scheduledRoundDay(leagueName, season, round);
  const byId = new Map<string, SimulatedGameResult>();
  const olderResults: SimulatedGameResult[] = [];
  for (const result of results) {
    if (!result.fixtureId) olderResults.push(result);
    else if (!byId.has(result.fixtureId)) byId.set(result.fixtureId, result);
  }
  const resultFor = (fixture: Fixture) => byId.get(fixture.id) ?? olderResults.find((result) => coversFixture(result, fixture));
  const countPlayed = (games: Fixture[]) => games.filter(resultFor).length;
  const playedCount = countPlayed(fixtures);
  const nextFixture = fixtures.find((fixture) => !resultFor(fixture));
  const latestResult = focusMode === 'My Team'
    ? [...results].reverse().find((result) => result.homeTeamId === selectedTeamId || result.awayTeamId === selectedTeamId) ?? null
    : results.at(-1) ?? null;
  const currentRoundFixtures = fixtures.filter((fixture) => fixture.round === currentRound);
  const currentRoundPlayed = countPlayed(currentRoundFixtures);
  const nextDate = nextFixture && dated(nextFixture.round);
  const latestFixture = latestResult && fixtures.find((fixture) => resultFor(fixture) === latestResult);
  const latestDate = latestFixture ? dated(latestFixture.round) : undefined;

  return (
    <section className="schedule-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Season Schedule</p>
          <h3>{focusMode === 'My Team' ? 'My team schedule' : `${leagueName} regular season`}</h3>
          <p className="muted">{focusMode === 'My Team' ? 'Your club’s regular-season dates, results and turnaround between games.' : 'Scheduled dates and results for every regular-season round.'}</p>
        </div>
        <span className="chip">{playedCount}/{fixtures.length} games played</span>
      </div>

      <div className="option-row" aria-label="Schedule format">
        <button type="button" className="secondary-action" aria-pressed={mode === 'list'} onClick={() => setMode('list')}>Fixture list</button>
        <button type="button" className="secondary-action" aria-pressed={mode === 'month'} onClick={() => setMode('month')}>Month view</button>
      </div>
      {mode === 'month' ? <FullMonthCalendar key={leagueName + ':' + season} fixtures={fixtures} teams={teams}
        selectedTeamId={selectedTeamId} nextFixture={nextFixture} dateFor={dated} resultFor={resultFor} today={today} onPlanTraining={onPlanTraining} onPlanFixture={onPlanFixture} /> : <>
      <section className="schedule-summary-grid">
        <SummaryCard label="Current Round" value={`${currentRound}/${totalRounds}`} helper={`${currentRoundPlayed}/${currentRoundFixtures.length || 0} round fixtures played`} />
        <SummaryCard label="Next Fixture" value={nextFixture ? getFixtureShortLabel(nextFixture, teams) : 'Season Complete'} helper={nextFixture ? (nextDate === undefined ? `Round ${nextFixture.round}` : fixtureDate(nextDate, true)) : 'Regular season finished'} />
        <SummaryCard label="Latest Result" value={latestResult ? getResultShortLabel(latestResult, teams) : 'No Result'} helper={latestResult ? `${getWinnerLabel(latestResult, teams)}${latestDate !== undefined ? ` · ${fixtureDate(latestDate)}` : ''}` : 'Simulate a fixture'} />
        <SummaryCard label="Games Remaining" value={(fixtures.length - playedCount).toString()} helper="Regular season games left" />
      </section>

      <section className="result-grid">
        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Next Up</p>
              <h3>Fixture preview</h3>
            </div>
            <span className="chip">Planner</span>
          </div>

          <div className="assistant-notes">
            {nextFixture ? (
              <>
                <div className="assistant-note">
                  <strong>{getFixtureFullLabel(nextFixture, teams)}</strong>
                  {nextDate !== undefined && <time dateTime={fixtureIsoDate(nextDate)}>{fixtureDate(nextDate, true)}</time>}
                  <button type="button" className="secondary-action schedule-jump" onClick={() => {
                    nextRow.current?.focus({ preventScroll: true });
                    nextRow.current?.scrollIntoView({ block: 'start' });
                  }}>Jump to next fixture</button>
                </div>
                <div className="assistant-note">
                  <strong>Round status</strong>
                  <span>Round {currentRound} is {currentRoundPlayed}/{currentRoundFixtures.length} complete.</span>
                </div>
              </>
            ) : (
              <div className="assistant-note">
                <strong>Regular season complete</strong>
                <span>All fixtures have been played. Review the league table and prepare for playoffs.</span>
              </div>
            )}
          </div>
        </article>

        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Season Pace</p>
              <h3>Progress tracker</h3>
            </div>
            <span className="chip">{Math.round((playedCount / (fixtures.length || 1)) * 100)}%</span>
          </div>

          <div className="assistant-notes">
            <div className="assistant-note">
              <strong>Completed</strong>
              <span>{playedCount} of {fixtures.length} regular-season fixtures have been played.</span>
            </div>
            <div className="assistant-note">
              <strong>Remaining</strong>
              <span>{fixtures.length - playedCount} games remain before playoff seeding is finalised.</span>
            </div>
          </div>
        </article>
      </section>

      <article className="panel schedule-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Fixtures</p>
            <h3>Round-by-round schedule</h3>
          </div>
          <span className="chip">{totalRounds} rounds</span>
        </div>

        <div className="round-list">
          {groupedFixtures.map(([round, roundFixtures], index) => {
            const date = dated(round);
            const clearDays = focusMode === 'My Team' && index > 0
              ? restBetweenFixtures(dated(groupedFixtures[index - 1][0]), date) : undefined;
            const playedFixtures = countPlayed(roundFixtures);
            const status = getRoundStatus(round, currentRound, playedFixtures, roundFixtures.length);

            return (
              <section className={round === currentRound ? 'round-block active' : 'round-block'} key={round}
                ref={nextFixture?.round === round ? nextRow : undefined} tabIndex={-1}
                aria-label={nextFixture?.round === round ? `Next fixture · Round ${round}` : `Round ${round}`}>
                <div className="round-header">
                  <strong>Round {round}{date !== undefined && <> · <time dateTime={fixtureIsoDate(date)}>{fixtureDate(date, true)}</time></>}</strong>
                  <span>{clearDays && <>{clearDays} · </>}{status} · {playedFixtures}/{roundFixtures.length} played</span>
                </div>

                <div className="fixture-list">
                  {roundFixtures.map((fixture) => {
                    const result = resultFor(fixture);
                    const homeTeam = findTeam(fixture.homeTeamId, teams);
                    const awayTeam = findTeam(fixture.awayTeamId, teams);

                    return (
                      <div className="fixture-row" key={fixture.id}>
                        <TeamLabel team={homeTeam} />
                        <FixtureScore fixture={fixture} result={result} />
                        <TeamLabel team={awayTeam} align="right" />
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </article>
      </>}
    </section>
  );
}

type SummaryCardProps = {
  label: string;
  value: string;
  helper: string;
};

function SummaryCard({ label, value, helper }: SummaryCardProps) {
  return (
    <article className="panel schedule-summary-card">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      <span className="muted">{helper}</span>
    </article>
  );
}

type TeamLabelProps = {
  align?: 'left' | 'right';
  team: Team;
};

function TeamLabel({ align = 'left', team }: TeamLabelProps) {
  return (
    <div className={align === 'right' ? 'fixture-team right' : 'fixture-team'}>
      <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.miniLogoUrl ?? team.logoUrl} size={28} decorative />
      <strong>{team.shortName}</strong>
      <span>{team.name}</span>
    </div>
  );
}

type FixtureScoreProps = {
  fixture: Fixture;
  result: SimulatedGameResult | undefined;
};

function FixtureScore({ fixture, result }: FixtureScoreProps) {
  if (!result) {
    return (
      <div className="fixture-score pending">
        <span>Pending</span>
      </div>
    );
  }

  return (
    <div className="fixture-score final">
      <strong>{result.homeScore}</strong>
      <span>FINAL</span>
      <strong>{result.awayScore}</strong>
      <small>{fixture.id}</small>
    </div>
  );
}

function groupFixturesByRound(fixtures: Fixture[]) {
  const groups = new Map<number, Fixture[]>();

  fixtures.forEach((fixture) => {
    const roundFixtures = groups.get(fixture.round) ?? [];
    roundFixtures.push(fixture);
    groups.set(fixture.round, roundFixtures);
  });

  return Array.from(groups.entries()).sort(([a], [b]) => a - b);
}

function findTeam(teamId: string, teams: Team[]) {
  const team = teams.find((candidate) => candidate.id === teamId);

  if (!team) {
    throw new Error(`Team not found: ${teamId}`);
  }

  return team;
}

function getFixtureShortLabel(fixture: Fixture, teams: Team[]) {
  const homeTeam = findTeam(fixture.homeTeamId, teams);
  const awayTeam = findTeam(fixture.awayTeamId, teams);
  return `${homeTeam.shortName} vs ${awayTeam.shortName}`;
}

function getFixtureFullLabel(fixture: Fixture, teams: Team[]) {
  const homeTeam = findTeam(fixture.homeTeamId, teams);
  const awayTeam = findTeam(fixture.awayTeamId, teams);
  return `${homeTeam.name} vs ${awayTeam.name}`;
}

function getResultShortLabel(result: SimulatedGameResult, teams: Team[]) {
  const homeTeam = findTeam(result.homeTeamId, teams);
  const awayTeam = findTeam(result.awayTeamId, teams);
  return `${homeTeam.shortName} ${result.homeScore}-${result.awayScore} ${awayTeam.shortName}`;
}

function getWinnerLabel(result: SimulatedGameResult, teams: Team[]) {
  return `${findTeam(result.winnerTeamId, teams).name} won`;
}

function getRoundStatus(round: number, currentRound: number, playedFixtures: number, totalFixtures: number) {
  if (playedFixtures === totalFixtures) return 'Complete';
  if (round === currentRound) return 'Current';
  if (round < currentRound) return 'Part-played';
  return 'Upcoming';
}
