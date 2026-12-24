import type { ReactNode } from 'react';
import type { LeagueEdition } from '../data/leagueEdition';
import { CompetitionHeading } from './LeagueIdentity';
import { StatsTable } from './StatsTable';
import { BSBL_RULES } from '../game/competitionRules';
import { tableSubtitle, tableZone, type TableGroup, type TableZone } from '../game/leagueTable';
import { competitions, type LeagueKey } from '../data/competitions';
import { transferDeadline } from '../game/transferWindow';
import { formatForNationalKey, type NationalKey } from '../data/nationalFormats';
import type { CareerHistory } from '../types/careerSave';
import { TeamLogo } from './TeamLogo';
import { ClubGuide } from './ClubGuide';
import type { Standing, Team } from '../types/basketball';

type LeagueScreenProps = {
  league: LeagueKey;
  focusMode: 'My Team' | 'League';
  gamesPlayed: number;
  standings: Standing[];
  groups?: TableGroup[];
  teams: readonly Team[];
  totalGames: number;
  userTeamId: string;
  usesBSBLRules?: boolean;
  edition?: LeagueEdition;
  rollover?: CareerHistory['rivalRollover'];
  children?: ReactNode;
};

const qualifies = (zone: TableZone) => zone === 'Playoffs' || zone === 'Play-In' || zone === 'Promotion' || zone === 'Promotion playoffs';
const zoneHelper: Record<TableZone, string> = {
  Playoffs: 'In a playoff place', 'Play-In': 'In a Play-In place', Outside: 'Outside the playoff places',
  Relegation: 'In a relegation place', Promotion: 'In the automatic promotion place', 'Promotion playoffs': 'In a promotion playoff place',
};

