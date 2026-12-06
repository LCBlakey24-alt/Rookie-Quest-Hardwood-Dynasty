import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { courtBands, detailedSkills, detailGroups, handSkills, preferredHandShare, spotRatings } from '../game/courtSkills';
import { formatMoney, getPlayerContract } from '../game/contracts';
import { derivePlayerRatingBreakdown } from '../game/playerRatingBreakdown';
import { playerSkills, resolvedRole, shotZones, skillLabels, zoneLabels, type OffensiveRole, type ShotLine, type Skill } from '../game/playerSkills';
import { profileGameLog, profileSeasonLine, type Competition } from '../game/playerProfile';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Player, RotationEntry, Team } from '../types/basketball';
import type { SeasonResultArchive } from '../types/careerSave';
import { TeamLogo } from './TeamLogo';
import '../styles/player-profile.css';

export type ProfileData = {
  season: number;
  leagueResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  archive: SeasonResultArchive[];
  teamNames: ReadonlyMap<string, string>;
  rotation: RotationEntry[];
  playerRoles?: Record<string, OffensiveRole>;
  openTactics: () => void;
};

const sections = ['Overview', 'Attributes', 'Stats', 'Game Log'] as const;
const skillGroups: { title: string; keys: Skill[] }[] = [
  { title: 'Shooting & finishing', keys: ['finish', 'paint', 'mid', 'corner', 'above', 'freeThrow'] },
  { title: 'Ball skills', keys: ['handle', 'pass'] },
  { title: 'Defence & rebounding', keys: ['perimeter', 'protect', 'offensiveBoard', 'defensiveBoard'] },
];

