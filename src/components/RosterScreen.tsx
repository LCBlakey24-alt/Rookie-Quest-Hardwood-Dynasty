import { clubCulture } from '../data/clubCulture';
import { normaliseRotation } from '../game/rotation';
import { aggregateSeasonPlayers, type SeasonPlayerRow } from '../game/seasonPlayerStats';
import { PlayerPortrait } from './PlayerPortrait';
import { useDossierWarmup, useSquadWarmup } from './useStudioPortrait';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getTeamProfile } from '../data/teamProfiles';
import { derivePlayerAttributes, getAttributeLabel, type AttributeKey } from '../game/playerAttributes';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Player, PlayerRole, RotationEntry, Team } from '../types/basketball';
import { PlayerProfileScreen, type ProfileData, type ProfileRoom } from './PlayerProfileScreen';
import { RosterComparison } from './RosterComparison';
import '../styles/roster.css';

type RosterScreenProps = {
  team: Team;
  results: SimulatedGameResult[];
  profileData: ProfileData;
  room?: ProfileRoom;
  /** Club titles including those won during the career; defaults to the club's fixed record. */
  titles?: number;
  onChangePlayerPosition: (playerId: string, position: Player['position']) => void;
};

const roleOrder: Record<PlayerRole, number> = {
  Starter: 1,
  Rotation: 2,
  Depth: 3,
  Prospect: 4,
};

const hasHighUpside = (player: Player) => player.potential - player.overall >= 8;
const positions = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
const sorts = ['Role', 'MIN', 'OVR', 'POT', 'Age', 'PPG'] as const;

const featuredAttributes: AttributeKey[] = ['shooting', 'finishing', 'passing', 'rebounding', 'perimeterDefence', 'basketballIq'];

