import type { LeagueKey } from '../data/competitions';
import { tableZone, type TableGroup, type TableZone } from '../game/leagueTable';
import type { PlayoffSeed } from '../game/playoffs';
import type { BracketStage, BracketTie, PlayoffView } from '../game/playoffView';
import type { Standing } from '../types/basketball';

type PlayoffsScreenProps = {
  league: LeagueKey;
  /** The regular season is over and the bracket exists. */
  ready: boolean;
  gamesPlayed: number;
  totalGames: number;
  standings: Standing[];
  groups: TableGroup[];
  view: PlayoffView;
  userTeamId: string;
  /** A line about what this postseason decides, where it is more than a title. */
  intro?: string;
  simulateLabel?: string;
  onSimulate: () => void;
  onPlayMyGame?: () => void;
  onCoachLive?: () => void;
};

const qualifies = (zone: TableZone) => zone === 'Playoffs' || zone === 'Play-In' || zone === 'Promotion' || zone === 'Promotion playoffs';
const zoneStatus: Record<TableZone, string> = {
  Playoffs: 'In', 'Play-In': 'Play-In', Outside: 'Out', Relegation: 'Out', Promotion: 'Up', 'Promotion playoffs': 'In',
};

/** One Playoffs page for every league: the race before the bracket exists, then the bracket stage by stage. */
export function PlayoffsScreen({ league, ready, gamesPlayed, totalGames, standings, groups, view, userTeamId, intro, simulateLabel,
  onSimulate, onPlayMyGame, onCoachLive }: PlayoffsScreenProps) {
  if (!ready || !view.stages.some((stage) => stage.ties.length)) {
    return <PlayoffRace league={league} gamesPlayed={gamesPlayed} totalGames={totalGames} standings={standings} groups={groups} userTeamId={userTeamId} />;
  }
  const { champion, seeds, stages, next, eliminated } = view;
  const topSeed = seeds[0];
  const lowestSeed = [...seeds].sort((a, b) => b.seed - a.seed || a.standing.winPercentage - b.standing.winPercentage)[0];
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
        <SummaryCard label="Lowest Seed" value={lowestSeed?.standing.shortName ?? '—'} helper={lowestSeed ? lowestSeed.standing.teamName : 'Awaiting bracket'} />
        <SummaryCard label="Your Status" value={userSeed ? `Seed ${userSeed.seed}` : 'Missed'} helper={userState} />
        <SummaryCard label="Champion" value={champion?.standing.shortName ?? 'TBD'} helper={champion ? champion.standing.teamName : 'Final pending'} />
      </section>

      <section className="result-grid">
        <article className="panel playoff-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Next Action</p>
              <h3>Postseason control</h3>
            </div>
            <span className="chip">{next ? 'Ready' : 'Complete'}</span>
          </div>
          <div className="assistant-notes">
            <PlayoffNote title="Bracket status" body={next ? `${next} next. ${decided} of ${ties.length} matchups decided so far.` : 'The postseason is complete and the champion has been crowned.'} />
            <PlayoffNote title="User club" body={userSeed ? `Your club qualified as seed ${userSeed.seed}.` : 'Your club missed the postseason and can only watch the bracket unfold.'} />
          </div>
        </article>

        <article className="panel playoff-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Race Story</p>
              <h3>Seeds and threats</h3>
            </div>
            <span className="chip">Scout view</span>
          </div>
          <div className="assistant-notes">
            <PlayoffNote title="Favourite" body={topSeed ? `${topSeed.standing.teamName} ${champion ? 'entered' : 'enter'} as the top seed with a ${topSeed.standing.wins}-${topSeed.standing.losses} record.` : 'No favourite yet.'} />
            <PlayoffNote title="Dark horse" body={lowestSeed ? describeDarkHorse(lowestSeed.standing, eliminated, champion) : 'No dark horse yet.'} />
          </div>
        </article>
      </section>

      {next && <div className="playoff-actions">
        {onCoachLive && <button className="primary-action playoff-action" data-controller-primary onClick={onCoachLive}>Coach Playoff Game Live</button>}
        {onPlayMyGame && <button className="secondary-action playoff-action" onClick={onPlayMyGame}>Play My Playoff Game</button>}
        <button className={`${onCoachLive ? 'secondary-action' : 'primary-action'} playoff-action`} data-controller-primary={onCoachLive ? undefined : true}
          onClick={onSimulate}>{simulateLabel ?? `Simulate ${next}`}</button>
      </div>}

      {champion && (
        <article className="panel champion-panel">
          <p className="eyebrow">{league} Champion</p>
          <h3>{champion.standing.teamName}</h3>
          <p className="muted">Seed {champion.seed} completed the postseason run and lifted the title.</p>
        </article>
      )}

      <section className="playoff-stage-grid">
        {stages.map((stage) => <PlayoffStage stage={stage} userTeamId={userTeamId} key={stage.title} />)}
      </section>
    </section>
  );
}