export function PlayerProfileScreen({ data, team, player, back }: {
  data: ProfileData; team: Team; player: Player; back: () => void;
}) {
  const [section, setSection] = useState<typeof sections[number]>('Overview');
  const [competition, setCompetition] = useState<Competition>('league');
  const [statSeason, setStatSeason] = useState(data.season);
  const heading = useRef<HTMLHeadingElement>(null);
  const sectionButtons = useRef<Partial<Record<typeof sections[number], HTMLButtonElement | null>>>({});
  function jumpTo(value: typeof sections[number]) {
    setSection(value);
    sectionButtons.current[value]?.focus();
  }
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  const competitionResults = competition === 'league' ? data.leagueResults : data.playoffResults;
  const seasonLine = section === 'Stats'
    ? profileSeasonLine(player.id, team.id, statSeason, data.season, competition, competitionResults, data.archive)
    : undefined;
  const appearances = section === 'Game Log'
    ? profileGameLog(competitionResults, team, player.id, data.teamNames) : [];
  const latestPlayoff = profileGameLog(data.playoffResults, team, player.id, data.teamNames)[0];
  const latest = latestPlayoff ?? profileGameLog(data.leagueResults, team, player.id, data.teamNames)[0];
  const ratings = playerSkills(player);
  const spots = section === 'Attributes' ? spotRatings(player, ratings) : undefined;
  const detail = section === 'Attributes' ? detailedSkills(player, ratings) : undefined;
  const handle = handSkills(player, ratings.handle);
  const contract = getPlayerContract(player, team);
  const slot = data.rotation.find((entry) => entry.playerId === player.id);
  const role = resolvedRole(player, data.playerRoles?.[player.id]);
  const fitness = player.injury ? `${player.injury.severity}: ${player.injury.type}` : (player.fatigue ?? 0) >= 65 ? 'Tired' : 'Available';
  const estimates = section === 'Attributes' ? derivePlayerRatingBreakdown(player) : undefined;

  return (
    <section className="gm-profile" aria-label="GM player profile">
      <button type="button" className="gm-profile-button gm-profile-back" onClick={back}><ArrowLeft size={18} aria-hidden="true" /> Back to roster</button>
      <header className="gm-profile-hero">
        <div className="gm-profile-identity">
          <TeamLogo teamId={team.id} teamName={team.name} logoSrc={team.logoUrl ?? team.miniLogoUrl} size={60} decorative />
          <div>
            <p className="gm-profile-kicker">GM dossier · Season {data.season}</p>
            <h2 ref={heading} tabIndex={-1}>{player.name}</h2>
            <p>{team.name} · {player.position} · Age {player.age} · {player.archetype}</p>
          </div>
        </div>
        <div className="gm-profile-ratings" aria-label="Overall and potential">
          <div><span>Overall</span><strong>{player.overall}</strong></div>
          <div><span>Potential</span><strong>{player.potential}</strong></div>
        </div>
      </header>
      <div className="gm-profile-switcher" role="group" aria-label="Profile sections">
        {sections.map((value) => <button type="button" className="gm-profile-button" key={value} ref={(button) => { sectionButtons.current[value] = button; }} aria-pressed={section === value} onClick={() => setSection(value)}>{value}</button>)}
      </div>
      {section === 'Overview' && (
        <>
          <div className="gm-profile-grid gm-profile-overview">
            <article className="gm-profile-card">
              <p className="gm-profile-kicker">Scouting report</p>
              <h3>Court fit</h3>
              <div className="gm-profile-fit">
                <Rating label="Corner three" value={ratings.corner} />
                <Rating label="Above-the-break three" value={ratings.above} />
                <Rating label="Ball handling" value={ratings.handle} />
                <Rating label="Perimeter defence" value={ratings.perimeter} />
              </div>
              <button type="button" className="gm-profile-button" onClick={() => jumpTo('Attributes')}>Show all attributes <ChevronRight size={17} aria-hidden="true" /></button>
            </article>
            <article className="gm-profile-card">
              <p className="gm-profile-kicker">On-court evidence</p>
              <h3>Latest appearance</h3>
              {latest ? <>
                <p>{latest.won ? 'Win' : 'Loss'} {latest.clubScore}–{latest.opponentScore} · {latest.venue} vs {latest.opponent}</p>
                <Metrics items={[
                  ['Minutes', latest.line.minutes], ['Points', latest.line.points], ['Rebounds', latest.line.rebounds], ['Assists', latest.line.assists],
                ]} />
                {latest.line.shooting && <p className="gm-profile-game-shots">
                  <strong>Threes:</strong> {latest.line.shooting.zones.corner[0]}/{latest.line.shooting.zones.corner[1]} corner · {latest.line.shooting.zones.above[0]}/{latest.line.shooting.zones.above[1]} above the break
                </p>}
                <button type="button" className="gm-profile-button" onClick={() => {
                  setCompetition(latestPlayoff ? 'playoffs' : 'league');
                  jumpTo('Game Log');
                }}>Open game log <ChevronRight size={17} aria-hidden="true" /></button>
              </> : <p>No recorded appearances this season. Play a match to see minutes, points, rebounds and assists here.</p>}
            </article>
          </div>
          <div className="gm-profile-grid gm-profile-overview">
            <article className="gm-profile-card">
              <h3>Rotation &amp; fitness</h3>
              <Metrics items={[
                ['Squad role', player.role], ['Offensive role', role === 'Automatic' ? 'Automatic · no specialist role' : role], ['Planned rotation', slot ? `${slot.minutes} min${slot.isStarter ? ' · Starting five' : ''}` : 'Not in rotation'],
                ['Status', fitness], ['Fatigue', `${player.fatigue ?? 0} / 100`], ['Form', `${player.form} / 100`], ['Morale', `${player.morale} / 100`],
              ]} />
              <button type="button" className="gm-profile-button gm-profile-action" onClick={data.openTactics}>Open tactics &amp; rotation <ChevronRight size={17} aria-hidden="true" /></button>
            </article>
            <article className="gm-profile-card">
              <h3>Contract &amp; development</h3>
              <Metrics items={[
                ['Annual wage', formatMoney(contract.annualWage)],
                ['Contract', `${contract.yearsRemaining} yr · ${contract.status}`],
                ['Development progress', `${player.developmentProgress ?? 0}%`],
                ...(player.nextSeasonContract ? [['Next season agreement', `${formatMoney(player.nextSeasonContract.annualWage)} / yr · ${player.nextSeasonContract.yearsRemaining} yr`] as const] : []),
              ]} />
            </article>
          </div>
        </>
      )}
      {section === 'Attributes' && <>
        <p className="gm-profile-note"><strong>Match-engine ratings, out of 100.</strong> These are skill ratings, not shooting percentages. Form, fatigue, injuries and tactics can affect what happens in a game.</p>
        {spots && <article className="gm-profile-card gm-court-profile">
          <p className="gm-profile-kicker">Shot location ratings</p>
          <h3>Where they score</h3>
          <p>Left and right are from the attacker's view. In new games, stronger spots are used more often within each shot area.</p>
          <div className="gm-court-bands">
            {courtBands.map((band) => <section key={band.label} className="gm-court-band">
              <h4>{band.label}</h4>
              {band.spots.map((spot) => <Rating key={spot.id} label={spot.label} value={spots[spot.id]} />)}
            </section>)}
          </div>
        </article>}
        <article className="gm-profile-card">
          <p className="gm-profile-kicker">Ball security</p>
          <h3>Dribbling by hand</h3>
          <div className="gm-profile-fit">
            <Rating label="Left-hand dribbling" value={handle.left} />
            <Rating label="Right-hand dribbling" value={handle.right} />
          </div>
          <p><strong>{handle.dominant === 'left' ? 'Left' : 'Right'}-hand dominant</strong> · {Math.abs(handle.left - handle.right)}-point gap · {Math.round(100 * preferredHandShare(handle))}% preferred-hand tendency before pressure</p>
          <p>{Math.abs(handle.left - handle.right) >= 16
            ? 'Looks for the stronger hand. A good press can steer them the other way and create turnovers.'
            : 'Uses both hands more readily. The smaller gap makes them harder to steer under pressure.'}</p>
        </article>
        <div className="gm-profile-grid gm-profile-attributes">
          {skillGroups.map((group) => <article className="gm-profile-card" key={group.title}>
            <h3>{group.title}</h3>
            {group.keys.map((key) => <Rating label={skillLabels[key]} value={ratings[key]} key={key} />)}
          </article>)}
        </div>
        {detail && <div className="gm-profile-grid gm-profile-attributes">
          {detailGroups.map((group) => <article className="gm-profile-card" key={group.label}>
            <h3>{group.label}</h3>
            {(Object.keys(group.ratings) as (keyof typeof group.ratings)[]).map((key) =>
              <Rating key={key} label={group.ratings[key]} value={detail[key]} />)}
          </article>)}
        </div>}
        {estimates && <details className="gm-profile-card">
          <summary>Additional scouting estimates</summary>
          <p>Inferred from the player profile. These are not separate match-engine inputs.</p>
          <Metrics items={[
            ['Composure', estimates.mentality.ratings.composure], ['Leadership', estimates.mentality.ratings.leadership],
            ['Work rate', estimates.mentality.ratings.workRate], ['Consistency', estimates.mentality.ratings.consistency],
            ['Coachability', estimates.mentality.ratings.coachability],
          ]} />
        </details>}
      </>}
      {(section === 'Stats' || section === 'Game Log') && <div className="gm-profile-filters">
        {section === 'Stats' && <label>Season <select value={statSeason} onChange={(event) => setStatSeason(Number(event.target.value))}>
          <option value={data.season}>Season {data.season} (current)</option>
          {data.archive.filter((entry) => entry.seasonNumber < data.season).sort((a, b) => b.seasonNumber - a.seasonNumber)
            .map((entry) => <option key={entry.seasonNumber} value={entry.seasonNumber}>Season {entry.seasonNumber}</option>)}
        </select></label>}
        <label>Competition <select value={competition} onChange={(event) => setCompetition(event.target.value as Competition)}>
          <option value="league">Regular season</option>
          <option value="playoffs">Playoffs</option>
        </select></label>
      </div>}
      {section === 'Stats' && <article className="gm-profile-card">
        <h3>Season production</h3>
        {seasonLine ? <>
          <p>{seasonLine.games} recorded appearance{seasonLine.games === 1 ? '' : 's'} for {team.name}.</p>
          <Metrics items={[
            ['Minutes per game', (seasonLine.minutes / seasonLine.games).toFixed(1)], ['Points per game', (seasonLine.points / seasonLine.games).toFixed(1)],
            ['Rebounds per game', (seasonLine.rebounds / seasonLine.games).toFixed(1)], ['Assists per game', (seasonLine.assists / seasonLine.games).toFixed(1)],
            ['Total minutes', seasonLine.minutes], ['Total points', seasonLine.points], ['Total rebounds', seasonLine.rebounds], ['Total assists', seasonLine.assists],
          ]} />
          <Shooting title="Shooting by court area" shooting={seasonLine.shooting} coverage={`Shot detail covers ${seasonLine.trackedGames} of ${seasonLine.games} recorded appearances.`} />
        </> : <p>No box-score appearances recorded for this season and competition. Older saves may not have retained this detail.</p>}
      </article>}
      {section === 'Game Log' && <article className="gm-profile-card">
        <h3>Game log · Season {data.season}</h3>
        <p>Current season only, newest first. Open an appearance to see the shot breakdown.</p>
        {!appearances.length && <p>No box-score appearances recorded for this competition yet.</p>}
        {appearances.map(({ key, opponent, venue, won, clubScore, opponentScore, line }) => (
          <details key={`${competition}:${key}`} className="gm-profile-game">
            <summary>
              <strong>{venue} vs {opponent} · {won ? 'Win' : 'Loss'} {clubScore}–{opponentScore}</strong>
              <span>{line.minutes} min · {line.points} pts · {line.rebounds} reb · {line.assists} ast</span>
            </summary>
            <Shooting title="Game shooting" shooting={line.shooting} />
          </details>
        ))}
      </article>}
    </section>
  );
}

