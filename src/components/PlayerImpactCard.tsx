import { useState } from 'react';
import { playerImpact } from '../game/playerImpact';
import type { SimulatedGameResult } from '../game/simulateGame';

export function PlayerImpactCard({ results, teamId, playerId, openTactics }: {
  results: SimulatedGameResult[]; teamId: string; playerId: string; openTactics: () => void;
}) {
  const [range, setRange] = useState<'Last appearance' | 'Season to date'>('Last appearance');
  const latest = [...results].reverse().find((game) => {
    const box = game.homeTeamId === teamId ? game.homeBoxScore
      : game.awayTeamId === teamId ? game.awayBoxScore : undefined;
    return box?.some((row) => row.teamId === teamId && row.playerId === playerId && row.minutes > 0);
  });
  const data = playerImpact(range === 'Last appearance' ? latest ? [latest] : [] : results, teamId, playerId);
  const tacticalRead = data.turnovers > data.misses
    ? 'More reply points followed turnovers. Review who handles the ball under pressure.'
    : data.misses > data.turnovers
      ? 'More reply points followed missed shots. Review shot selection and who gets back on defence.'
      : 'Compare several games before changing a player’s role; this doesn’t measure their whole game.';
  const signed = (value: number, digits = 0) => `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
  return (
    <article className="gm-profile-card gm-impact" aria-label="Net scoring impact">
      <header className="gm-attribute-toolbar">
        <div>
          <p className="gm-profile-kicker">Decision support</p>
          <h3>Net scoring impact</h3>
        </div>
        <div className="gm-profile-switcher gm-attribute-switcher" role="group" aria-label="Scoring impact range">
          {(['Last appearance', 'Season to date'] as const).map((value) =>
            <button type="button" className="gm-profile-button" key={value} aria-pressed={range === value} onClick={() => setRange(value)}>{value}</button>)}
        </div>
      </header>
      {!data.tracked ? <p>{data.appearances ? 'Impact was not tracked in these games. New managed games record it.' : 'No recorded appearances for this selection yet.'}</p> : (
        <>
          <p>{data.tracked} of {data.appearances} recorded appearance{data.appearances === 1 ? '' : 's'} tracked · {data.minutes} minutes</p>
          <div className="gm-impact-grid">
            <dl className="gm-core-list">
              <div className="gm-core-row"><dt>Points scored</dt><dd>{data.points}</dd></div>
              <div className="gm-core-row"><dt>Points from credited assists</dt><dd>{signed(data.assisted)}</dd></div>
              <div className="gm-core-row"><dt>Opponent reply points after turnovers</dt><dd>{signed(-data.turnovers)}</dd></div>
              <div className="gm-core-row"><dt>Opponent reply points after misses</dt><dd>{signed(-data.misses)}</dd></div>
            </dl>
            <div className="gm-impact-total">
              <p>Net scoring impact</p>
              <strong>{signed(data.net)}</strong>
              {data.minutes >= 30 ? <p>{signed(data.net * 30 / data.minutes, 1)} per 30 minutes</p> : <p>Per-30 shown after 30 tracked minutes</p>}
            </div>
          </div>
          {range === 'Season to date' && <p>
            <strong>{signed(data.net / data.tracked, 1)} per tracked game</strong>
            {' · '}{data.positive} of {data.tracked} above zero
            {' · '}{((data.points + data.assisted) / data.tracked).toFixed(1)} points scored or assisted per game
            {' · '}{((data.turnovers + data.misses) / data.tracked).toFixed(1)} reply points per game.
          </p>}
          <p className="gm-impact-read"><strong>GM read:</strong> {tacticalRead}</p>
          <button type="button" className="gm-profile-button" onClick={openTactics}>Review tactics &amp; rotation</button>
        </>
      )}
      <details>
        <summary>How this can help your lineup</summary>
        <p>Compare players in similar roles over several games. If reply points mostly follow turnovers, try shifting ball-handling duties. If they follow misses, check shot selection and who gets back on defence.</p>
        <p>Only points on the opponent’s next possession count, and a missed field goal isn’t charged if your team recovers it. Assisted baskets are credited to the scorer and passer, so don’t add the team’s player totals together. This isn’t on-court plus-minus or a defensive grade.</p>
      </details>
    </article>
  );
}