/** Before the bracket exists: who is in the playoff places right now. */
function PlayoffRace({ league, gamesPlayed, totalGames, standings, groups, userTeamId }: {
  league: LeagueKey; gamesPlayed: number; totalGames: number; standings: Standing[]; groups: TableGroup[]; userTeamId: string;
}) {
  const group = groups.find((g) => g.rows.some((row) => row.teamId === userTeamId)) ?? groups[0];
  const zones = group.rows.map((_, index) => tableZone(league, group.rows, index, standings));
  const qualifying = zones.filter(qualifies).length;
  const started = standings.some((row) => row.played > 0);
  const userIndex = group.rows.findIndex((row) => row.teamId === userTeamId);
  const userZone = userIndex >= 0 ? zones[userIndex] : 'Outside';
  const cut = started ? group.rows[qualifying - 1] : undefined;
  const where = group.name ? ` in the ${group.name}` : '';
  const projected = group.rows.slice(0, qualifying).map((standing, index) => ({ seed: index + 1, standing }));

  return (
    <section className="playoffs-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">{league} Playoffs</p>
          <h3>Playoff race locked</h3>
          <p className="muted">Finish the regular season before the postseason bracket is generated.</p>
        </div>
        <span className="chip">{gamesPlayed.toLocaleString('en-GB')}/{totalGames.toLocaleString('en-GB')} games played</span>
      </div>

      <section className="playoff-summary-grid">
        <SummaryCard label="Games Remaining" value={Math.max(0, totalGames - gamesPlayed).toLocaleString('en-GB')} helper="Regular season fixtures left" />
        <SummaryCard label="Playoff Places" value={`Top ${qualifying}`} helper={groups.length > 1 ? 'In each table' : 'Qualify for postseason'} />
        <SummaryCard label="Current Cut" value={cut?.shortName ?? '—'} helper={cut ? `${ordinal(qualifying)} place right now${where}` : 'Set after the first games'} />
        <SummaryCard label="Your Status" value={started ? zoneStatus[userZone] : '—'} helper={started ? 'Based on current table' : 'Set after the first games'} />
      </section>

      <section className="result-grid">
        <article className="panel playoff-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Playoff Picture</p>
              <h3>Current projection</h3>
            </div>
            <span className="chip">Locked after season</span>
          </div>
          <div className="assistant-notes">
            <PlayoffNote title="Top seed" body={started && group.rows[0] ? `${group.rows[0].teamName} currently lead the playoff race${where}.` : 'No playoff race yet.'} />
            <PlayoffNote title="Cutline" body={cut ? `${cut.teamName} currently hold the final playoff place${where}.` : `The top ${qualifying} will qualify once the table forms.`} />
            <PlayoffNote title="Your path" body={!started ? 'Your path appears after the first games.' : qualifies(userZone) ? `Your club is currently ${ordinal(userIndex + 1)}${where}.` : 'Your club is currently outside the playoff places.'} />
          </div>
        </article>

        <article className="panel playoff-panel">
          <p className="eyebrow">Current Top {qualifying}{group.name ? ` · ${group.name}` : ''}</p>
          <h3>Projected qualifiers</h3>
          <div className="seed-list">
            {projected.map((seed) => <SeedTeam seed={seed} userTeamId={userTeamId} key={seed.standing.teamId} />)}
          </div>
        </article>
      </section>
    </section>
  );
}

