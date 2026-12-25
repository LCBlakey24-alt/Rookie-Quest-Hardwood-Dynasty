import { useState } from 'react';
import { ResultBalancePanel } from './ResultBalancePanel';
import { GameShotChart } from './GameShotChart';
import { Meter } from './Figures';
import { leagueSeasonProfiles, rankAmong, seasonShotProfile, squadImpactBoard,
  type FourFactors, type TeamSeasonProfile } from '../game/seasonAnalytics';
import { shotZones, zoneLabels } from '../game/playerSkills';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';

const percent = (value: number) => `${(100 * value).toFixed(1)}%`;
const perGame = (value: number) => value.toFixed(1);

const factorRows: { key: keyof FourFactors; label: string; explain: string; lowerIsBetter?: true }[] = [
  { key: 'efg', label: 'Shooting (eFG%)', explain: 'Field-goal accuracy with threes counted half extra.' },
  { key: 'turnoverRate', label: 'Ball security', explain: 'Turnovers per handling chance — lower is better.', lowerIsBetter: true },
  { key: 'orebRate', label: 'Offensive boards', explain: 'Own misses rescued with an offensive rebound.' },
  { key: 'ftRate', label: 'Foul pressure', explain: 'Free-throw attempts earned per field-goal attempt.' },
];

const marginSlots = 34;

function MarginStrip({ margins }: { margins: number[] }) {
  const shown = margins.slice(-marginSlots);
  const peak = Math.max(12, ...shown.map(Math.abs));
  // Room for a run of games from the start, so the zero line is there to read the first bars against.
  const slot = 1000 / Math.max(20, shown.length);
  return (
    <svg className="analytics-margin-strip" viewBox="0 0 1000 190" role="img"
      aria-label={`Game margins, oldest to newest: ${shown.join(', ')}`} preserveAspectRatio="xMinYMid meet">
      <line x1="0" y1="95" x2="1000" y2="95" className="analytics-margin-axis" />
      {shown.map((margin, index) => {
        const height = Math.max(3, Math.abs(margin) / peak * 72), won = margin >= 0;
        return <g key={index}>
          <rect x={index * slot + slot * .2} width={slot * .6} y={won ? 95 - height : 95} height={height}
            className={won ? 'analytics-margin-win' : 'analytics-margin-loss'}>
            <title>{won ? 'Won' : 'Lost'} by {Math.abs(margin)}</title>
          </rect>
          <text x={index * slot + slot / 2} y={won ? 95 - height - 6 : 95 + height + 15} textAnchor="middle" aria-hidden="true">{won ? '+' : '−'}{Math.abs(margin)}</text>
        </g>;
      })}
    </svg>
  );
}

