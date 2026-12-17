import { venueArt } from './venueArt';
import { venueClasses } from '../game/arenaDevelopment';
import { competitions, leagueForClub, leagueForRules } from '../data/competitions';
import { getTeamProfile } from '../data/teamProfiles';
import { isCollegeRules, type CompetitionRulesId } from '../game/competitionRules';
import type { Team } from '../types/basketball';
import { LeagueMark } from './LeagueIdentity';
import { SponsorLockup } from './SponsorLockup';
import '../styles/match-venue.css';

export function MatchVenueHeader({ title, headingId, summary, home, neutral, rules, grade }: {
  grade?: number; title: string; headingId?: string; summary?: string; home: Team; neutral?: boolean; rules?: CompetitionRulesId;
}) {
  const competitionKey = rules ? leagueForRules(rules) : leagueForClub(home.id);
  const league = isCollegeRules(rules) ? 'college' : competitionKey;
  const competition = league === 'college' ? 'US College Basketball' : competitions[league].title;
  const venue = neutral ? 'Neutral court' : getTeamProfile(home.id)?.arena || home.city;
  const site = neutral ? undefined : grade;
  return <header className="match-venue" data-venue-grade={site} style={venueArt(site)} data-arena={league === 'BSBL' ? 'domestic' : 'international'}>
    <LeagueMark league={league} size={52} />
    <div className="match-venue-copy">
      <p>{competition}</p>
      <h2 id={headingId}>{title}</h2>
      <div>{venue}{site !== undefined && venueClasses[site] && ' · ' + venueClasses[site].name}{summary && <> · {summary}</>}</div>
    </div>
    <SponsorLockup owner={neutral ? league : home.id} label="Presented by" />
  </header>;
}
