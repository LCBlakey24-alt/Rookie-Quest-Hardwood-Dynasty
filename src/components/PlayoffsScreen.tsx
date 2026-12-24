import type { LeagueKey } from '../data/competitions';
import type { LeagueEdition } from '../data/leagueEdition';
import { tableZone, type TableGroup, type TableZone } from '../game/leagueTable';
import type { PlayoffSeed } from '../game/playoffs';
import type { BracketStage, BracketTie, PlayoffView } from '../game/playoffView';
import type { Standing, Team } from '../types/basketball';
import { Trophy } from 'lucide-react';
import { ClubMark } from './ClubMark';

type PlayoffsScreenProps = {
  league: LeagueKey;
  edition?: LeagueEdition;
  /** The regular season is over and the bracket exists. */
  ready: boolean;
  gamesPlayed: number;
  totalGames: number;
  standings: Standing[];
  groups: TableGroup[];
  view: PlayoffView;
  userTeamId: string;
  /** Every club, for its badge. */
  teams?: Team[];
  /** A line about what this postseason decides, where it is more than a title. */
  intro?: string;
  simulateLabel?: string;
  onSimulate: () => void;
  onPlayMyGame?: () => void;
  onCoachLive?: () => void;
};

const qualifies = (zone: TableZone) => zone === 'Playoffs' || zone === 'Play-In' || zone === 'Promotion' || zone === 'Promotion playoffs';
const zoneLabel: Record<TableZone, string> = {
  Playoffs: 'Playoff place', 'Play-In': 'Play-in place', Outside: 'Outside the playoff places', Relegation: 'Relegation place',
  Promotion: 'Automatic promotion place', 'Promotion playoffs': 'Promotion playoff place',
};

/** One Playoffs page for every league: the race before the bracket exists, then the bracket stage by stage. */
export function PlayoffsScreen({ league, edition, ready, gamesPlayed, totalGames, standings, groups, view, userTeamId, teams, intro, simulateLabel,
  onSimulate, onPlayMyGame, onCoachLive }: PlayoffsScreenProps) {
  if (!ready || !view.stages.some((stage) => stage.ties.length)) {
    return <PlayoffRace league={league} edition={edition} gamesPlayed={gamesPlayed} totalGames={totalGames} standings={standings} groups={groups} userTeamId={userTeamId} teams={teams} />;
  }
  const { champion, seeds, stages, next, eliminated } = view;
  const topSeed = seeds[0];
  const userSeed = seeds.find((seed) => seed.standing.teamId === userTeamId);
  const ties = stages.flatMap((stage) => stage.ties);
  const decided = ties.filter((tie) => tie.winnerId).length;
  const userState = !userSeed ? 'Outside the playoff places' : champion?.standing.teamId === userTeamId ? 'Champions'
    : eliminated.has(userTeamId) ? 'Knocked out' : 'Still alive';

  return (
    <section className="playoffs-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">{league} Playoffs</p>
          <h3>{champion ? `${champion.standing.teamName} are champions` : 'Postseason bracket'}</h3>
          <p className="muted">{seeds.length} clubs qualified. {champion ? `${champion.standing.teamName} won the final.` : `Simulate each stage to crown the ${league} champion.`}</p>
          {intro && <p className="muted">{intro}</p>}
        </div>
        <span className="chip">{champion ? 'Champion crowned' : next ? `${next} ready` : 'Awaiting bracket'}</span>
      </div>

      <section className="playoff-summary-grid">
        <SummaryCard label="Top Seed" value={topSeed?.standing.shortName ?? '—'} helper={topSeed ? topSeed.standing.teamName : 'Awaiting bracket'} />
        <SummaryCard label="Your Status" value={userSeed ? `Seed ${userSeed.seed}` : 'Did not qualify'} helper={userState} />
        <SummaryCard label="Matchups decided" value={`${decided}/${ties.length}`} helper={next ? `${next} next` : 'The postseason is complete'} />
        <SummaryCard label="Champion" value={champion?.standing.shortName ?? 'TBD'} helper={champion ? champion.standing.teamName : 'Final pending'} />
      </section>

      {next && <div className="page-actions">
        {onCoachLive && <button className="primary-action playoff-action" data-controller-primary onClick={onCoachLive}>Coach Playoff Game Live</button>}
        {onPlayMyGame && <button className="secondary-action playoff-action" onClick={onPlayMyGame}>Play My Playoff Game</button>}
        <button className={`${onCoachLive ? 'secondary-action' : 'primary-action'} playoff-action`} data-controller-primary={onCoachLive ? undefined : true}
          onClick={onSimulate}>{simulateLabel ?? `Simulate ${next}`}</button>
      </div>}

      <section className="bracket" aria-label={`${league} bracket`} tabIndex={0}>
        {stages.map((stage, index) => <BracketRound stage={stage} userTeamId={userTeamId} teams={teams} key={stage.title}
          fed={index > 0 && feeds(stages[index - 1], stage)} feeding={index < stages.length - 1 && feeds(stage, stages[index + 1])} last={index === stages.length - 1 && stage.ties.length === 1} />)}
        <article className={`bracket-champion${champion?.standing.teamId === userTeamId ? ' user-team' : ''}`}>
          {champion ? <ClubMark standing={champion.standing} teams={teams} size={96} /> : <Trophy aria-hidden="true" />}
          <p className="eyebrow">{league} champions</p>
          <strong>{champion ? champion.standing.teamName : 'To be decided'}</strong>
          {champion && <span className="muted">Seed {champion.seed}</span>}
        </article>
      </section>
    </section>
  );
}