/** One League page for every competition: heading, rules, summary cards, then the same table for each conference or division. */
export function LeagueScreen({ league, focusMode, gamesPlayed, standings, groups, teams, totalGames, userTeamId, rollover, usesBSBLRules, edition, children }: LeagueScreenProps) {
  const logoSources = new Map(teams.map((team) => [team.id, team.miniLogoUrl ?? team.logoUrl]));
  const tables = groups ?? [{ rows: standings }];
  const zones = new Map(tables.flatMap((group) => group.rows.map((row, index) => [row.teamId, tableZone(league, group.rows, index, standings, edition)] as const)));
  const userGroup = tables.find((group) => group.rows.some((row) => row.teamId === userTeamId)) ?? tables[0];
  const userStanding = userGroup.rows.find((standing) => standing.teamId === userTeamId);
  const userRank = userStanding ? userGroup.rows.indexOf(userStanding) + 1 : 0;
  const qualifying = userGroup.rows.filter((row) => qualifies(zones.get(row.teamId) ?? 'Outside')).length;
  // Nobody is ranked, leads or chases before playing a game.
  const played = standings.filter((row) => row.played > 0);
  const ranked = userGroup.rows.map((standing, index) => ({ standing, rank: index + 1 })).filter(({ standing }) => standing.played > 0);
  const leader = [...played].sort((a, b) => b.winPercentage - a.winPercentage || b.pointDifference - a.pointDifference)[0];
  const lastIn = userGroup.rows[qualifying - 1]?.played ? userGroup.rows[qualifying - 1] : undefined;
  const firstOut = userGroup.rows[qualifying]?.played ? userGroup.rows[qualifying] : undefined;
  const playoffTeams = ranked.filter(({ rank }) => rank <= qualifying);
  const chasingTeams = ranked.filter(({ rank }) => rank > qualifying);
  const bestPointDifference = [...played].sort((a, b) => b.pointDifference - a.pointDifference)[0];
  const bestOffence = [...played].sort((a, b) => b.pointsFor / b.played - a.pointsFor / a.played)[0];
  const bestDefence = [...played].sort((a, b) => a.pointsAgainst / a.played - b.pointsAgainst / b.played)[0];
  const final = gamesPlayed >= totalGames;
  const where = userGroup.name ? ` in the ${userGroup.name}` : '';

  return (
    <section className={focusMode === 'My Team' ? 'league-screen compact-league-screen' : 'league-screen'}>
      <CompetitionHeading league={league} title={`${league} standings`} status={`${gamesPlayed.toLocaleString('en-GB')}/${totalGames.toLocaleString('en-GB')} games played`}
        detail="Track the full table, playoff race, point difference and regular season progress." />

      <details className="panel" aria-label="Competition rules">
        <summary>Competition rules</summary>
        {competitionRules(league, standings.length, usesBSBLRules, edition).map(({ label, text }) => <p key={label}><strong>{label}:</strong> {text}</p>)}
        <p><strong>Trade Centre</strong> · One-for-one player swaps with clubs in this league through Round {transferDeadline(competitions[league].id)}.
          International purchases and loans follow the same deadline in Transfer market.</p>
        {league === 'BSBL' && usesBSBLRules && !final && <p className="muted">The table is provisional until all regular-season games are played.</p>}
      </details>
      <ClubGuide teams={teams} userTeamId={userTeamId} />
      {rollover && <article className="rival-report" aria-label="Rival offseason changes">
        <p>
        Season {rollover.season} rival offseason · {rollover.signings} {rollover.signings === 1 ? 'signing' : 'signings'} · {rollover.renewed} {rollover.renewed === 1 ? 'renewal' : 'renewals'} · {rollover.released} {rollover.released === 1 ? 'deal' : 'deals'} expired without renewal · {rollover.retired} {rollover.retired === 1 ? 'retirement' : 'retirements'}
        </p>
        {rollover.marketSignings !== undefined && <dl>
          <div><dt>Market deals</dt><dd>{rollover.marketSignings}</dd></div>
          <div><dt>Squad cover</dt><dd>{rollover.coverSignings}</dd></div>
          <div><dt>Players who gained OVR</dt><dd>{rollover.developed}</dd></div>
          <div><dt>Clubs rebuilding</dt><dd>{rollover.rebuilding}</dd></div>
          <div><dt>Clubs contending</dt><dd>{rollover.contending}</dd></div>
        </dl>}
      </article>}

      <section className="league-summary-grid">
        <SummaryCard label="Your Position" value={userStanding?.played ? ordinal(userRank) : 'Unranked'}
          helper={userStanding?.played ? `${zoneHelper[zones.get(userTeamId) ?? 'Outside']}${where}` : 'No games played'} />
        <SummaryCard label="League Leader" value={leader?.shortName ?? '—'} helper={leader ? `${leader.wins}-${leader.losses} · ${formatPercentage(leader.winPercentage)}` : 'Awaiting results'} />
        <SummaryCard label="Final playoff place" value={lastIn?.shortName ?? '—'}
          helper={lastIn && firstOut ? `${firstOut.shortName} chasing from ${ordinal(qualifying + 1)}` : `Top ${qualifying} qualify${tables.length > 1 ? ' in each table' : ''}`} />
        <SummaryCard label="Games Remaining" value={Math.max(0, totalGames - gamesPlayed).toLocaleString('en-GB')} helper="Before playoff seeding locks" />
      </section>

      {tables.map((group) => <article className="panel league-table-panel" key={group.name ?? 'table'}>
        <div className="panel-header">
          <div>
            <p className="eyebrow">Regular Season</p>
            <h3>{group.name ?? 'Full table'}</h3>
          </div>
          <span className="chip">{league === 'BSBL' && usesBSBLRules === false ? 'Point difference tiebreaker' : final ? 'Final table' : 'Provisional table'}</span>
        </div>

        <StatsTable label={group.name ? `${league} ${group.name} standings` : `${league} regular season standings`}
          columns={['Pos', 'Team', 'P', 'W', 'L', 'Win%', 'PF', 'PA', '+/-', final ? 'Finish' : 'Projected']}>
          {group.rows.map((standing, index) => (
            <tr key={standing.teamId} aria-current={standing.teamId === userTeamId ? 'true' : undefined}>
              <td>{standing.played ? index + 1 : '—'}</td>
              <th scope="row">
                <div className="standings-team-cell">
                  <TeamLogo teamId={standing.teamId} teamName={standing.teamName} logoSrc={logoSources.get(standing.teamId)} size={24} className="team-table-logo" decorative />
                  <div><strong>{standing.teamName}{standing.teamId === userTeamId ? ' · Your club' : ''}</strong>
                    <span>{tableSubtitle(league, standing)}</span></div>
                </div>
              </th>
              <td>{standing.played}</td><td>{standing.wins}</td><td>{standing.losses}</td>
              <td>{formatPercentage(standing.winPercentage)}</td><td>{standing.pointsFor}</td><td>{standing.pointsAgainst}</td>
              <td>{standing.pointDifference > 0 ? `+${standing.pointDifference}` : standing.pointDifference}</td>
              <td className="table-zone" data-zone={standing.played ? zones.get(standing.teamId) : undefined}>{standing.played ? zones.get(standing.teamId) : '—'}</td>
            </tr>
          ))}
        </StatsTable>
      </article>)}

      {children}

      {focusMode === 'League' && played.length > 0 && <>
        <section className="league-summary-panels">
        <article className="panel league-mini-panel">
          <div className="panel-header">
            <div>
              <h3>Playoff race</h3>
            </div>
            <span className="chip">{gamesPlayed === totalGames ? "Final" : "Provisional"}</span>
          </div>
          <div className="assistant-notes">
            <LeagueNote title="Title race" body={leader ? `${leader.teamName} currently set the pace at ${leader.wins}-${leader.losses}.` : 'The title race will form after fixtures are played.'} />
            <LeagueNote title="Playoff bubble" body={lastIn && firstOut ? `${lastIn.teamName} hold ${ordinal(qualifying)}${where} while ${firstOut.teamName} chase from ${ordinal(qualifying + 1)}.` : 'The playoff bubble is not active yet.'} />
            <LeagueNote title="Your situation" body={userStanding?.played ? `${userStanding.teamName} are ${ordinal(userRank)}${where} with ${userStanding.pointDifference >= 0 ? '+' : ''}${userStanding.pointDifference} point difference.` : 'Your team has not played yet.'} />
          </div>
        </article>

        <article className="panel league-mini-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">League Leaders</p>
              <h3>Stat profile</h3>
            </div>
            <span className="chip">Team form</span>
          </div>
          <div className="assistant-notes">
            <LeagueNote title="Best offence" body={bestOffence ? `${bestOffence.teamName} score ${(bestOffence.pointsFor / bestOffence.played).toFixed(1)} points per game.` : 'Awaiting games.'} />
            <LeagueNote title="Best defence" body={bestDefence ? `${bestDefence.teamName} allow ${(bestDefence.pointsAgainst / bestDefence.played).toFixed(1)} points per game.` : 'Awaiting games.'} />
            <LeagueNote title="Best differential" body={bestPointDifference ? `${bestPointDifference.teamName} sit at ${bestPointDifference.pointDifference >= 0 ? '+' : ''}${bestPointDifference.pointDifference}.` : 'Awaiting games.'} />
          </div>
        </article>
      </section>

        <section className="league-summary-panels">
        <article className="panel league-mini-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Playoff Zone{userGroup.name ? ` · ${userGroup.name}` : ''}</p>
              <h3>Top {qualifying}</h3>
            </div>
            <span className="chip">{gamesPlayed === totalGames ? "Qualified" : "Current places"}</span>
          </div>
          <MiniTeamList logoSources={logoSources} rows={playoffTeams} />
        </article>

        <article className="panel league-mini-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Chasing Pack</p>
              <h3>Outside looking in</h3>
            </div>
            <span className="chip">{gamesPlayed === totalGames ? "Not qualified" : "Current places"}</span>
          </div>
          <MiniTeamList logoSources={logoSources} rows={chasingTeams} />
        </article>
        </section>
      </>}
    </section>
  );
}

