import { competitions, leagueForClub, leagueForRules } from '../data/competitions';
import { getTeamProfile } from '../data/teamProfiles';
import { isCollegeRules, type CompetitionRulesId } from '../game/competitionRules';
import { matchVenueGrade, venueGrade } from '../game/arenaDevelopment';
import type { Team } from '../types/basketball';
import { LeagueMark } from './LeagueIdentity';
import { SponsorLockup } from './SponsorLockup';
import '../styles/match-venue.css';

export function MatchVenueHeader({ title, headingId, summary, home, neutral, rules, homeVenueGrade }: {
  title: string; headingId?: string; summary?: string; home: Team; neutral?: boolean; rules?: CompetitionRulesId;
  /** The home club's venue grade when the career tracks its arena; otherwise the club's opening venue is used. */
  homeVenueGrade?: number;
}) {
  const competitionKey = rules ? leagueForRules(rules) : leagueForClub(home.id);
  const league = isCollegeRules(rules) ? 'college' : competitionKey;
  const competition = league === 'college' ? 'US College Basketball' : competitions[league].title;
  const venue = neutral ? 'Neutral court' : getTeamProfile(home.id)?.arena || home.city;
  const grade = matchVenueGrade(homeVenueGrade ?? venueGrade(home, competitionKey), { neutral, college: league === 'college' });
  return <header className="match-venue" data-venue-grade={grade}>
    <LeagueMark league={league} size={52} />
    <div className="match-venue-copy">
      <p>{competition}</p>
      <h2 id={headingId}>{title}</h2>
      <div>{venue}{summary && <> · {summary}</>}</div>
    </div>
    <SponsorLockup owner={neutral ? league : home.id} label="Presented by" />
  </header>;
}
