import { CompetitionHeading } from './LeagueIdentity';
import { StatsTable } from './StatsTable';
import { BSBL_RULES } from '../game/competitionRules';
import type { CareerHistory } from '../types/careerSave';
import { TeamLogo } from './TeamLogo';
import type { Standing, Team } from '../types/basketball';

type LeagueScreenProps = {
  focusMode: 'My Team' | 'League';
  gamesPlayed: number;
  standings: Standing[];
  teams: Team[];
  totalGames: number;
  userTeamId: string;
  usesBSBLRules?: boolean;
  rollover?: CareerHistory['rivalRollover'];
};

export function LeagueScreen({ focusMode, gamesPlayed, standings, teams, totalGames, userTeamId, rollover, usesBSBLRules }: LeagueScreenProps) {
  const logoSources = new Map(teams.map((team) => [team.id, team.miniLogoUrl ?? team.logoUrl]));
  const userStanding = standings.find((standing) => standing.teamId === userTeamId);
  const userRank = userStanding ? standings.indexOf(userStanding) + 1 : 0;
  const played = standings.filter((row) => row.played > 0);
  const playoffTeams = standings.slice(0, BSBL_RULES.playoffQualifiers).filter(row => row.played > 0);
  const chasingTeams = standings.slice(BSBL_RULES.playoffQualifiers).filter(row => row.played > 0);
  const leader = played[0];
  const playoffCutline = standings[7]?.played ? standings[7] : undefined;
  const firstOut = standings[8]?.played ? standings[8] : undefined;
  const bestPointDifference = [...played].sort((a, b) => b.pointDifference - a.pointDifference)[0];
  const bestOffence = [...played].sort((a, b) => b.pointsFor / b.played - a.pointsFor / a.played)[0];
  const bestDefence = [...played].sort((a, b) => a.pointsAgainst / a.played - b.pointsAgainst / b.played)[0];

  return (
    <section className={focusMode === 'My Team' ? 'league-screen compact-league-screen' : 'league-screen'}>
      <CompetitionHeading league="BSBL" title="BSBL standings" status={`${gamesPlayed}/${totalGames} games played`}
        detail="Track the full table, playoff race, point difference and regular season progress." />

      <details className="panel" aria-label="Competition rules">
        <summary>Competition rules</summary>
        <p><strong>On court:</strong> {BSBL_RULES.regulationQuarters} × {BSBL_RULES.quarterMinutes}-minute quarters. {usesBSBLRules
          ? `A tied game plays as many ${BSBL_RULES.overtimeMinutes}-minute overtimes as needed.`
          : 'This season keeps its original overtime simulation.'}</p>
        <p><strong>Playoffs:</strong> Top {BSBL_RULES.playoffQualifiers} advance; one game per round.</p>
        <p><strong>Final tiebreak:</strong> {usesBSBLRules
          ? 'Head-to-head wins, then head-to-head point difference and points scored. If needed, use overall point difference, overall points scored, then a saved draw.'
          : 'Overall point difference, then overall points scored. The new rules take effect next season.'}</p>
        {usesBSBLRules && gamesPlayed < totalGames && <p className="muted">The table is provisional until all regular-season games are played.</p>}
        <p><strong>Domestic trades:</strong> Through Round {BSBL_RULES.tradeThroughRound}.</p>
      </details>
      {rollover && <p className="muted" aria-label="Rival offseason changes">
        Season {rollover.season} rival offseason · {rollover.signings} signings · {rollover.renewed} renewals · {rollover.released} deals expired without renewal · {rollover.retired} retirements
      </p>}

      <section className="league-summary-grid">
        <SummaryCard label="Your Position" value={userStanding?.played ? ordinal(userRank) : 'Unranked'} helper={userStanding?.played ? getTableStatus(userRank) : 'No games played'} />
        <SummaryCard label="League Leader" value={leader?.shortName ?? '—'} helper={leader ? `${leader.wins}-${leader.losses} · ${formatPercentage(leader.winPercentage)}` : 'Awaiting results'} />
        <SummaryCard label="Final playoff place" value={playoffCutline?.shortName ?? '—'} helper={firstOut ? `${firstOut.shortName} chasing from 9th` : 'Top 8 qualify'} />
        <SummaryCard label="Games Remaining" value={`${totalGames - gamesPlayed}`} helper="Before playoff seeding locks" />
      </section>

      <article className="panel league-table-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Regular Season</p>
            <h3>Full table</h3>
          </div>
          <span className="chip">{usesBSBLRules ? (gamesPlayed < totalGames ? 'Provisional table' : 'Head-to-head first') : 'Point difference tiebreaker'}</span>
        </div>

        <StatsTable label="BSBL regular season standings" columns={['Pos', 'Team', 'P', 'W', 'L', 'Win%', 'PF', 'PA', '+/-']}>
          {standings.map((standing, index) => (
            <tr key={standing.teamId} aria-current={standing.teamId === userTeamId ? 'true' : undefined}>
              <td>{standing.played ? index + 1 : '—'}</td>
              <th scope="row">
                <div className="standings-team-cell">
                  <TeamLogo teamId={standing.teamId} teamName={standing.teamName} logoSrc={logoSources.get(standing.teamId)} size={24} className="team-table-logo" decorative />
                  <div><strong>{standing.teamName}</strong>
                    <span>{standing.nation}{standing.played ? ` · ${getTableStatus(index + 1)}` : ""}</span></div>
                </div>
              </th>
              <td>{standing.played}</td><td>{standing.wins}</td><td>{standing.losses}</td>
              <td>{formatPercentage(standing.winPercentage)}</td><td>{standing.pointsFor}</td><td>{standing.pointsAgainst}</td>
              <td>{standing.pointDifference > 0 ? `+${standing.pointDifference}` : standing.pointDifference}</td>
            </tr>
          ))}
        </StatsTable>
      </article>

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
            <LeagueNote title="Playoff bubble" body={playoffCutline && firstOut ? `${playoffCutline.teamName} hold 8th while ${firstOut.teamName} chase from 9th.` : 'The playoff bubble is not active yet.'} />
            <LeagueNote title="Your situation" body={userStanding?.played ? `${userStanding.teamName} are ${ordinal(userRank)} with ${userStanding.pointDifference >= 0 ? '+' : ''}${userStanding.pointDifference} point difference.` : 'Your team has not played yet.'} />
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
              <p className="eyebrow">Playoff Zone</p>
              <h3>Top 8</h3>
            </div>
            <span className="chip">{gamesPlayed === totalGames ? "Qualified" : "Current places"}</span>
          </div>
          <MiniTeamList logoSources={logoSources} standings={playoffTeams} />
        </article>

        <article className="panel league-mini-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Chasing Pack</p>
              <h3>Outside looking in</h3>
            </div>
            <span className="chip">{gamesPlayed === totalGames ? "Not qualified" : "Current places"}</span>
          </div>
          <MiniTeamList logoSources={logoSources} standings={chasingTeams} startRank={9} />
        </article>
        </section>
      </>}
    </section>
  );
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
  standings: Standing[];
  startRank?: number;
};

function MiniTeamList({ logoSources, standings, startRank = 1 }: MiniTeamListProps) {
  return (
    <div className="league-mini-list">
      {standings.map((standing, index) => (
        <div className="league-mini-row" key={standing.teamId}>
          <span>{startRank + index}</span>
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

function getTableStatus(rank: number) {
  const places = rank - BSBL_RULES.playoffQualifiers;
  return places <= 0 ? 'Playoff places' : `${places} place${places === 1 ? '' : 's'} below playoffs`;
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
