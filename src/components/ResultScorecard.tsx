import { useId } from 'react';
import { LeadTrack, GameStar } from './Broadcast';
import { margins } from '../game/broadcast';
import type { CourtGame } from './TacticalCourt';
import { GameShotChart } from './GameShotChart';
import { mergeShotLines } from '../game/playerSkills';
import { reportClub, reportPlayer } from '../game/matchPresentation';
import { KitThumbnail } from './UniformImage';
import { ArenaInterior } from './ArenaInterior';
import type { SimulatedGameResult, PlayerBoxScore } from '../game/simulateGame';
import { regulationPeriods } from '../game/competitionRules';
import type { Team } from '../types/basketball';
import { events } from '../game/arenaOperations';
import { MatchVenueHeader } from './MatchVenueHeader';
import { MatchScoreboard } from './MatchScoreboard';
import { StatsTable } from './StatsTable';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import '../styles/result-scorecard.css';

function ScoringLeaders({ team, box, side }: { team: Team; box: PlayerBoxScore[]; side: import('../game/clubVisuals').KitSide }) {
  const high = Math.max(...box.map(player => player.points));
  if (!(high > 0)) return null;
  const leaders = box.filter(player => player.points === high);
  const portrait = leaders.length === 1 && reportPlayer(team, leaders[0]);
  return <div className="result-scoring-leader">
    {portrait ? <PlayerPortrait player={portrait} team={team} kitSide={side} compact decorative /> :
      <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.miniLogoUrl ?? team.logoUrl} size={32} decorative />}
    <div><small>{team.shortName}</small><strong>{leaders.map(player => player.playerName).join(' / ')}</strong></div>
    <span><b>{high}</b> PTS</span>
  </div>;
}

type Props = { game: SimulatedGameResult; home: Team; away: Team; recording?: CourtGame };

export function ResultShotMaps({ game, home, away, recording }: Props) {
  const { homeBoxScore = [], awayBoxScore = [] } = game;
  return [homeBoxScore, awayBoxScore].map((rows, i) => {
    if (!rows.some(row => row.shooting?.spots)) return null;
    const team = i === 0 ? home : away;
    const shots = rows.map(row => row.shooting).reduce(mergeShotLines, undefined);
    return <details className="result-uniforms" key={game.fixtureId + '/' + team.id}>
      <summary>{team.name} shot map</summary>
      <GameShotChart title={team.shortName + ' shot chart'} shooting={shots} result={{ teamId: team.id, players: rows, recording }} />
    </details>;
  });
}

export function ResultScorecard({ game, home, away, recording }: Props) {
  const headingId = useId();
  const periodsId = useId();
  const leadersId = useId();
  const uniforms = { home: reportClub(home, game.presentation, 'home'), away: reportClub(away, game.presentation, 'away') };
  const winner = game.winnerTeamId === home.id ? home : away;
  const margin = Math.abs(game.homeScore - game.awayScore);
  const overtimeCount = game.overtimePeriods?.length ?? 0;
  const halves = regulationPeriods(game.competitionRulesId) === 2;
  const periods = game.quarterScores?.length
    ? game.quarterScores.map((score, index) => ({ label: (halves ? 'H' : 'Q') + (index + 1), ...score }))
    : [game.firstHalf, game.secondHalf].flatMap((score, index) => score ? [{ label: 'H' + (index + 1), ...score }] : []);
  const overtime = game.overtimePeriods?.length
    ? game.overtimePeriods.map((score, index) => ({ label: 'OT' + (index + 1), ...score }))
    : game.overtime ? [{ label: 'OT', ...game.overtime }] : [];
  const splits = [...periods, ...overtime];
  const { homeBoxScore = [], awayBoxScore = [] } = game;
  const leaders = homeBoxScore.some(row => row.points > 0) && awayBoxScore.some(row => row.points > 0);

  return <article className="result-scorecard" aria-labelledby={headingId}>
    <MatchVenueHeader title="Match report" grade={game.presentation?.grade} headingId={headingId} home={home} neutral={game.neutralVenue}
      rules={game.competitionRulesId} summary={`${winner.name} win by ${margin}`} />
    {game.arenaNight && <p className="muted result-attendance">Attendance {game.arenaNight.attendance.toLocaleString()} / {game.arenaNight.seats.toLocaleString()}{game.arenaNight.event && ' · ' + events[game.arenaNight.event].name}</p>}
    {game.arenaNight?.levels && <ArenaInterior levels={game.arenaNight.levels}/>}
    <MatchScoreboard label="Final score" home={{ team: uniforms.home, score: game.homeScore }} away={{ team: uniforms.away, score: game.awayScore }}>
      <strong>Final</strong>
      {(game.overtime || overtimeCount > 0) && <span>{overtimeCount > 1 ? overtimeCount + 'OT' : 'OT'}</span>}
    </MatchScoreboard>
    <div className="final-spotlight">
      <GameStar game={game} home={uniforms.home} away={uniforms.away}/>
      {splits.length > 0 && <LeadTrack home={uniforms.home} away={uniforms.away} points={margins(splits)} />}
    </div>
    <ResultShotMaps game={game} home={home} away={away} recording={recording} />
    {game.kits && <details className="result-uniforms"><summary>Game uniforms</summary><div className="directory-uniforms">
      {(['home','away'] as const).map(side => {
        const team = uniforms[side];
        const strip = game.kits![side];
        return <figure key={side}><KitThumbnail team={team} side={strip}/><figcaption>{team.shortName} · {strip==='alternate'?'Third':strip==='home'?'Home':'Away'}</figcaption></figure>;
      })}
    </div></details>}
    {(splits.length > 0 || leaders) && <div className="result-scorecard-evidence">
      {splits.length > 0 && <section className="result-linescore" aria-labelledby={periodsId}>
        <h3 id={periodsId}>Score by period</h3>
        <StatsTable label="Score by period" columns={['Club', ...splits.map(period => period.label), 'Final']}>
          {([home, away] as const).map((team, index) => <tr key={team.id}>
            <th scope="row"><abbr title={team.name}>{team.shortName}</abbr></th>
            {splits.map(period => <td key={period.label}>{index === 0 ? period.homeScore : period.awayScore}</td>)}
            <td><strong>{index === 0 ? game.homeScore : game.awayScore}</strong></td>
          </tr>)}
        </StatsTable>
      </section>}
      {leaders && <section className="result-leaders" aria-labelledby={leadersId}>
        <h3 id={leadersId}>Leading scorers</h3>
        <ScoringLeaders team={uniforms.home} box={homeBoxScore} side={game.kits?.home ?? "home"} />
        <ScoringLeaders team={uniforms.away} box={awayBoxScore} side={game.kits?.away ?? "away"} />
      </section>}
    </div>}
  </article>;
}
