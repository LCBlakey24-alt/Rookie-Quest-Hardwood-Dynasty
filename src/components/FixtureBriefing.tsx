import type { RematchAdvice } from '../game/rematchAdvice';
import type { ClubBook } from '../game/clubStory';
import { venueArt } from './venueArt';
import { KitThumbnail } from './UniformImage';
import { kitSides, type KitSide } from '../game/clubVisuals';
import { shirtContrast, fixtureKits, type KitPair } from '../game/fixtureUniforms';
import { clubArena } from '../data/clubCulture';
import { clubThemeProperties } from '../game/clubTheme';
import { fixtureDate, fixtureIsoDate } from '../game/fixtureCalendar';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Fixture, Standing, Team } from '../types/basketball';
import { ClubWordmark } from './ClubWordmark';
import { TeamLogo } from './TeamLogo';
import '../styles/fixture-briefing.css';

type Props = {
  rematch?: RematchAdvice;
  onReviewRematch?: () => void;
  series?: ReturnType<ClubBook['against']>;
  kits?: KitPair;
  onKits?: (kits:KitPair) => void;
  fixture: Fixture;
  day?: number;
  capacity?: number;
  grade?: number;
  onArena?: () => void;
  home: Team;
  away: Team;
  standings: Standing[];
  results: SimulatedGameResult[];
};

function ClubHeading({ team, side }: { team: Team; side: string }) {
  return <div className="briefing-club" style={clubThemeProperties(team)}>
    <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl} size={64} decorative />
    <div><small>{side}</small><ClubWordmark team={team} /></div>
  </div>;
}

function RecentForm({ team, games }: { team: Team; games: SimulatedGameResult[] }) {
  if (!games.length) return <>—</>;
  return <ol className="briefing-form" aria-label={team.name + ' form, oldest first'}>
    {games.map((game, index) => {
      const win = game.winnerTeamId === team.id;
      const home = game.homeTeamId === team.id;
      const score = home ? [game.homeScore, game.awayScore] : [game.awayScore, game.homeScore];
      const label = (win ? 'Win ' : 'Loss ') + score.join('–');
      return <li key={game.fixtureId ?? index} data-win={win} title={label}>
        <span aria-hidden="true">{win ? 'W' : 'L'}</span><span className="gm-sr-only">{label}</span>
      </li>;
    })}
  </ol>;
}