const nationalQualifying: Record<string, string> = {
  'eight': 'Top eight qualify for the playoffs.',
  'six-plus-four': 'Top six qualify directly; 7–10 enter the Play-In.',
  'top-six': 'Top two have a bye. Seeds 3–6 play the first round.',
  'top-twelve': 'Top four have a bye. Seeds 5–12 play the first round.',
  'top-sixteen': 'Top sixteen begin in the round of 16.',
  'japan': 'Top three per division and the next two best overall qualify.',
  'oceania': 'Top two qualify directly for the semifinals. Seeds 3–6 enter the Play-In.',
};

/** The rule lines behind each league's table, in the same order for every league. */
function competitionRules(league: LeagueKey, clubs: number, usesBSBLRules?: boolean, edition?: LeagueEdition): { label: string; text: string }[] {
  if (league === 'BSBL') return [
    { label: 'On court', text: `${BSBL_RULES.regulationQuarters} × ${BSBL_RULES.quarterMinutes}-minute quarters. ${usesBSBLRules
      ? `A tied game plays as many ${BSBL_RULES.overtimeMinutes}-minute overtimes as needed.` : 'This season keeps its original overtime simulation.'}` },
    { label: 'Playoffs', text: `Top ${BSBL_RULES.playoffQualifiers} advance; one game per round.` },
    { label: 'Final tiebreak', text: usesBSBLRules
      ? 'Head-to-head wins, then head-to-head point difference and points scored. If needed, use overall point difference, overall points scored, then a saved draw.'
      : 'Overall point difference, then overall points scored. The new rules take effect next season.' },
  ];
  if (league === 'NABL') return [
    { label: 'On court', text: '82 games per club · 41 home / 41 away · 4 × 12-minute quarters · 5-minute overtime · Six personal fouls.' },
    { label: 'Playoffs', text: 'Per conference: seeds 1–6 enter the playoffs. Seeds 7–10 enter the Play-In. Playoff series are best of seven.' },
    { label: 'Draft and trades', text: 'The Draft Room includes college and overseas prospects. Swaps require two professionals aged 19 or over.' },
  ];
  if (league === 'IBL' || league === 'IB2' || league === 'ECL') {
    const continental = league === 'ECL';
    return [
      { label: 'On court', text: `${continental ? '20 clubs · 38 games per club' : '18 clubs · 34 games per club'} · Home and away · 4 × 10-minute quarters · Five personal fouls.` },
      { label: 'Playoffs', text: continental ? 'Top six go straight to the quarterfinals; 7–10 enter the Play-In. Best-of-five quarterfinals lead to a single-game Final Four at a neutral venue.'
        : league === 'IB2' ? 'Regular-season winner goes up. Places 2–9 play best-of-five qualifiers, then a Final Four decides the other promotion spot.'
        : 'Top eight qualify. Quarterfinals are best of three; semifinals and finals are best of five. The bottom two go down to IB2.' },
      { label: 'Not included', text: continental ? 'Standalone competition; domestic qualification isn’t linked yet.' : 'Domestic cups, third-tier movement and real registration approvals are not modelled.' },
    ];
  }
  const profile = formatForNationalKey(league as NationalKey, edition);
  return [
    { label: 'On court', text: `${clubs} clubs · ${profile.games} games per club · 4 × 10-minute quarters · Five personal fouls.` },
    { label: 'Playoffs', text: `${nationalQualifying[profile.entry]} Series lengths from first round to final: ${profile.lengths.map((n) => `best of ${n}`).join(', ')}.` },
    { label: 'Not included', text: 'Cup competitions, promotion/relegation and international qualification aren’t active.' },
  ];
}

