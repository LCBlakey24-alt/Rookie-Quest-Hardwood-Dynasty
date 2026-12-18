import { CalendarDays, MapPin } from 'lucide-react';
import { getTeamProfile } from '../data/teamProfiles';
import { clubForm } from '../game/clubForm';
import { clubThemeProperties } from '../game/clubTheme';
import { fixtureDate, fixtureIsoDate } from '../game/fixtureCalendar';
import type { KitPair } from '../game/fixtureUniforms';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Fixture, Standing, Team } from '../types/basketball';
import { ClubWordmark } from './ClubWordmark';
import { KitThumbnail } from './UniformImage';
import { TeamLogo } from './TeamLogo';
import { venueArt } from './venueArt';

type PairingProps = {
  home: Team; away: Team; fixture: Fixture; standings: Standing[]; results: SimulatedGameResult[];
  totalRounds: number; league: string; day?: number; kits?: KitPair; grade?: number; capacity?: number;
};

export function FixturePairing({ home, away, fixture, standings, results, totalRounds, league, day, kits, grade, capacity }: PairingProps) {
  const venue = fixture.neutralVenue ? 'Neutral court' : getTeamProfile(home.id)?.arena || home.city;
  function club(team: Team, side: keyof KitPair) {
    const record = standings.find(row => row.teamId === team.id);
    const { games } = clubForm(team.id, results);
    const label = side === 'home' ? 'Home' : 'Away';
    return <span className="gm-fixture-club" style={clubThemeProperties(team)}>
      <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl ?? team.miniLogoUrl} size={88} decorative />
      <span className="gm-fixture-identity">
        <span className="pairing-record">
          <small>{fixture.neutralVenue ? 'Listed ' + side : label}</small>
          {record && <b title="League wins and losses">{record.wins}–{record.losses}</b>}
        </span>
        <ClubWordmark team={team} compact />
        {games.length ? <span className="pairing-form">
          <span>Last {games.length}</span>
          {games.reverse().map(({ game, won, scored, allowed }, i) =>
            <b key={game.fixtureId ?? i} data-win={won} title={`${won ? 'Win' : 'Loss'} ${scored}–${allowed}`}>{won ? 'W' : 'L'}</b>)}
          <span className="gm-sr-only">Most recent on the right</span>
        </span> : <span className="pairing-style">{team.playStyle}</span>}
      </span>
      {kits && <span className="fixture-shirt" aria-hidden="true"><KitThumbnail team={team} side={kits[side]} /></span>}
    </span>;
  }
  return <div className="fixture-preview">
    <p className="pairing-details muted">
      <span>Round {fixture.round} of {totalRounds} · {league} regular season</span>
      {day !== undefined && <time dateTime={fixtureIsoDate(day)}><CalendarDays aria-hidden="true" />{fixtureDate(day,true)}</time>}
      <span><MapPin aria-hidden="true" />{venue}{capacity ? ' · ' + capacity.toLocaleString() + ' seats' : ''}</span>
    </p>
    <h2 key={fixture.id} className="gm-fixture-pairing" style={venueArt(grade)}>
      {club(home, 'home')}
      <span className="gm-fixture-versus">vs</span>
      {club(away, 'away')}
    </h2>
  </div>;
}