export function AnalyticsScreen({ regular, postseason, teams, userTeamId }: {
  regular: SimulatedGameResult[]; postseason: SimulatedGameResult[]; teams: Team[]; userTeamId: string;
}) {
  const [page, setPage] = useState<'Profile' | 'Four factors' | 'Player impact' | 'Shooting' | 'Result balance'>('Profile');
  const results = [...regular, ...postseason];
  const tabs = <nav className="viewport-sections analytics-sections" aria-label="Analytics pages">{(['Profile', 'Four factors', 'Player impact', 'Shooting', 'Result balance'] as const).map(tab => <button key={tab} className={`option-button${page === tab ? ' selected' : ''}`} aria-pressed={page === tab} onClick={() => setPage(tab)}>{tab}</button>)}</nav>;
  if(page === 'Result balance') return <section className="analytics-screen" aria-label="Season analytics">{tabs}<ResultBalancePanel regular={regular} postseason={postseason}/></section>;
  const team = teams.find(({ id }) => id === userTeamId);
  const profiles = leagueSeasonProfiles(results, teams);
  const mine = profiles.find((profile) => profile.teamId === userTeamId);
  if (!team || !mine) {
    return <section className="analytics-screen" aria-label="Season analytics">
      {tabs}
      <div className="screen-heading"><div>
        <p className="eyebrow">Analytics</p>
        <h3>Season analytics</h3>
        <p className="muted">Play your first league game to see shooting, turnovers, rebounding and free throws.</p>
      </div></div>
    </section>;
  }
  const leagueAverage = (value: (profile: TeamSeasonProfile) => number) =>
    profiles.reduce((sum, profile) => sum + value(profile), 0) / profiles.length;
  const rank = (value: (profile: TeamSeasonProfile) => number, lowerIsBetter = false) =>
    rankAmong(profiles, userTeamId, value, lowerIsBetter);
  const rankChip = (value: number | null) => value === null ? null
    : <span className={`chip analytics-rank${value <= 3 ? ' analytics-rank-good' : value >= profiles.length - 2 ? ' analytics-rank-poor' : ''}`}>{ordinalLabel(value)} of {profiles.length}</span>;
  const impact = squadImpactBoard(results, team);
  const shots = seasonShotProfile(results, userTeamId);
  const lastTen = mine.lastTen.filter(Boolean).length;
  return (
    <section className="analytics-screen" aria-label="Season analytics">
      {tabs}
      <div className="screen-heading"><div>
        <p className="eyebrow">Analytics · {mine.games} {mine.games === 1 ? 'game' : 'games'} charted</p>
        <h3 id="analytics-profile-heading">Season profile</h3>
        <p className="muted">How {team.name} win and lose, against the {profiles.length} clubs with charted games.</p>
      </div><span className="chip">{mine.wins}–{mine.games - mine.wins}</span></div>
      {page === 'Profile' && <article className="panel" aria-labelledby="analytics-profile-heading">
        <dl className="gm-core-list analytics-core">
          <div className="gm-core-row"><dt>Points for</dt><dd>{perGame(mine.pointsFor)} {rankChip(rank((p) => p.pointsFor))}</dd></div>
          <div className="gm-core-row"><dt>Points against</dt><dd>{perGame(mine.pointsAgainst)} {rankChip(rank((p) => p.pointsAgainst, true))}</dd></div>
          <div className="gm-core-row"><dt>Last {mine.lastTen.length}</dt><dd>{lastTen}–{mine.lastTen.length - lastTen}</dd></div>
          <div className="gm-core-row"><dt>Close games (≤5)</dt><dd>{mine.closeRecord[0]}–{mine.closeRecord[1]}</dd></div>
          <div className="gm-core-row"><dt>Blowouts (≥20)</dt><dd>{mine.blowoutRecord[0]}–{mine.blowoutRecord[1]}</dd></div>
        </dl>
        <h4>Game margins</h4>
        <MarginStrip margins={mine.margins} />
        <p className="muted">Bars above the line are wins, below are losses; taller is a wider margin. Newest game on the right.</p>
      </article>}

      {page === 'Four factors' && <article className="panel" aria-labelledby="analytics-factors-heading">
        <div className="panel-header">
          <div>
            <h3 id="analytics-factors-heading">Shooting, turnovers, rebounds and free throws</h3>
          </div>
        </div>
        <div className="player-shot-table-wrap" role="region" aria-label="Four factors" tabIndex={0}>
          <table className="player-shot-table analysis-table">
            <caption>Your attack, what opponents manage against you, and the league average. Rank is among the {profiles.length} clubs with charted games.</caption>
            <thead><tr><th scope="col">Factor</th><th scope="col">Attack</th><th scope="col">Defence</th><th scope="col">League avg</th></tr></thead>
            <tbody>{factorRows.map(({ key, label, explain, lowerIsBetter }) => (
              <tr key={key}>
                <th scope="row">{label}<small className="muted analytics-factor-note">{explain}</small></th>
                <td><span className="factor-figure"><b>{percent(mine.attack[key])}</b> {rankChip(rank((p) => p.attack[key], lowerIsBetter))}</span>
                  <Meter value={mine.attack[key]} max={2 * leagueAverage((p) => p.attack[key])} mark={leagueAverage((p) => p.attack[key])} /></td>
                <td><span className="factor-figure"><b>{percent(mine.defence[key])}</b> {rankChip(rank((p) => p.defence[key], !lowerIsBetter))}</span>
                  <Meter value={mine.defence[key]} max={2 * leagueAverage((p) => p.attack[key])} mark={leagueAverage((p) => p.attack[key])} tone="quiet" /></td>
                <td>{percent(leagueAverage((p) => p.attack[key]))}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="muted analysis-caveat">Defence reads what opponents managed against you, so a low opponent eFG% and a high opponent turnover rate are good. The tick on each bar is the league average.</p>
      </article>}

      {page === 'Player impact' && <article className="panel" aria-labelledby="analytics-impact-heading">
        <div className="panel-header">
          <div>
            <h3 id="analytics-impact-heading">Points created and conceded</h3>
          </div>
        </div>
        {impact.length ? <>
          <div className="player-shot-table-wrap" role="region" aria-label="Player value board" tabIndex={0}>
            <table className="player-shot-table analysis-table">
              <caption>Per coached game: points created (scored plus assisted), points conceded straight after own turnovers and misses, and the net swing.</caption>
              <thead><tr><th scope="col">Player</th><th scope="col">Games</th><th scope="col">Created</th><th scope="col">Cost</th><th scope="col">Net</th><th scope="col">Positive nights</th></tr></thead>
              <tbody>{impact.map((row) => (
                <tr key={row.playerId}>
                  <th scope="row">{row.name} <small className="muted">{row.position}</small></th>
                  <td>{row.tracked}</td>
                  <td>{perGame(row.createdPerGame)}</td>
                  <td>{perGame(row.costPerGame)}</td>
                  <td className={row.netPerGame > 0 ? 'analysis-edge' : row.netPerGame < 0 ? 'analysis-deficit' : undefined}>{row.netPerGame >= 0 ? '+' : '−'}{perGame(Math.abs(row.netPerGame))}</td>
                  <td>{percent(row.positiveShare)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="muted analysis-caveat">Tracked in games you coached or prepared; background fixtures don’t record the possession ledger.</p>
        </> : <p className="muted">Coach or prepare a fixture and the possession ledger starts tracking who creates and who gives points back.</p>}
      </article>}

      {page === 'Shooting' && <article className="panel" aria-labelledby="analytics-shots-heading">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Where the shots come from</p>
            <h3 id="analytics-shots-heading">Season shot profile</h3>
          </div>
        </div>
        <div className="player-shot-table-wrap" role="region" aria-label="Season shooting by zone" tabIndex={0}>
          <table className="player-shot-table analysis-table">
            <caption>Season makes and attempts by zone, with each zone’s share of all attempts.</caption>
            <thead><tr><th scope="col">Zone</th><th scope="col">Makes / attempts</th><th scope="col">Accuracy</th><th scope="col">Share of shots</th></tr></thead>
            <tbody>{(() => {
              const total = shotZones.reduce((sum, zone) => sum + shots.line.zones[zone][1], 0);
              return shotZones.map((zone) => {
                const [made, attempts] = shots.line.zones[zone];
                return <tr key={zone}>
                  <th scope="row">{zoneLabels[zone]}</th>
                  <td>{made} / {attempts}</td>
                  <td>{attempts ? percent(made / attempts) : '—'}</td>
                  <td>{total ? percent(attempts / total) : '—'}</td>
                </tr>;
              });
            })()}</tbody>
          </table>
        </div>
        {shots.gamesWithSpots > 0 && <>
          <GameShotChart shooting={shots.line} title="Season shot chart" />
          <p className="muted analysis-caveat">Exact court spots are recorded in the {shots.gamesWithSpots} {shots.gamesWithSpots === 1 ? 'fixture' : 'fixtures'} you coached or prepared.</p>
        </>}
      </article>}
    </section>
  );
}

function ordinalLabel(rank: number) {
  const tens = rank % 100;
  if (tens >= 11 && tens <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1: return `${rank}st`;
    case 2: return `${rank}nd`;
    case 3: return `${rank}rd`;
    default: return `${rank}th`;
  }
}