export function FixtureBriefing({ series, fixture, day, home, away, standings, results, capacity, grade, onArena, kits, onKits, rematch, onReviewRematch }: Props) {
  const record = (club: Team) => standings.find(row => row.teamId === club.id);
  const recent = (club: Team) => results.filter(game => game.homeTeamId === club.id || game.awayTeamId === club.id).slice(-5);
  const homeRow = record(home);
  const awayRow = record(away);
  const meeting = results.filter(game => (game.homeTeamId === home.id && game.awayTeamId === away.id)
    || (game.homeTeamId === away.id && game.awayTeamId === home.id)).at(-1);
  const lastHome = meeting?.homeTeamId === home.id ? home : away;
  const lastAway = lastHome === home ? away : home;
  const venue = fixture.neutralVenue ? 'Neutral court' : clubArena(home);
  const average = (row: Standing | undefined, stat: 'pointsFor' | 'pointsAgainst') =>
    row?.played ? (row[stat] / row.played).toFixed(1) : '—';
  const recommended = kits && fixtureKits(home, away, 0, fixture.id);
  const hasResults = Boolean(homeRow?.played || awayRow?.played);

  return <section className="fixture-briefing" style={venueArt(grade)} data-venue-grade={grade} aria-label="Matchup report">
    <header className="briefing-context">
      <strong>Round {fixture.round}</strong>
      {day !== undefined && <time dateTime={fixtureIsoDate(day)}>{fixtureDate(day, true)}</time>}
      <span>{venue}{capacity && ' · ' + capacity.toLocaleString() + ' seats'}</span>
      {onArena && <button className="secondary-action" onClick={onArena}>Manage arena</button>}
    </header>
    <table className="briefing-table" aria-label="Regular-season matchup comparison">
      <thead><tr>
        <th scope="col"><ClubHeading team={home} side={fixture.neutralVenue ? 'Listed home' : 'Home'} /></th>
        <td><span aria-hidden="true">VS</span></td>
        <th scope="col"><ClubHeading team={away} side={fixture.neutralVenue ? 'Listed away' : 'Away'} /></th>
      </tr></thead>
      <tbody>
        <tr><td>{home.playStyle}</td><th scope="row">Playing style</th><td>{away.playStyle}</td></tr>
        <tr><td>{homeRow?.wins ?? 0}–{homeRow?.losses ?? 0}</td><th scope="row">Record</th><td>{awayRow?.wins ?? 0}–{awayRow?.losses ?? 0}</td></tr>
        {hasResults && <>
          <tr><td>{average(homeRow, 'pointsFor')}</td><th scope="row">Points per game</th><td>{average(awayRow, 'pointsFor')}</td></tr>
          <tr><td>{average(homeRow, 'pointsAgainst')}</td><th scope="row">Allowed per game</th><td>{average(awayRow, 'pointsAgainst')}</td></tr>
          <tr><td><RecentForm team={home} games={recent(home)} /></td><th scope="row">Last five <small>Latest on right</small></th><td><RecentForm team={away} games={recent(away)} /></td></tr>
        </>}
      </tbody>
    </table>
    {kits && <fieldset className="fixture-uniforms"><legend>Match uniforms</legend>
      {(['home','away'] as const).map(position => {
        const club=position==='home' ? home : away;
        return <label key={position}><KitThumbnail team={club} side={kits[position]}/><span>{club.shortName}
          <select aria-label={club.name+' match uniform'} value={kits[position]} disabled={!onKits}
            onChange={e => onKits?.({...kits,[position]:e.target.value as KitSide})}>
            {kitSides.map(side => <option value={side} key={side}>{side==='alternate'?'Third':side==='home'?'Home':'Away'}</option>)}
          </select></span></label>;
      })}
      {shirtContrast(home, kits.home, away, kits.away)<3 &&
        <p role="status">These shirts have similar colours. Choose a contrasting strip.
          {onKits && recommended && shirtContrast(home, recommended.home, away, recommended.away) >= 3 &&
            <button type="button" className="secondary-action" onClick={() => onKits(recommended)}>Use suggested uniforms</button>}
        </p>}
    </fieldset>}
    <p className="briefing-series"><strong>Last meeting</strong><span>{meeting
      ? `${lastHome.name} ${meeting.homeScore}–${meeting.awayScore} ${lastAway.name}`
      : 'First meeting this regular season'}</span></p>
    {rematch && <details className="briefing-rematch">
      <summary>Staff rematch advice · last meeting {rematch.score} (Season {rematch.season})</summary>
      {rematch.archiveOnly && <p>Detailed match evidence is no longer recorded. Advice is limited to preparation.</p>}
      {rematch.notes.length?rematch.notes.map((note,index)=><article key={note.staff+index}>
        <strong>{note.staff} · {note.role}</strong><p>{note.message}</p>{note.reason&&<p>{note.reason}</p>}{note.test&&<p>Next game: {note.test}</p>}
      </article>):<p>No relevant staff member is available to assess this matchup.</p>}
      {onReviewRematch && <button type="button" className="secondary-action" onClick={onReviewRematch}>Review tactics for rematch</button>}
      <p className="muted">Staff judgement reflects the last recorded game, not a guarantee. The opponent’s roster and form may have changed.</p>
    </details>}
    {series && (series.last || series.title === 'Traditional rivals') && <p className="club-rival">
      <strong>{series.title}</strong><span>{series.wins}W {series.losses}L under your management
        {series.close > 0 && <> · {series.close} decided by three points or fewer</>}
        {!meeting && series.last && <> · Season {series.last.season} · {series.last.won ? 'W' : 'L'} {series.last.scored}–{series.last.conceded}</>}
      </span>
    </p>}
  </section>;
}
