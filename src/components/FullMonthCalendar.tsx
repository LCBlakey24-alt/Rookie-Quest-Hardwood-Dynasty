import { GameReportButton } from './GameReportButton';
import { useState } from 'react';
import type { Fixture, Team } from '../types/basketball';
import type { SimulatedGameResult } from '../game/simulateGame';
import { fixtureDate, fixtureIsoDate } from '../game/fixtureCalendar';
import { gameDateMonth, gameMonthCells, gameMonthLabel, seasonMonthBounds } from '../game/monthCalendar';
import '../styles/full-month-calendar.css';

type Props = {
  fixtures: readonly Fixture[];
  teams: readonly Team[];
  nextFixture?: Fixture;
  selectedTeamId: string;
  dateFor: (round: number) => number | undefined;
  resultFor: (fixture: Fixture) => SimulatedGameResult | undefined;
  today?: number;
  onPlanTraining?: (day: number) => void;
  onPlanFixture?: (fixtureId: string) => void;
};

export function FullMonthCalendar({ fixtures, teams, nextFixture, selectedTeamId, dateFor, resultFor, today, onPlanTraining, onPlanFixture }: Props) {
  const games = new Map<number, Fixture[]>();
  for (const fixture of fixtures) {
    const date = dateFor(fixture.round);
    if (date !== undefined) {
      const scheduled = games.get(date);
      if (scheduled) scheduled.push(fixture);
      else games.set(date, [fixture]);
    }
  }
  const dates = [...games.keys()].sort((a, b) => a - b);
  const first = dates[0];
  const nextDay = nextFixture ? dateFor(nextFixture.round) : undefined;
  const lastDay = dates.at(-1);
  const anchor = today ?? nextDay ?? lastDay ?? first;
  const bounds = anchor === undefined ? null : seasonMonthBounds(Math.min(first ?? anchor, anchor), lastDay ?? anchor);
  const startingMonth = anchor === undefined ? undefined : gameDateMonth(anchor);
  const [monthOverride, setMonth] = useState<number>();
  const [dayOverride, setDay] = useState<number>();
  const month = monthOverride ?? startingMonth;
  if (!bounds || month === undefined) return <p>No dated fixtures to display.</p>;
  const cells = gameMonthCells(month);
  const monthDates = dates.filter(d => gameDateMonth(d) === month);
  const selected = dayOverride !== undefined && gameDateMonth(dayOverride) === month ? dayOverride
    : nextDay !== undefined && gameDateMonth(nextDay) === month ? nextDay : monthDates[0] ?? cells.find(c => c.inMonth)?.day;
  const selectedGames = selected === undefined ? [] : games.get(selected) ?? [];
  const clubNames = new Map(teams.map(team => [team.id, team.name]));
  const shortNames = new Map(teams.map(team => [team.id, team.shortName]));
  const opponentText = (game: Fixture) => game.homeTeamId === selectedTeamId
    ? 'vs ' + shortNames.get(game.awayTeamId) : game.awayTeamId === selectedTeamId ? 'at ' + shortNames.get(game.homeTeamId) : undefined;
  const selectMonth = (value: number) => { setDay(undefined); setMonth(Math.max(bounds.first, Math.min(value, bounds.last))); };
  return <section className="panel full-month-calendar" aria-label="Season calendar">
    <div className="panel-header full-month-toolbar">
      <button className="secondary-action" onClick={() => selectMonth(month - 1)} disabled={month <= bounds.first}>Previous month</button>
      <h3 aria-live="polite">{gameMonthLabel(month)}</h3>
      <button className="secondary-action" onClick={() => selectMonth(month + 1)} disabled={month >= bounds.last}>Next month</button>
      {startingMonth !== undefined && <button className="secondary-action" onClick={() => selectMonth(startingMonth)}>Current month</button>}
    </div>
    <div className="full-month-grid">
      {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day =>
        <abbr key={day} className="full-month-weekday" title={day}>{day.slice(0, 3)}</abbr>)}
      {cells.map(cell => {
        if (!cell.inMonth) return <span className="full-month-void" key={cell.day} aria-hidden="true" />;
        const dayGames = games.get(cell.day) ?? [];
        const count = dayGames.length;
        const own = dayGames.find(game => game.homeTeamId === selectedTeamId || game.awayTeamId === selectedTeamId);
        const other = count - Number(Boolean(own));
        const played = own && resultFor(own);
        return <button key={cell.day} type="button" className="full-month-cell" data-fixture={count > 0} data-selected={cell.day === selected}
          aria-label={fixtureDate(cell.day, true) + ' · ' + (count ? count + (count === 1 ? ' fixture' : ' fixtures') : 'no fixtures')}
          aria-current={cell.day === today ? 'date' : undefined} aria-pressed={cell.day === selected} onClick={() => setDay(cell.day)}>
          <time dateTime={fixtureIsoDate(cell.day)}>{cell.number}</time>
          {own && <span>{opponentText(own)}</span>}
          {played && <small>{played.homeScore}–{played.awayScore} Final</small>}
          {other > 0 && <small>{own ? '+' : ''}{other} fixture{other === 1 ? '' : 's'}</small>}
        </button>;
      })}
    </div>
    <div className="full-month-fixtures" aria-label="Selected date fixtures">
      <h4>{selected === undefined ? 'Selected date' : fixtureDate(selected, true)}</h4>
      {selected !== undefined && onPlanTraining && <button type="button" className="secondary-action"
        onClick={() => onPlanTraining(selected)}>Open training for this date</button>}
      {selectedGames.length === 0 ? <p className="muted">{monthDates.length ? 'No regular-season games on this date.' : 'No regular-season fixtures this month. Playoff and next season dates aren’t set here.'}</p>
        : <ul>{selectedGames.map(game => {
          const result = resultFor(game);
          return <li key={game.id}><span>{clubNames.get(game.homeTeamId)} vs {clubNames.get(game.awayTeamId)} · {result ? result.homeScore + '–' + result.awayScore + ' Final' : 'Scheduled'}</span>
            {result && <GameReportButton game={result} teams={teams} />}
            {!result && opponentText(game) && onPlanFixture && <button type="button" className="secondary-action" onClick={() => onPlanFixture(game.id)}>Plan workload</button>}</li>;
        })}</ul>}
    </div>
  </section>;
}