function Rating({ label, value }: { label: string; value: number }) {
  return <div className="gm-profile-rating">
    <span>{label}</span><strong>{value}</strong><progress aria-label={label} max={100} value={value} />
  </div>;
}

function Metrics({ items }: { items: ReadonlyArray<readonly [string, string | number]> }) {
  return <dl className="gm-profile-metrics">
    {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function Shooting({ shooting, title, coverage }: { shooting?: ShotLine; title: string; coverage?: string }) {
  if (!shooting) return <p>Shot detail was not recorded.</p>;
  const rows = [...shotZones.map((zone) => ({ label: zoneLabels[zone], line: shooting.zones[zone] })), { label: 'Free throws', line: shooting.ft }];
  return <section className="gm-profile-shooting" aria-label={title}>
    <h4>{title}</h4>
    {coverage && <p>{coverage}</p>}
    <table>
      <thead><tr><th scope="col">Area</th><th scope="col">Made / Att.</th><th scope="col">Accuracy</th></tr></thead>
      <tbody>{rows.map(({ label, line: [made, attempts] }) => <tr key={label}>
        <th scope="row">{label}</th><td>{made} / {attempts}</td><td>{attempts ? `${(100 * made / attempts).toFixed(1)}%` : '—'}</td>
      </tr>)}</tbody>
    </table>
    <p>{shooting.turnovers} turnover{shooting.turnovers === 1 ? '' : 's'} · {shooting.oreb} offensive rebound{shooting.oreb === 1 ? '' : 's'} in tracked play.</p>
  </section>;
}