/** Before the bracket exists: who is in the playoff places right now. Nobody is ranked before a game is played. */
function PlayoffRace({ league, edition, gamesPlayed, totalGames, standings, groups, userTeamId, teams }: {
  league: LeagueKey; edition?: LeagueEdition; gamesPlayed: number; totalGames: number; standings: Standing[]; groups: TableGroup[]; userTeamId: string; teams?: Team[];
}) {
  const group = groups.find((g) => g.rows.some((row) => row.teamId === userTeamId)) ?? groups[0];
  const zones = group.rows.map((_, index) => tableZone(league, group.rows, index, standings, edition));
  const places = (zone: TableZone) => zones.filter((row) => row === zone).length;
  const qualifying = zones.filter(qualifies).length;
  const each = groups.length > 1 ? ' in each table' : '';
  const rule = places('Promotion') || places('Promotion playoffs')
    ? `The top ${places('Promotion') === 1 ? 'club goes' : `${places('Promotion')} clubs go`} up automatically and the next ${places('Promotion playoffs')} enter the promotion playoffs.`
    : places('Play-In') ? `The top ${places('Playoffs')}${each} qualify directly and the next ${places('Play-In')} enter the play-in.`
      : `The top ${qualifying}${each} qualify.`;
  const userIndex = group.rows.findIndex((row) => row.teamId === userTeamId);
  const userZone = userIndex >= 0 ? zones[userIndex] : 'Outside';
  const ranked = Boolean(group.rows[userIndex]?.played);
  const cut = group.rows[qualifying - 1]?.played ? group.rows[qualifying - 1] : undefined;
  const where = group.name ? ` in the ${group.name}` : '';
  const projected = group.rows.slice(0, qualifying).map((standing, index) => ({ seed: index + 1, standing })).filter((seed) => seed.standing.played > 0);
  const chasing = group.rows.map((standing, index) => ({ seed: index + 1, standing })).slice(qualifying, qualifying + 4).filter((seed) => seed.standing.played > 0);

  return (
    <section className="playoffs-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">{league} Playoffs</p>
          <h3>Playoffs begin after the regular season</h3>
          <p className="muted">{rule} Matchups are set after the final regular-season game.</p>
        </div>
        <span className="chip">{gamesPlayed.toLocaleString('en-GB')}/{totalGames.toLocaleString('en-GB')} games played</span>
      </div>

      <section className="playoff-summary-grid">
        <SummaryCard label="Games Remaining" value={Math.max(0, totalGames - gamesPlayed).toLocaleString('en-GB')} helper="Regular season fixtures left" />
        <SummaryCard label="Playoff Places" value={`Top ${qualifying}`} helper={groups.length > 1 ? 'In each table' : 'Qualify for postseason'} />
        <SummaryCard label="Final playoff place" value={cut?.shortName ?? '—'} helper={cut ? `Current ${ordinal(qualifying)} place${where}` : 'Set after the first games'} />
        <SummaryCard label="Your projection" value={!ranked ? 'Unranked' : qualifies(userZone) ? ordinal(userIndex + 1) : `Outside top ${qualifying}`}
          helper={ranked ? `${zoneLabel[userZone]}${where} · Based on current standings` : 'Set after your first game'} />
      </section>

      {projected.length > 0 && <article className="panel playoff-panel">
        <div className="panel-header"><div>
          {group.name && <p className="eyebrow">{group.name}</p>}
          <h3>Projected qualifiers</h3>
        </div><span className="chip">If the season ended today</span></div>
        <div className="seed-list">
          {projected.map((seed) => <SeedTeam seed={seed} userTeamId={userTeamId} teams={teams} key={seed.standing.teamId} />)}
        </div>
        {chasing.length > 0 && <>
          <p className="seed-cut"><span>Outside the places</span></p>
          <div className="seed-list seed-list-out">
            {chasing.map((seed) => <SeedTeam seed={seed} userTeamId={userTeamId} teams={teams} key={seed.standing.teamId} />)}
          </div>
        </>}
      </article>}
    </section>
  );
}