function PlayoffStage({ stage, userTeamId }: { stage: BracketStage; userTeamId: string }) {
  const decided = stage.ties.filter((tie) => tie.winnerId).length;
  return (
    <article className="panel playoff-stage-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Playoff Stage</p>
          <h3>{stage.title}</h3>
        </div>
        <span className="chip">{stage.ties.length ? `${decided}/${stage.ties.length}` : 'Locked'}</span>
      </div>
      <div className="playoff-stage-list">
        {stage.ties.length ? stage.ties.map((tie) => <PlayoffMatchupCard tie={tie} userTeamId={userTeamId} key={tie.id} />)
          : <p className="muted">This stage unlocks after the previous round is complete.</p>}
      </div>
    </article>
  );
}

function PlayoffMatchupCard({ tie, userTeamId }: { tie: BracketTie; userTeamId: string }) {
  const notes = [tie.series && tie.bestOf ? `Best of ${tie.bestOf}` : '', tie.neutral ? 'Neutral court' : '', tie.nextHost ? `Next host: ${tie.nextHost}` : ''].filter(Boolean);
  const state = tie.winnerId ? 'Final' : tie.score ? 'In progress' : 'Pending';
  return (
    <div className="playoff-matchup-card">
      <div className="panel-header">
        <div>
          <p className="eyebrow">{notes.length ? notes.join(' · ') : tie.round}</p>
          <strong>Seed {tie.home.seed} vs Seed {tie.away.seed}</strong>
        </div>
        <span className="chip">{state}</span>
      </div>
      <SeedTeam resultScore={tie.score?.[0]} seed={tie.home} userTeamId={userTeamId} winnerId={tie.winnerId} />
      <div className="playoff-versus">VS</div>
      <SeedTeam resultScore={tie.score?.[1]} seed={tie.away} userTeamId={userTeamId} winnerId={tie.winnerId} />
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

function PlayoffNote({ body, title }: { body: string; title: string }) {
  return (
    <div className="assistant-note">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}

function SeedTeam({ resultScore, seed, userTeamId, winnerId }: { resultScore?: number; seed: PlayoffSeed; userTeamId: string; winnerId?: string }) {
  const isUserTeam = seed.standing.teamId === userTeamId;
  const isWinner = winnerId === seed.standing.teamId;
  return (
    <div className={isUserTeam ? 'seed-team user-team' : isWinner ? 'seed-team winner' : 'seed-team'}>
      <span className="standings-rank">{seed.seed}</span>
      <span className="team-dot" style={{ background: seed.standing.primaryColor }} />
      <div>
        <strong>{seed.standing.teamName}</strong>
        <span>{seed.standing.wins}-{seed.standing.losses} · {seed.standing.pointDifference > 0 ? `+${seed.standing.pointDifference}` : seed.standing.pointDifference}</span>
      </div>
      {typeof resultScore === 'number' && <em>{resultScore}</em>}
    </div>
  );
}

/** The lowest seed's story so far: still alive, knocked out, or champions. */
function describeDarkHorse(team: Standing, eliminated: Set<string>, champion: PlayoffSeed | null) {
  if (champion?.standing.teamId === team.teamId) return `${team.teamName} went from the lowest seed to champions.`;
  return eliminated.has(team.teamId) ? `${team.teamName} entered as the lowest seed and have been knocked out.`
    : `${team.teamName} are the lowest seed but still alive in the bracket.`;
}

function ordinal(position: number) {
  const suffix = position % 10 === 1 && position % 100 !== 11 ? 'st'
    : position % 10 === 2 && position % 100 !== 12 ? 'nd'
      : position % 10 === 3 && position % 100 !== 13 ? 'rd' : 'th';
  return `${position}${suffix}`;
}
