import { peakAgeEstimate } from '../game/careerAging';
import { transferAgent } from '../game/transferAgents';
import { clubPlayerTotals, nextTarget } from '../game/clubStory';
import { activePair, otherMember, playerPersonality, playerTrust, roomState } from '../game/dressingRoom';
import { mediaProfile } from '../game/postgamePress';
import type { GMCommunications } from '../game/gmCommunications';
import { useCurrency } from './useCurrency';
import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Clock3, Handshake, MessagesSquare, ShieldCheck, Trophy } from 'lucide-react';
import { dribblingHandLabel, handSkills } from '../game/courtSkills';
import { getPlayerContract } from '../game/contracts';
import { playerSkills, resolvedRole, shotZones, zoneLabels, type OffensiveRole, type ShotLine } from '../game/playerSkills';
import { profileGameLog, profileSeasonLine, type Competition } from '../game/playerProfile';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Player, RotationEntry, Team } from '../types/basketball';
import type { SeasonResultArchive } from '../types/careerSave';
import { PlayerPortrait } from './PlayerPortrait';
import { physicalProfile, heightFeetInches } from '../game/physicalProfile';
import { secondaryPositions } from '../game/positionFamiliarity';
import { detailedSkills } from '../game/courtSkills';
import { ProfileAttributes } from './ProfileAttributes';
import { courtTendencies,tendencyLabels,type TendencyKey } from '../game/courtTendencies';
import { PlayerAbilityBadges } from './PlayerAbilityBadges';
import { PlayerImpactCard } from './PlayerImpactCard';
import { GameShotChart } from './GameShotChart';
import '../styles/player-profile.css';
import { offensiveFitReport, preferenceLabel } from '../game/playerRoleFit';

export type ProfileData = {
  communications?: GMCommunications;
  season: number;
  leagueResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  playInResults?: SimulatedGameResult[];
  archive: SeasonResultArchive[];
  teamNames: ReadonlyMap<string, string>;
  rotation: RotationEntry[];
  playerRoles?: Record<string, OffensiveRole>;
  openTactics: () => void;
};