export function RosterScreen({ team, results, profileData, room, onChangePlayerPosition, titles = team.championships }: RosterScreenProps) {
  const [filter, setFilter] = useState<'All' | 'Starters' | 'Tired' | 'Injured' | 'High Upside'>('All');
  const [position, setPosition] = useState<Player['position'] | ''>('');
  const [sortBy, setSortBy] = useState<typeof sorts[number]>('Role');
  // Share the profile's club-only league totals across sorting, rows and comparisons.
  const lines = useMemo(() => new Map(aggregateSeasonPlayers(results, team.id).map(line => [line.playerId, line])), [results, team.id]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const rosterPane = useRef<HTMLElement>(null);
  const returnTo = useRef<{ id: string; top: number; left: number; tableLeft: number } | null>(null);
  const selectedPlayer = team.roster.find((player) => player.id === selectedPlayerId);
  useLayoutEffect(() => {
    if (selectedPlayer || !returnTo.current) return;
    const { id, top, left, tableLeft } = returnTo.current;
    returnTo.current = null;
    const buttons = rosterPane.current?.querySelectorAll<HTMLButtonElement>('[data-profile-player]');
    const origin = [...(buttons ?? [])].find((button) => button.dataset.profilePlayer === id);
    const table = rosterPane.current?.querySelector('.roster-table');
    if (table) table.scrollLeft = tableLeft;
    origin?.focus({ preventScroll: true });
    window.scrollTo(left, top);
  }, [selectedPlayer]);

  // Dossier faces for the whole squad are prepared while the GM reads the list.
  useSquadWarmup(team.roster);

  function openProfile(id: string) {
    returnTo.current = {
      id, top: window.scrollY, left: window.scrollX, tableLeft: rosterPane.current?.querySelector('.roster-table')?.scrollLeft ?? 0,
    };
    setSelectedPlayerId(id);
  }
  if (selectedPlayer) return <PlayerProfileScreen player={selectedPlayer} team={team} data={profileData} room={room} back={() => setSelectedPlayerId(null)} />;

  const culture = clubCulture(team);
  const profile = culture && getTeamProfile(team.id);
  const plan = new Map(normaliseRotation(team, profileData.rotation).map(slot => [slot.playerId, slot]));
  const sortedRoster = [...team.roster].sort((a, b) => {
    if (sortBy === 'OVR') return b.overall - a.overall;
    if (sortBy === 'POT') return b.potential - a.potential;
    if (sortBy === 'Age') return a.age - b.age;
    if (sortBy === 'PPG') return pointsPerGame(lines.get(b.id)) - pointsPerGame(lines.get(a.id));
    if (sortBy === 'MIN') return plan.get(b.id)!.minutes - plan.get(a.id)!.minutes;
    return roleOrder[a.role] - roleOrder[b.role] || b.overall - a.overall;
  });
  const filteredRoster = sortedRoster.filter((player) => {
    if (position && player.position !== position) return false;
    if (filter === 'Starters') return plan.get(player.id)!.isStarter;
    if (filter === 'Tired') return (player.fatigue ?? 0) >= 65;
    if (filter === 'Injured') return Boolean(player.injury);
    if (filter === 'High Upside') return hasHighUpside(player);
    return true;
  });
  const averageOverall = Math.round(average(team.roster.map((player) => player.overall)));
  const averagePotential = Math.round(average(team.roster.map((player) => player.potential)));
  const bestProspect = [...team.roster].sort((a, b) => b.potential - a.potential)[0];
  const squadLeader = [...team.roster].sort((a, b) => b.overall - a.overall)[0];
  const starters = team.roster.filter(player => plan.get(player.id)!.isStarter).length;
  const tiredPlayers = team.roster.filter((player) => (player.fatigue ?? 0) >= 65);
  const injuredPlayers = team.roster.filter((player) => player.injury);
  const watchList = new Set([...tiredPlayers, ...injuredPlayers]);
  const readyToGrow = team.roster.filter((player) => (player.developmentProgress ?? 0) >= 75 && player.overall < player.potential);
  const attributeLeaders = featuredAttributes.map((attribute) => getAttributeLeader(team.roster, attribute));

  return (
    <section className="roster-screen" ref={rosterPane}>
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Roster Management</p>
          <h3>{team.name} squad</h3>
          <p className="muted">{team.playStyle} · {team.roster.length} players · {starters} starters</p>
        </div>
        <RosterComparison team={team} roster={sortedRoster} first={filteredRoster[0]} plan={plan}
          lines={lines} season={profileData.season} openTactics={profileData.openTactics} />
      </div>

      <section className="roster-summary-grid">
        <SummaryCard label="Avg Overall" value={averageOverall.toString()} helper="Current squad level" />
        <SummaryCard label="Avg Potential" value={averagePotential.toString()} helper="Future squad ceiling" />
        <SummaryCard label="Fitness Watch" value={watchList.size.toString()} helper={`${tiredPlayers.length} tired · ${injuredPlayers.length} injured`} />
        <SummaryCard label="Near Growth" value={readyToGrow.length.toString()} helper="75%+ development" />
      </section>

      <article className="panel roster-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow" role="status">{filteredRoster.length} of {team.roster.length} players</p>
            <h3>Current Rotation</h3>
            <p className="muted">Plan shows your lineup and minutes from Tactics. Averages cover league games for this club.</p>
          </div>
          <select aria-label="Filter by position" value={position} onChange={event => setPosition(event.target.value as typeof position)}>
            <option value="">All positions</option>
            {positions.map(pos => <option key={pos}>{pos}</option>)}
          </select>
        </div>

        <div className="gm-roster-tools">
          <div className="option-row" role="group" aria-label="Filter roster">
            <span className="gm-tool-label">Show</span>
            {(['All', 'Starters', 'Tired', 'Injured', 'High Upside'] as const).map((option) => (
              <button type="button" aria-pressed={filter === option} className={filter === option ? 'option-button active' : 'option-button'} key={option} onClick={() => setFilter(option)}>
                {option}
              </button>
            ))}
          </div>
          <div className="option-row" role="group" aria-label="Sort roster">
            <span className="gm-tool-label">Sort by</span>
            {sorts.map((option) => (
              <button type="button" aria-label={`Sort: ${option}`} aria-pressed={sortBy === option} className={sortBy === option ? 'option-button active' : 'option-button'} key={option} onClick={() => setSortBy(option)}>
                {option}
              </button>
            ))}
          </div>
        </div>
        <div className="roster-table">
          <div className="roster-row roster-row-header">
            <span>Player</span>
            <span>Pos</span>
            <span>Age</span>
            <span>Role</span>
            <span title="Planned minutes">Plan</span>
            <span>OVR</span>
            <span>POT</span>
            <span>Development</span>
            <span>Form</span>
            <span title="Points / rebounds / assists per game">PTS / REB / AST</span>
          </div>

          {filteredRoster.map((player) => (
            <RosterRow
              player={player}
              team={team}
              key={player.id}
              line={lines.get(player.id)}
              transferRequested={room?.requests.includes(player.id)}
              slot={plan.get(player.id)!}
              onSelectPlayer={openProfile}
              onChangePlayerPosition={onChangePlayerPosition}
            />
          ))}
        </div>
        {!filteredRoster.length && <div className="option-row">
          <p>No players match these filters.</p>
          <button type="button" className="option-button" onClick={() => { setFilter('All'); setPosition(''); }}>Clear filters</button>
        </div>}
      </article>

      <section className="result-grid">
        <article className="panel roster-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Squad Notes</p>
              <h3>Assistant view</h3>
            </div>
            <span className="chip">Staff report</span>
          </div>

          <div className="assistant-notes">
            {createSquadNotes(team).map((note) => (
              <div className="assistant-note" key={note.title}>
                <strong>{note.title}</strong>
                <span>{note.body}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel roster-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Core Players</p>
              <h3>Leadership and ceiling</h3>
            </div>
            <span className="chip">Squad view</span>
          </div>

          <div className="assistant-notes">
            <div className="assistant-note">
              <strong>Squad Leader</strong>
              <span>{squadLeader.name} leads the roster at {squadLeader.overall} OVR.</span>
            </div>
            <div className="assistant-note">
              <strong>Top Prospect</strong>
              <span>{bestProspect.name} has the highest ceiling at {bestProspect.potential} POT.</span>
            </div>
          </div>
        </article>
      </section>

      <article className="panel roster-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Attribute Leaders</p>
            <h3>Squad strengths</h3>
          </div>
          <span className="chip">Derived ratings</span>
        </div>

        <div className="attribute-leader-grid">
          {attributeLeaders.map((leader) => (
            <div className="attribute-leader-card" key={leader.attribute}>
              <p className="eyebrow">{getAttributeLabel(leader.attribute)}</p>
              <strong>{leader.player.name}</strong>
              <span>{leader.player.position} · {leader.player.archetype}</span>
              <em>{leader.value}</em>
            </div>
          ))}
        </div>
      </article>

      <article className="panel roster-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Club Identity</p>
            <h3>{team.shortName} legacy</h3>
          </div>
          <span className="chip">{culture ? 'Founded ' + team.foundedYear : team.city}</span>
        </div>

        <div className="assistant-notes">
          {culture && (
            <>
              <div className="assistant-note">
                <strong>Arena</strong>
                <span>{culture.arena}{profile && ' · ' + profile.motto}</span>
              </div>
              <div className="assistant-note">
                <strong>Fan Culture</strong>
                <span>{culture.tradition}</span>
              </div>
            </>
          )}
          {profile && (
            <>
              <div className="assistant-note">
                <strong>Rivalries</strong>
                <span>{profile.rivalries.join(' · ')}</span>
              </div>
              <div className="assistant-note">
                <strong>Local Style</strong>
                <span>{profile.localStyle}</span>
              </div>
            </>
          )}
          <div className="assistant-note">
            <strong>Championship Banners</strong>
            <span>{titles} title{titles === 1 ? '' : 's'} won.</span>
          </div>
          <div className="assistant-note">
            <strong>Franchise Identity</strong>
            <span>{team.identity}</span>
          </div>
          <div className="assistant-note">
            <strong>Legacy Story</strong>
            <span>{team.legacyStory}</span>
          </div>
          {culture && team.historicPlayers.length > 0 && <div className="assistant-note">
            <strong>Historic Players</strong>
            <span>{team.historicPlayers.join(' · ')}</span>
          </div>}
        </div>
      </article>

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
    <article className="panel roster-summary-card">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      <span className="muted">{helper}</span>
    </article>
  );
}

type RosterRowProps = {
  player: Player;
  team: Team;
  slot: RotationEntry;
  line?: SeasonPlayerRow;
  transferRequested?: boolean;
  onSelectPlayer: (playerId: string) => void;
  onChangePlayerPosition: (playerId: string, position: Player['position']) => void;
};

function RosterRow({ player, team, slot, line, transferRequested, onSelectPlayer, onChangePlayerPosition }: RosterRowProps) {
  const warmup = useDossierWarmup(player.appearance);
  const status = getPlayerStatusTag(player);
  return (
    <div className="roster-row">
      <div className="roster-player-cell">
        <button type="button" className="roster-profile-link" data-profile-player={player.id}
          aria-label={player.name} aria-describedby={`roster-note-${player.id}`} onClick={() => onSelectPlayer(player.id)} {...warmup}>
          <PlayerPortrait player={player} team={team} compact decorative />
          <span className="roster-player-copy">
            <strong>{player.name}</strong>
            <small id={`roster-note-${player.id}`}>
              {player.archetype}
              {(!transferRequested || status !== 'Stable') && <> · <span className={player.injury ? 'injury' : undefined}>{status}</span></>}
              {player.loan && <b className="roster-transfer">On loan from {player.loan.parentName}</b>}
              {transferRequested && <b className="roster-transfer">Transfer requested</b>}
            </small>
          </span>
        </button>
      </div>
      <span className="position-pill">
        <select aria-label={`Position for ${player.name}`} value={player.position} onChange={(event) => onChangePlayerPosition(player.id, event.target.value as Player['position'])}>
          {positions.map((position) => (
            <option key={position} value={position}>{position}</option>
          ))}
        </select>
      </span>
      <span data-label="Age">{player.age}</span>
      <span className={`role-pill role-${player.role.toLowerCase()}`}>{player.role}</span>
      <span className="roster-slot" data-starter={slot.isStarter}>{slot.isStarter ? 'Start' : 'Bench'} · {slot.minutes} min</span>
      <strong data-label="OVR">{player.overall}</strong>
      <strong data-label="POT">{player.potential}</strong>
      <Meter label="Development" value={player.developmentProgress ?? 0} />
      <Meter label="Form" value={player.form} />
      <span data-label="PTS / REB / AST">{line
        ? [line.points, line.rebounds, line.assists].map(total => (total / line.games).toFixed(1)).join(' / ')
        : '—'}</span>
    </div>
  );
}

function pointsPerGame(line?: SeasonPlayerRow) {
  return line ? line.points / line.games : 0;
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className="meter-cell" data-label={label} aria-label={`${label} ${value} out of 100`}>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${value}%` }} />
      </div>
      <span>{value}</span>
    </div>
  );
}

function createSquadNotes(team: Team) {
  const injuredPlayers = team.roster.filter((player) => player.injury);
  const tiredPlayers = team.roster.filter((player) => (player.fatigue ?? 0) >= 65);
  const nearGrowth = team.roster.filter((player) => (player.developmentProgress ?? 0) >= 75 && player.overall < player.potential);
  const unfulfilledProspects = team.roster
    .filter((player) => player.potential - player.overall >= 10)
    .sort((a, b) => b.potential - b.overall - (a.potential - a.overall));
  const notes = [];

  if (injuredPlayers.length > 0) {
    notes.push({ title: 'Medical watch', body: `${injuredPlayers[0].name} is carrying ${injuredPlayers[0].injury?.type}. Protect minutes until they recover.` });
  }

  if (tiredPlayers.length > 0) {
    notes.push({ title: 'Fatigue watch', body: `${tiredPlayers[0].name} is at ${tiredPlayers[0].fatigue ?? 0} fatigue. Consider rest or a lower workload.` });
  }

  if (nearGrowth.length > 0) {
    notes.push({ title: 'Development push', body: `${nearGrowth[0].name} is close to an OVR improvement. Meaningful minutes could help.` });
  }

  if (unfulfilledProspects.length > 0) {
    notes.push({ title: 'Upside player', body: `${unfulfilledProspects[0].name} has a +${unfulfilledProspects[0].potential - unfulfilledProspects[0].overall} potential gap. Build a pathway if possible.` });
  }

  if (notes.length === 0) {
    notes.push({ title: 'Squad stable', body: 'No major fitness or development concerns. Maintain rotation balance and protect morale.' });
  }

  return notes;
}

function getPlayerStatusTag(player: Player) {
  if (player.injury) return `${player.injury.severity}: ${player.injury.type}`;
  if ((player.fatigue ?? 0) >= 80) return 'Exhausted';
  if ((player.fatigue ?? 0) >= 65) return 'Tired';
  if ((player.developmentProgress ?? 0) >= 75 && player.overall < player.potential) return 'Near growth';
  if (hasHighUpside(player)) return 'High upside';
  if (player.form >= 78) return 'In form';
  if (player.form <= 60) return 'Cold form';
  return 'Stable';
}

function getAttributeLeader(players: Player[], attribute: AttributeKey) {
  return players
    .map((player) => ({ player, value: derivePlayerAttributes(player)[attribute], attribute }))
    .sort((a, b) => b.value - a.value)[0];
}

function average(values: number[]) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}
