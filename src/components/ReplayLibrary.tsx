import { ChevronDown, Film, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { allStockClubs } from '../data/competitions';
import { seasonRecordings, REPLAY_ARCHIVE_LIMIT, type ArchivedRecording } from '../game/replayArchive';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import { Replay } from './CourtReplay';
import { GameReportButton } from './GameReportButton';
import { savedCourtGame } from './savedCourtGame';
import type { CourtGame } from './TacticalCourt';
import { ClubTableName } from './TeamLogo';
import '../styles/replay-library.css';

type Props = {
  teams: Team[];
  former?: Record<string, Omit<Team, 'roster'>>;
  season: number;
  regular: SimulatedGameResult[];
  postseason: SimulatedGameResult[];
  archive?: ArchivedRecording[];
};

export function ReplayLibrary({ teams, former, season, regular, postseason, archive = [] }: Props) {
  const [open, setOpen] = useState(false);
  const current = seasonRecordings(season, regular, postseason);
  return <details className="film-library" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>
      <Film size={21} aria-hidden="true" /> Replay library
      <span>{current.length + archive.length} saved</span>
      <ChevronDown size={18} aria-hidden="true" />
    </summary>
    {open && <Collection films={[...current, ...archive]} clubs={new Map(
      [...allStockClubs, ...Object.values(former ?? {}).map(team => ({ ...team, roster: [] })), ...teams].map(team => [team.id, team])
    )} />}
  </details>;
}

function stageLabel({ game, phase }: ArchivedRecording) {
  // Legacy British matchups sometimes lack an ID. Do not guess a round
  // from the current schedule or from a club's position in the library.
  const round = phase === 'Regular season' && typeof game.fixtureId === 'string'
    && /(?:^|-)(?:round-|r)(\d+)-(?:game-|g)\d+$/.exec(game.fixtureId)?.[1];
  const overtime = game.overtimePeriods?.length || (game.overtime ? 1 : 0);
  return [phase, round && 'Round ' + round, overtime && (overtime > 1 ? overtime + 'OT' : 'OT')].filter(Boolean).join(' · ');
}

const searchText = (text: string) => text.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase();

function Collection({ films, clubs }: { films: ArchivedRecording[]; clubs: Map<string, Team> }) {
  const [season, setSeason] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(8);
  const [playing, setPlaying] = useState<CourtGame>();
  const [failed, setFailed] = useState<SimulatedGameResult>();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const terms = searchText(query.trim()).split(/\s+/);
  const matches = films.filter(film => {
    const { game, season: year } = film;
    if (season && String(year) !== season) return false;
    const sides = [clubs.get(game.homeTeamId), clubs.get(game.awayTeamId)];
    const keywords = searchText([stageLabel(film), ...sides.flatMap(t => [t?.name, t?.shortName])].join(' '));
    return terms.every(term => keywords.includes(term));
  });
  return <div className="film-collection">
    <p>Coach Live saves the current season and up to {REPLAY_ARCHIVE_LIMIT} recent games from past seasons, subject to space.
      Quick Sim and older games without footage have reports only.</p>
    {films.length > 0 && <>
      <div className="film-filters">
        <input type="search" placeholder="Club, code, round or stage" aria-label="Search recordings" value={query}
          onChange={event => { setQuery(event.target.value); setLimit(8); }} />
        <select aria-label="Recording season" value={season}
          onChange={event => { setSeason(event.target.value); setLimit(8); }}>
          <option value="">All seasons</option>
          {[...new Set(films.map(f => f.season))].map(year => <option value={year} key={year}>Season {year}</option>)}
        </select>
      </div>
      {!matches.length && <p role="status">No recordings match these filters.</p>}
      {matches.slice(0, limit).map((film, i) => {
        const { game, season: year } = film;
        const stage = stageLabel(film);
        const home = clubs.get(game.homeTeamId), away = clubs.get(game.awayTeamId);
        const key = [year, game.fixtureId, game.homeTeamId, game.awayTeamId, i].join('-');
        if (!home || !away) return <p key={key}>Season {year} · Club details unavailable</p>;
        const pair = [home, away];
        return <article key={key} className="film-game">
          <small>Season {year} · {stage}</small>
          <div className="film-pair">
            <ClubTableName team={home} name={home.name} />
            <b>{game.homeScore}–{game.awayScore}</b>
            <ClubTableName team={away} name={away.name} />
          </div>
          <div className="film-actions">
            <GameReportButton teams={pair} game={game} />
            <button type="button" className="court-replay-open" aria-haspopup="dialog" aria-label={`Play recording · ${home.name} vs ${away.name} · Season ${year} · ${stage}`}
              onClick={event => {
                trigger.current = event.currentTarget;
                const playback = savedCourtGame(game, pair);
                setFailed(playback ? undefined : game);
                setPlaying(playback);
              }}><Play size={15} aria-hidden="true" /> Watch</button>
          </div>
          {failed === game && <p role="alert">This recording is incomplete and cannot be played.</p>}
        </article>;
      })}
      {matches.length > limit && <button type="button" className="secondary-action" onClick={() => setLimit(limit + 8)}>Show older games</button>}
    </>}
    {playing && <Replay game={playing} close={() => {
      setPlaying(undefined);
      trigger.current?.focus({ preventScroll: true });
    }} />}
  </div>;
}
