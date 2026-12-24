import { ArrowRight, Check, ExternalLink, Plus } from 'lucide-react';
import { describeBoardMood } from '../game/boardConfidence';
import { demoGames, storePage } from '../game/edition';
import { desktopBridge } from '../game/gameStorage';
import { aggregatePlayerSeasons } from '../game/leagueLeaders';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Standing, Team } from '../types/basketball';

/** Opens the full game's page: inside Steam when the demo runs from Steam, otherwise in the browser. */
export function WishlistButton() {
  if (!storePage) return <p className="demo-wishlist-note">Coming to Steam. Search for <strong>Hardwood Champions</strong> there to wishlist it.</p>;
  return <div className="demo-wishlist">
    <a className="primary-action" href={storePage} target="_blank" rel="noreferrer" onClick={event => {
      const open = desktopBridge()?.openStorePage;
      if (!open) return;
      event.preventDefault();
      void open();
    }}><ExternalLink aria-hidden="true" /> Wishlist on Steam</a>
    <p className="demo-wishlist-note">Or search for <strong>Hardwood Champions</strong> on Steam.</p>
  </div>;
}

const place = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** Takes the match-day panel's place when the demo's last game is over: how it went, and what comes next. */
export function DemoReport({ team, results, standings, season, confidence, review, next, onLeague, onResults, onNewCareer }: {
  team: Team; results: SimulatedGameResult[]; standings: Standing[]; season: number; confidence: number; review?: string; next?: string;
  onLeague: () => void; onResults: () => void; onNewCareer: () => void;
}) {
  const position = standings.findIndex(row => row.teamId === team.id);
  const row = standings[position];
  const mine = results.filter(game => game.homeTeamId === team.id || game.awayTeamId === team.id);
  const wins = mine.filter(game => (game.homeScore > game.awayScore) === (game.homeTeamId === team.id)).length;
  const scorer = aggregatePlayerSeasons(mine).filter(line => line.teamId === team.id)
    .sort((a, b) => b.points / b.games - a.points / a.games || b.points - a.points)[0];
  const mood = describeBoardMood(confidence, review);
  const further = season > 1 || mine.length > demoGames;
  return <article id="match-day" className="panel demo-report" aria-labelledby="demo-report-heading" tabIndex={-1}>
    <p className="eyebrow">{further ? 'Demo' : `Demo complete · ${mine.length} games`}</p>
    <h2 id="demo-report-heading">{further ? 'This career has gone past the demo' : wins * 2 > mine.length ? 'You have made a winning start' : 'You have made your start'}</h2>
    <p>{further ? 'You can look around it here. Open it in the full game to play on. Nothing in it is lost.'
      : `The demo ends here. ${team.name} have a season to finish.`}</p>
    <dl className="demo-report-facts">
      <div><dt>Record</dt><dd>{wins}–{mine.length - wins}</dd></div>
      {row && <div><dt>Table</dt><dd>{place(position + 1)} <small>of {standings.length}</small></dd></div>}
      <div><dt>Board</dt><dd>{confidence}% <small>{mood.label}</small></dd></div>
      {scorer && <div><dt>Top scorer</dt><dd>{(scorer.points / scorer.games).toFixed(1)} <small>{scorer.name}</small></dd></div>}
    </dl>
    <section className="demo-report-full" aria-label="In the full game">
      <h3>In the full game</h3>
      <ul>
        {!further && <li><Check aria-hidden="true" /> This career goes on{next ? `, starting with ${next}` : ''}.</li>}
        <li><Check aria-hidden="true" /> Playoffs, promotion and relegation, and as many seasons as your board will give you.</li>
        <li><Check aria-hidden="true" /> A summer to rebuild: contracts, transfers, trades, scouting and your academy.</li>
        <li><Check aria-hidden="true" /> Job offers from bigger clubs in every league.</li>
      </ul>
    </section>
    <WishlistButton />
    <div className="option-row">
      <button type="button" className="secondary-action" onClick={onLeague}>See the table <ArrowRight aria-hidden="true" /></button>
      <button type="button" className="secondary-action" onClick={onResults}>Watch your games again</button>
      <button type="button" className="secondary-action" onClick={onNewCareer}><Plus aria-hidden="true" /> Try another club</button>
    </div>
  </article>;
}
