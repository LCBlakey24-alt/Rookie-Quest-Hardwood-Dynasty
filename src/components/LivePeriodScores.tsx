import type { CSSProperties } from 'react';
import { clubTheme } from '../game/clubTheme';
import { regulationPeriods } from '../game/competitionRules';
import { livePeriodLabel, type LiveCoaching } from '../game/liveCoaching';
import type { Team } from '../types/basketball';

type Scores = { home: number; away: number };

export function LivePeriodScores({ live, displayed, totals, home, away }: {
  live: LiveCoaching; displayed: Scores; totals: Scores; home: Team; away: Team;
}) {
  const current = live.periods.length - 1;
  const count = Math.max(live.periods.length, regulationPeriods(live.rules));
  // Only the current minute can contain possessions the viewer has yet to see.
  const periods = live.periods.map((p, i) => ({
    home: p.homeScore - (i === current ? totals.home - displayed.home : 0),
    away: p.awayScore - (i === current ? totals.away - displayed.away : 0),
  }));
  const scale = Math.max(1, ...periods.map(p => Math.max(p.home, p.away)));
  function cell(points?: number) {
    return <td>{points === undefined ? <abbr title="Period has not started">—</abbr> : <>
      <span>{points}</span>
      {points > 0 && <i aria-hidden="true" style={{ width: `${points / scale * 100}%` }} />}
    </>}</td>;
  }
  return <section className="live-periods" aria-labelledby="live-periods-title" style={{
    '--home-ink': clubTheme(home).accent, '--away-ink': clubTheme(away).accent,
  } as CSSProperties}>
    <h2 id="live-periods-title">Score by period</h2>
    <table aria-labelledby="live-periods-title">
      <colgroup><col /><col className="live-period-label" /><col /></colgroup>
      <thead><tr>
        <th scope="col"><abbr title={home.name}>{home.shortName}</abbr></th>
        <th scope="col">Period</th>
        <th scope="col"><abbr title={away.name}>{away.shortName}</abbr></th>
      </tr></thead>
      <tbody>{Array.from({ length: count }, (_, i) => <tr key={i}>
        {cell(periods[i]?.home)}
        <th scope="row">{livePeriodLabel(i, live.rules)}</th>
        {cell(periods[i]?.away)}
      </tr>)}</tbody>
    </table>
  </section>;
}