/** Whether each meeting takes the winners of the two beside each other in the round before, so lines between them tell the truth. */
function feeds(before: BracketStage, after: BracketStage) {
  return after.ties.length > 0 && before.ties.length === after.ties.length * 2 && after.ties.every((tie, index) => {
    const winners = before.ties.slice(index * 2, index * 2 + 2).map((from) => from.winnerId);
    return winners.includes(tie.home.standing.teamId) && winners.includes(tie.away.standing.teamId);
  });
}

function BracketRound({ stage, userTeamId, teams, fed, feeding, last }: { stage: BracketStage; userTeamId: string; teams?: Team[]; fed: boolean; feeding: boolean; last: boolean }) {
  const decided = stage.ties.filter((tie) => tie.winnerId).length;
  return (
    <article className="bracket-round" data-fed={fed || undefined} data-feeding={feeding || undefined} data-last={last || undefined}>
      <header>
        <h3>{stage.title}</h3>
        <span className="muted">{stage.ties.length ? `${decided}/${stage.ties.length} decided` : 'Not set yet'}</span>
      </header>
      {stage.ties.length ? <ol>{stage.ties.map((tie) => <li key={tie.id}><BracketMatch tie={tie} userTeamId={userTeamId} teams={teams} /></li>)}</ol>
        : <p className="muted bracket-waiting">Set once the round before is complete.</p>}
    </article>
  );
}

function BracketMatch({ tie, userTeamId, teams }: { tie: BracketTie; userTeamId: string; teams?: Team[] }) {
  const notes = [tie.series && tie.bestOf ? `Best of ${tie.bestOf}` : '', tie.neutral ? 'Neutral court' : '', tie.nextHost ? `Next host: ${tie.nextHost}` : ''].filter(Boolean);
  const state = tie.winnerId ? 'Final' : tie.score ? 'In progress' : 'Pending';
  return (
    <div className="bracket-match">
      <p><span>{notes.length ? notes.join(' · ') : `${tie.home.seed} v ${tie.away.seed}`}</span><span>{state}</span></p>
      {[tie.home, tie.away].map((seed, side) => <div key={seed.standing.teamId} data-lost={tie.winnerId !== undefined && tie.winnerId !== seed.standing.teamId || undefined}
        className={`bracket-club${seed.standing.teamId === userTeamId ? ' user-team' : ''}`}>
        <small>{seed.seed}</small><ClubMark standing={seed.standing} teams={teams} size={26} /><strong>{seed.standing.teamName}</strong>
        {tie.score && <b>{tie.score[side]}</b>}
      </div>)}
    </div>
  );
}

function SummaryCard({ label, value, helper }: { label: string; value: string; helper: string }) {
  return (
    <article className="panel playoff-summary-card">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      <span className="muted">{helper}</span>
    </article>
  );
}

function SeedTeam({ resultScore, seed, userTeamId, winnerId, teams }: { resultScore?: number; seed: PlayoffSeed; userTeamId: string; winnerId?: string; teams?: Team[] }) {
  const isUserTeam = seed.standing.teamId === userTeamId;
  const isWinner = winnerId === seed.standing.teamId;
  return (
    <div className={isUserTeam ? 'seed-team user-team' : isWinner ? 'seed-team winner' : 'seed-team'}>
      <span className="standings-rank">{seed.seed}</span>
      <ClubMark standing={seed.standing} teams={teams} size={34} />
      <div>
        <strong>{seed.standing.teamName}</strong>
        <span>{seed.standing.wins}-{seed.standing.losses} · {seed.standing.pointDifference > 0 ? `+${seed.standing.pointDifference}` : seed.standing.pointDifference}</span>
      </div>
      {typeof resultScore === 'number' && <em>{resultScore}</em>}
    </div>
  );
}

function ordinal(position: number) {
  const suffix = position % 10 === 1 && position % 100 !== 11 ? 'st'
    : position % 10 === 2 && position % 100 !== 12 ? 'nd'
      : position % 10 === 3 && position % 100 !== 13 ? 'rd' : 'th';
  return `${position}${suffix}`;
}