type SummaryCardProps = {
  label: string;
  value: string;
  helper: string;
};

function SummaryCard({ label, value, helper }: SummaryCardProps) {
  return (
    <article className="panel league-summary-card">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      <span className="muted">{helper}</span>
    </article>
  );
}

type MiniTeamListProps = {
  logoSources: Map<string, string | undefined>;
  /** Clubs that have played, each with its place in the table it belongs to. */
  rows: { standing: Standing; rank: number }[];
};

function MiniTeamList({ logoSources, rows }: MiniTeamListProps) {
  return (
    <div className="league-mini-list">
      {rows.map(({ standing, rank }) => (
        <div className="league-mini-row" key={standing.teamId}>
          <span>{rank}</span>
          <TeamLogo teamId={standing.teamId} teamName={standing.teamName} logoSrc={logoSources.get(standing.teamId)} size={24} className="team-mini-logo" />
          <strong>{standing.shortName}</strong>
          <em>{standing.wins}-{standing.losses}</em>
        </div>
      ))}
    </div>
  );
}

function LeagueNote({ body, title }: { body: string; title: string }) {
  return (
    <div className="assistant-note">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}

function formatPercentage(value: number) {
  if (!Number.isFinite(value)) return '.000';

  return value.toFixed(3).replace('0.', '.');
}

function ordinal(position: number) {
  const suffix = position % 10 === 1 && position !== 11
    ? 'st'
    : position % 10 === 2 && position !== 12
      ? 'nd'
      : position % 10 === 3 && position !== 13
        ? 'rd'
        : 'th';

  return `${position}${suffix}`;
}
