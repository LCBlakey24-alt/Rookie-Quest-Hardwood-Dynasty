import { ChevronRight } from 'lucide-react';
import { GameReportButton } from './GameReportButton';
import { useRef, useState } from 'react';
import type { LeagueKey } from '../data/competitions';
import { fixtureDate, fixtureIsoDate, restBetweenFixtures, scheduledRoundDay } from '../game/fixtureCalendar';
import { fixtureCalendarPurposes } from '../game/calendarEventPurpose';
import { coversFixture } from '../game/seasonProgress';
import { FullMonthCalendar, type DatedCalendarEvent } from './FullMonthCalendar';
import { CompetitionHeading } from './LeagueIdentity';
import { FixtureBriefing } from './FixtureBriefing';
import { TeamLogo } from './TeamLogo';
import type { Fixture, Standing, Team } from '../types/basketball';
import type { SimulatedGameResult } from '../game/simulateGame';

type ScheduleScreenProps = {
  fixtureArenaInfo: (fixture: Fixture) => {
    series?: ReturnType<import('../game/clubStory').ClubBook['against']>;
    rematch?: import('../game/rematchAdvice').RematchAdvice; onReviewRematch?:()=>void;
    kits?: import('../game/fixtureUniforms').KitPair; onKits?:(pair: import('../game/fixtureUniforms').KitPair)=>void; capacity?: number; onArena?: () => void };
  currentRound: number;
  fixtures: Fixture[];
  focusMode: 'My Team' | 'League';
  results: SimulatedGameResult[];
  standings: Standing[];
  selectedTeamId: string;
  teams: Team[];
  totalRounds: number;
  leagueName: LeagueKey;
  season: number;
  today?: number;
  calendarEvents?: readonly DatedCalendarEvent[];
  calendarActivities?: (day: number) => readonly DatedCalendarEvent[];
  calendarUndated?: readonly string[];
  onOpenArgentineCup?: ()=>void;
  onPlanTraining?: (day: number) => void;
  onPlanFixture?: (id: string) => void;
};

export function ScheduleScreen({ fixtureArenaInfo, currentRound, fixtures, focusMode, results, standings, selectedTeamId, teams, totalRounds, leagueName, season, today, calendarEvents, calendarActivities, calendarUndated, onOpenArgentineCup, onPlanTraining, onPlanFixture }: ScheduleScreenProps) {
  const [mode, setMode] = useState<'list' | 'month'>('list');
  const nextRow = useRef<HTMLDivElement | null>(null);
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
  const nextDate = nextFixture && dated(nextFixture.round);
  const latestFixture = latestResult && fixtures.find((fixture) => resultFor(fixture) === latestResult);
  const latestDate = latestFixture ? dated(latestFixture.round) : undefined;

  return (
    <section className="schedule-screen">
      <CompetitionHeading league={leagueName} title={focusMode === 'My Team' ? 'My team schedule' : `${leagueName} regular season`}
        status={`${playedCount}/${fixtures.length} games played`} />

      <div className="option-row" role="group" aria-label="Schedule format">
        <button type="button" className="secondary-action" aria-pressed={mode === 'list'} onClick={() => setMode('list')}>Fixture list</button>
        <button type="button" className="secondary-action" aria-pressed={mode === 'month'} onClick={() => setMode('month')}>Month view</button>
      </div>
      {mode === 'month' ? <FullMonthCalendar key={leagueName + ':' + season} fixtures={fixtures} teams={teams}
        selectedTeamId={selectedTeamId} nation={teams.find(team => team.id === selectedTeamId)?.nation} nextFixture={nextFixture} dateFor={dated} resultFor={resultFor} today={today}
        additionalEvents={calendarEvents} activitiesForDay={calendarActivities} undatedNotes={calendarUndated} onOpenArgentineCup={onOpenArgentineCup}
        onPlanTraining={onPlanTraining} onPlanFixture={onPlanFixture} onClose={() => setMode('list')} /> : <>
      {nextFixture ? <section className="schedule-fixture-preview" aria-label="Fixture preview">
        <h3>Next fixture · {fixtureCalendarPurposes(nextFixture, 'league').map(p => p.label).join(' + ')}</h3>
        <FixtureBriefing fixture={nextFixture} {...fixtureArenaInfo(nextFixture)} home={findTeam(nextFixture.homeTeamId, teams)} away={findTeam(nextFixture.awayTeamId, teams)}
          day={nextDate} standings={standings} results={results} />
        <div className="briefing-actions">
          {(nextFixture.homeTeamId === selectedTeamId || nextFixture.awayTeamId === selectedTeamId) && onPlanFixture &&
            <button type="button" className="secondary-action" onClick={() => onPlanFixture(nextFixture.id)}>Plan fixture workload</button>}
          <button type="button" className="secondary-action schedule-jump" onClick={() => {
            nextRow.current?.focus({ preventScroll: true });
            nextRow.current?.scrollIntoView({ block: 'start' });
          }}>Jump to next fixture</button>
        </div>
      </section> : <h3>Regular season complete</h3>}
      <p className="schedule-season-line"><span>Round {currentRound} of {totalRounds}</span>
        <span>{fixtures.length - playedCount} games remaining</span>
        {latestResult && <span>Latest result · {getResultShortLabel(latestResult, teams)}{latestDate !== undefined && ` · ${fixtureDate(latestDate)}`}</span>}
      </p>

      <article className="panel schedule-panel">
        <div className="panel-header">
          <div>
            <h3>Fixtures by round</h3>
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
                aria-label={`Round ${round}`}>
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
                      <div className="fixture-row" key={fixture.id} ref={fixture.id === nextFixture?.id ? nextRow : undefined}
                        role={fixture.id === nextFixture?.id ? 'region' : undefined} tabIndex={fixture.id === nextFixture?.id ? -1 : undefined}
                        aria-label={fixture.id === nextFixture?.id ? `Next fixture · Round ${round} · ${homeTeam.name} vs ${awayTeam.name}` : undefined}>
                        <TeamLabel team={homeTeam} />
                        <FixtureScore result={result} teams={teams} purpose={fixtureCalendarPurposes(fixture, 'league').map(p => p.label).join(' + ')} />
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
  teams: Team[];
  result: SimulatedGameResult | undefined;
  purpose: string;
};

function FixtureScore({ result, teams, purpose }: FixtureScoreProps) {
  if (!result) {
    return (
      <div className="fixture-score pending">
        <span>{purpose} · Scheduled</span>
      </div>
    );
  }

  return (
    <GameReportButton className="fixture-score final" game={result} teams={teams}>
      <strong>{result.homeScore}</strong>
      <span title={purpose}>FINAL <ChevronRight aria-hidden="true" size={14} /></span>
      <strong>{result.awayScore}</strong>
    </GameReportButton>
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

function getResultShortLabel(result: SimulatedGameResult, teams: Team[]) {
  const homeTeam = findTeam(result.homeTeamId, teams);
  const awayTeam = findTeam(result.awayTeamId, teams);
  return `${homeTeam.shortName} ${result.homeScore}-${result.awayScore} ${awayTeam.shortName}`;
}

function getRoundStatus(round: number, currentRound: number, playedFixtures: number, totalFixtures: number) {
  if (playedFixtures === totalFixtures) return 'Complete';
  if (round === currentRound) return 'Current';
  if (round < currentRound) return 'Part-played';
  return 'Upcoming';
}