export type ProfileRoom = {
  requests: readonly string[];
  onTalk: (playerId: string) => void;
  onTransfer?: (id: string) => void;
  blocked?: boolean;
};
const priorityIcons = { minutes: Clock3, security: ShieldCheck, winning: Trophy, loyalty: Handshake };
const sections = ['Overview', 'Attributes', 'Tendencies', 'Badges', 'Stats', 'Game Log'] as const;
export function PlayerProfileScreen({ data, team, player, back, room }: {
  data: ProfileData; team: Team; player: Player; back: () => void; room?: ProfileRoom;
}) {
  const { compact: formatMoney } = useCurrency();
  const [section, setSection] = useState<typeof sections[number]>('Overview');
  const [competition, setCompetition] = useState<Competition>('league');
  const [expandedAppearance, setExpandedAppearance] = useState<string | null>(null);
  const [statSeason, setStatSeason] = useState(data.season);
  const [seasonStatDisplay, setSeasonStatDisplay] = useState<'per-game' | 'totals'>('per-game');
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

  const competitionResults = competition === 'league' ? data.leagueResults : competition === 'playIn' ? data.playInResults ?? [] : data.playoffResults;
  const seasonLine = section === 'Stats'
    ? profileSeasonLine(player.id, team.id, statSeason, data.season, competition, competitionResults, data.archive)
    : undefined;
  const archivedStints = section === 'Stats' && statSeason < data.season
    ? data.archive.find((row) => row.seasonNumber === statSeason)?.otherTradeStints?.[competition]?.filter((row) => row.playerId === player.id) ?? []
    : [];
  const appearances = section === 'Game Log'
    ? profileGameLog(competitionResults, team, player.id, data.teamNames) : [];
  const latestPlayoff = profileGameLog(data.playoffResults, team, player.id, data.teamNames)[0];
  const latestPlayIn = !latestPlayoff && data.playInResults ? profileGameLog(data.playInResults, team, player.id, data.teamNames)[0] : undefined;
  const media = mediaProfile(player.id);
  const personality = playerPersonality(player);
  const PriorityIcon = priorityIcons[personality.priority];
  const trust = playerTrust({ gmCommunications: data.communications }, player.id);
  const dressingRoom = roomState(data.communications, team, data.season);
  const member = dressingRoom.players[player.id];
  const pair = activePair(dressingRoom, player.id);
  const partner = pair && team.roster.find(p => p.id === otherMember(pair, player.id));
  const record = clubPlayerTotals(player.id, team.id, data.archive,
    [...data.leagueResults, ...(data.playInResults ?? []), ...data.playoffResults]);
  const target = nextTarget(record.points);
  const latest = latestPlayoff ?? latestPlayIn ?? profileGameLog(data.leagueResults, team, player.id, data.teamNames)[0];
  const ratings = playerSkills(player);
  const hand = handSkills(player, ratings.handle);
  const frame = physicalProfile(player, detailedSkills(player, ratings));
  const contract = getPlayerContract(player, team);
  const slot = data.rotation.find((entry) => entry.playerId === player.id);
  const role = resolvedRole(player, data.playerRoles?.[player.id],true);
  const style = offensiveFitReport(player);
  const expectedAge=peakAgeEstimate(player,team.roster.some(p=>p.id===player.id));
  const fitness = player.injury ? `${player.injury.severity}: ${player.injury.type}` : (player.fatigue ?? 0) >= 65 ? 'Tired' : 'Available';

  return (
    <section className="gm-profile" aria-label="GM player profile">
      <button type="button" className="gm-profile-button gm-profile-back" data-controller-back onClick={back}><ArrowLeft size={18} aria-hidden="true" /> Back to roster</button>
      <header className="gm-profile-hero">
        <div className="gm-profile-identity">
          <PlayerPortrait player={player} team={team} />
          <div>
            <p className="gm-profile-kicker">GM dossier · Season {data.season}</p>
            <h2 ref={heading} tabIndex={-1}>{player.name}</h2>
            <p>{team.name} · {[player.position,...secondaryPositions(player)].join(' / ')} · Age {player.age} · {player.archetype}</p>
            <p>{heightFeetInches(frame.height)} · {frame.height} cm · {frame.weight} kg</p>
            <p>Media · {media.label} · <strong>Trust {trust > 0 ? '+' : ''}{trust}</strong></p>
          </div>
        </div>
        <div className="gm-profile-personality">
          <p className="gm-profile-kicker"><PriorityIcon size={16} aria-hidden="true" /> Dressing room</p>
          <strong>{personality.name}</strong>
          <p>{personality.description}</p>
          {member?.request && <p className="gm-profile-transfer">Transfer requested · {member.request === 'broken' ? 'Broken promise' : 'Playing time'}</p>}
          {member?.pledge && <p>Role review · {member.pledge.target} min/game · {member.pledge.minutes.length} of 3 games</p>}
          {pair && partner && <p>Paired with {partner.name} · {pair.games} of 3 games</p>}
          {room?.blocked && <p>Finish the game to hold a one-to-one.</p>}
        </div>
        <div className="gm-profile-summary">
          <div className="gm-profile-ratings" aria-label="Overall and expected peak">
            <div><span>Overall</span><strong>{player.overall}</strong></div>
            <div><span>Expected Peak{expectedAge?' · '+expectedAge:''}</span><strong>{player.potential}</strong></div>
          </div>
          {room && <button type="button" className="gm-profile-button gm-profile-action" disabled={room.blocked}
            onClick={() => room.onTalk(player.id)}><MessagesSquare size={17} aria-hidden="true" /> One-to-one</button>}
        </div>
      </header>
      <div className="gm-profile-switcher" role="group" aria-label="Profile sections">
        {sections.map((value) => <button type="button" className="gm-profile-button" key={value} ref={(button) => { sectionButtons.current[value] = button; }} aria-pressed={section === value} onClick={() => setSection(value)}>{value}</button>)}
      </div>
      {section === 'Overview' && (
        <>
          <article className="gm-profile-card player-ledger">
            <div><p className="gm-profile-kicker">With you at {team.shortName}</p>
              <strong>{record.games} GP · {record.points} PTS · {record.rebounds} REB · {record.assists} AST</strong>
              <p>{target - record.points} more to reach {target} points in recorded games.</p></div>
            <div><p className="gm-profile-kicker">In the spotlight</p><strong>{media.label}</strong><p>{media.clue}</p></div>
          </article>
          <div className="gm-profile-grid gm-profile-overview">
            <article className="gm-profile-card">
              <h3>Key ratings</h3>
              <div className="gm-profile-fit">
                {player.position === 'C' || player.position === 'PF' ? <>
                  <Rating label="Rim finishing" value={ratings.finish} />
                  <Rating label="Rim protection" value={ratings.protect} />
                  <Rating label="Offensive rebounding" value={ratings.offensiveBoard} />
                  <Rating label="Defensive rebounding" value={ratings.defensiveBoard} />
                </> : player.position === 'PG' ? <>
                  <Rating label="Ball handling" value={ratings.handle} />
                  <Rating label="Passing" value={ratings.pass} />
                  <Rating label="Above-the-break three" value={ratings.above} />
                  <Rating label="Perimeter defence" value={ratings.perimeter} />
                </> : <>
                  <Rating label="Corner three" value={ratings.corner} />
                  <Rating label="Above-the-break three" value={ratings.above} />
                  <Rating label="Rim finishing" value={ratings.finish} />
                  <Rating label="Perimeter defence" value={ratings.perimeter} />
                </>}
              </div>
              <p className="gm-profile-game-shots"><strong>{dribblingHandLabel(hand)}</strong> · Left {hand.left} / Right {hand.right}</p>
              {player.lastHandPractice && <p className="gm-profile-game-shots">Last individual practice: {player.lastHandPractice.hand} hand {player.lastHandPractice.before} → {player.lastHandPractice.after}</p>}
              <button type="button" className="gm-profile-button" onClick={() => jumpTo('Attributes')}>Show all attributes <ChevronRight size={17} aria-hidden="true" /></button>
            </article>
            <article className="gm-profile-card">
              <h3>Latest appearance</h3>
              {latest ? <>
                <p>{latest.line.teamId !== team.id && `With ${latest.clubName} · `}{latest.won ? 'Win' : 'Loss'} {latest.clubScore}–{latest.opponentScore} · {latest.venue} vs {latest.opponent}</p>
                <Metrics items={[
                  ['Minutes', latest.line.minutes], ['Points', latest.line.points], ['Rebounds', latest.line.rebounds], ['Assists', latest.line.assists],
                ]} />
                {latest.line.shooting && <p className="gm-profile-game-shots">
                  <strong>Threes:</strong> {latest.line.shooting.zones.corner[0]}/{latest.line.shooting.zones.corner[1]} corner · {latest.line.shooting.zones.above[0]}/{latest.line.shooting.zones.above[1]} above the break
                </p>}
                <button type="button" className="gm-profile-button" onClick={() => {
                  const group = latestPlayoff ? 'playoffs' : latestPlayIn ? 'playIn' : 'league';
                  setCompetition(group);
                  setExpandedAppearance(`${group}:${latest.key}`);
                  jumpTo('Game Log');
                }}>View latest appearance <ChevronRight size={17} aria-hidden="true" /></button>
              </> : <p>No recorded appearances this season. Play a match to see minutes, points, rebounds and assists here.</p>}
            </article>
          </div>
          <div className="gm-profile-grid gm-profile-overview">
            <article className="gm-profile-card">
              <h3>Rotation &amp; fitness</h3>
              <Metrics items={[
                ['Squad role', player.role], ['Offensive role', `${preferenceLabel(role)}${role!==style.preferred?' · prefers '+preferenceLabel(style.preferred):''}`], ['Planned rotation', slot ? `${slot.minutes} min${slot.isStarter ? ' · Starting five' : ''}` : 'Not in rotation'],
                ['Status', fitness], ['Fatigue', `${player.fatigue ?? 0} / 100`], ['Form', `${player.form} / 100`], ['Morale', `${player.morale} / 100`],
              ]} />
              <button type="button" className="gm-profile-button gm-profile-action" onClick={data.openTactics}>Open tactics &amp; rotation <ChevronRight size={17} aria-hidden="true" /></button>
            </article>
            <article className="gm-profile-card">
              <h3>Contract &amp; development</h3>
              <Metrics items={[
                ['Agent', transferAgent(player).name],
                ...(player.loan ? [['Loan', 'From ' + player.loan.parentName + ' until season end'] as const] : []),
                ['Annual wage', formatMoney(contract.annualWage)],
                ['Contract', `${contract.yearsRemaining} yr · ${contract.status}`],
                ['Development progress', `${player.developmentProgress ?? 0}%`],
                ...(contract.promisedMinutes !== undefined ? [['Promised minutes', `${contract.promisedMinutes} min/game`] as const] : []),
                ...(player.nextSeasonContract ? [['Next season agreement', `${formatMoney(player.nextSeasonContract.annualWage)} / yr · ${player.nextSeasonContract.yearsRemaining} yr`] as const] : []),
                ...(player.nextSeasonContract?.promisedMinutes !== undefined ? [['Next season promise', `${player.nextSeasonContract.promisedMinutes} min/game`] as const] : []),
              ]} />
              {room?.onTransfer && !player.loan && !player.nextSeasonContract && <button className="gm-profile-button gm-profile-action"
                onClick={() => room.onTransfer?.(player.id)}>Review offers <ChevronRight size={17} aria-hidden="true" /></button>}
            </article>
          </div>
        </>
      )}
      {section==='Tendencies'&&<article className="gm-profile-card" aria-label="Court tendencies"><h3>How they play</h3><dl className="gm-profile-metrics">{(Object.entries(courtTendencies(player)) as [TendencyKey,number][]).map(([key,value])=><div key={key}><dt>{tendencyLabels[key]}</dt><dd>{value}/99</dd></div>)}</dl><p>Commitment favours the coached sequence. Creativity favours improvised reads. Team-first decisions favour passing to available teammates rather than creating a shot alone.</p><p className="muted">These are preferences, not shooting or basketball IQ ratings. They influence the new tactical systems; ability and defence still determine outcomes.</p></article>}
      {section === 'Badges' && <PlayerAbilityBadges player={player} />}
      {section === 'Attributes' && <ProfileAttributes player={player} ratings={ratings} currentRole={role} />}
      {(section === 'Stats' || section === 'Game Log') && <div className="gm-profile-filters">
        {section === 'Stats' && <label>Season <select value={statSeason} onChange={(event) => setStatSeason(Number(event.target.value))}>
          <option value={data.season}>Season {data.season} (current)</option>
          {data.archive.filter((entry) => entry.seasonNumber < data.season).sort((a, b) => b.seasonNumber - a.seasonNumber)
            .map((entry) => <option key={entry.seasonNumber} value={entry.seasonNumber}>Season {entry.seasonNumber}</option>)}
        </select></label>}
        <label>Competition <select value={competition} onChange={(event) => setCompetition(event.target.value as Competition)}>
          <option value="league">Regular season</option>
          {data.playInResults && <option value="playIn">Play-In</option>}
          <option value="playoffs">Playoffs</option>
        </select></label>
      </div>}
      {section === 'Stats' && statSeason === data.season && (
        <PlayerImpactCard results={competitionResults} teamId={team.id} playerId={player.id} openTactics={data.openTactics} />
      )}
      {section === 'Stats' && <article className="gm-profile-card">
        <h3>Season stats · {team.name}</h3>
        {seasonLine ? <>
          <p>{seasonLine.games} recorded appearance{seasonLine.games === 1 ? '' : 's'} for {team.name}.</p>
          <label>Show <select aria-label="Season stat display" value={seasonStatDisplay}
            onChange={(event) => setSeasonStatDisplay(event.target.value === 'totals' ? 'totals' : 'per-game')}>
            <option value="per-game">Per game</option>
            <option value="totals">Totals</option>
          </select></label>
          <Metrics items={[
            ['Minutes', seasonLine.minutes], ['Points', seasonLine.points],
            ['Rebounds', seasonLine.rebounds], ['Assists', seasonLine.assists],
          ].map(([label, total]) => [String(label), seasonStatDisplay === 'totals' ? Number(total) : (Number(total) / seasonLine.games).toFixed(1)] as const)} />
          <Shooting title="Shooting by court area" shooting={seasonLine.shooting} coverage={`Shot detail covers ${seasonLine.trackedGames} of ${seasonLine.games} recorded appearances.`} />
        </> : <p>No box-score appearances recorded for this season and competition. Older saves may not have retained this detail.</p>}
        {archivedStints.length > 0 && <>
          <h4>Previous club totals</h4>
          <ul>{archivedStints.map((row) => <li key={row.teamId}>{row.clubName}: {row.games} games · {row.points} pts · {row.rebounds} reb · {row.assists} ast</li>)}</ul>
        </>}
      </article>}
      {section === 'Game Log' && <article className="gm-profile-card">
        <h3>Game log · Season {data.season}</h3>
        <p>Current season, including appearances for previous clubs. Open a game to see the shot breakdown.</p>
        {!appearances.length && <p>No box-score appearances recorded for this competition yet.</p>}
        {appearances.map(({ key, opponent, venue, won, clubName, clubScore, opponentScore, line }) => (
          <details key={`${competition}:${key}`} className="gm-profile-game" open={expandedAppearance === `${competition}:${key}`}
            onToggle={(event) => {
              const id = `${competition}:${key}`;
              const opened = event.currentTarget.open;
              setExpandedAppearance((current) => opened ? id : current === id ? null : current);
            }}>
            <summary>
              <strong>{line.teamId !== team.id && `${clubName} · `}{venue} vs {opponent} · {won ? 'Win' : 'Loss'} {clubScore}–{opponentScore}</strong>
              <span>{line.minutes} min · {line.points} pts · {line.rebounds} reb · {line.assists} ast</span>
            </summary>
            {expandedAppearance === `${competition}:${key}` && <>
              <GameShotChart shooting={line.shooting} />
              <Shooting title="Game shooting" shooting={line.shooting} />
            </>}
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
