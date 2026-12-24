import { ChevronRight } from 'lucide-react';
import { clubForm } from '../game/clubForm';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { GameReportButton } from './GameReportButton';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';

export function ClubForm({ team, teams, matches, openResults }: {
  team: Team; teams: Team[]; matches: SimulatedGameResult[]; openResults: () => void;
}) {
  const form = clubForm(team.id, matches);
  if (!form.games.length) return null;
  return <article className="panel wide-panel gm-dashboard-result" aria-label="Recent form">
    <div className="panel-header">
      <div><p className="eyebrow">Recent form</p>
        <h3>{form.games.length === 1 ? 'Latest result' : 'Last ' + form.games.length + ' games'}</h3>
      </div>
      <strong>{form.wins}–{form.losses}</strong>
    </div>
    <div className="form-averages">
      <span>Points per game <b>{form.scored}</b></span>
      <span>Allowed per game <b>{form.allowed}</b></span>
    </div>
    <ol className="form-scores" aria-label="Match reports, newest first">
      {form.games.map(({game, won, opponentId, venue, scored, allowed}, index) => {
        const opponent = teams.find(t => t.id === opponentId);
        const ot = game.overtimePeriods?.length || Number(Boolean(game.overtime));
        return <li key={game.fixtureId ?? index} data-win={won}>
          <GameReportButton game={game} teams={teams}>
            <b>{won ? 'W' : 'L'}</b>
            {opponent && <TeamLogo club={opponent} teamId={opponentId} teamName={opponent.name}
              logoSrc={opponent.miniLogoUrl ?? opponent.logoUrl} size={30} decorative />}
            <span><small>{venue}{ot > 0 && (ot > 1 ? ' · ' + ot + 'OT' : ' · OT')}</small>{opponent?.name ?? opponentId}</span>
            <strong>{scored}–{allowed}</strong>
            <ChevronRight size={16} aria-hidden="true" />
          </GameReportButton>
        </li>;
      })}
    </ol>
    <button className="secondary-action" onClick={openResults}>Review latest game</button>
    {form.leaders.length > 0 && <div className="form-leaders">
      <h4>{form.games.length === 1 ? 'Led the way' : 'Leading the way'}</h4>
      <ul>
        {form.leaders.map(({stat, playerId, playerName, value}) => {
          const player = team.roster.find(p => p.id === playerId);
          return <li key={stat}>
            {player && <PlayerPortrait player={player} team={team} compact decorative />}
            <span><small>{stat}{form.games.length > 1 && ' per game'}</small>{playerName}</span>
            <strong>{value}</strong>
          </li>;
        })}
      </ul>
    </div>}
  </article>;
}
