import { SavedCourtReplay } from './CourtReplay';
import { useRef, useState, type CSSProperties } from 'react';
import { CalendarDays, ClipboardList, Landmark, Laptop, Radio, Smartphone, Trophy, Users } from 'lucide-react';
import { venueClasses } from '../game/arenaDevelopment';
import { gameStar, pressQuote } from '../game/broadcast';
import { clubTitles } from '../game/clubTitles';
import type { LeagueKey } from '../data/competitions';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import type { SeasonChampionRecord } from '../types/careerSave';
import { LeagueMark } from './LeagueIdentity';
import { useCurrency } from './useCurrency';
import { AchievementList } from './Achievements';
import '../styles/gm-office.css';

type Destination = 'Inbox' | 'Roster' | 'Schedule' | 'Tactics' | 'Board & Finance' | 'Results' | 'Playoffs';
type Channel = 'Club TV' | 'Trophy cabinet';
type Props = {
  team: Team; league: LeagueKey; season: number; grade: number; balance: number;
  champions: SeasonChampionRecord[]; championId?: string;
  clubs: Team[]; last: SimulatedGameResult | null; next?: Team; playoff: boolean;
  navigate: (view: Destination) => void; matchDay: () => void; phone: (trigger: HTMLButtonElement) => void;
};

function CrystalAward() {
  return <svg className="office-crystal" viewBox="0 0 60 86" aria-hidden="true">
    <path fill="#af7842" d="M3 19L21 30 29 67 16 58Z M57 19L39 30 31 67 44 58Z"/>
    <path fill="#f8d998" d="M30 1L45 13 33 67H27L15 13Z"/>
    <path fill="#fffae4" d="M30 1L30 62 15 13Z"/>
    <path fill="#936137" d="M30 20L36 32 30 47 24 32Z"/>
    <path fill="#282f39" stroke="#efc47c" d="M14 66H46L52 82H8Z"/>
    <path fill="#d1a868" d="M19 70H41V78H19Z"/>
  </svg>;
}

export function GMOffice({ team, clubs, league, season, grade, balance, champions, championId, last, next, playoff, navigate, matchDay, phone }: Props) {
  const money = useCurrency(league);
  const dialog = useRef<HTMLDialogElement>(null);
  const [channel, setChannel] = useState<Channel>('Club TV');
  const room = grade < 2 ? 'club' : grade === 2 ? 'regional' : 'executive';
  const titles = clubTitles(team, champions, { seasonNumber: season, championTeamId: championId });
  const wins = champions.filter(record => record.championTeamId === team.id).map(record => record.seasonNumber);
  if (titles > team.championships + wins.length) wins.push(season);
  const star = last && gameStar(last);
  const quote = last && pressQuote(last, team.id);
  const homeName = last?.homeBoxScore?.[0]?.teamName ?? clubs.find(c => c.id === last?.homeTeamId)?.name;
  const awayName = last?.awayBoxScore?.[0]?.teamName ?? clubs.find(c => c.id === last?.awayTeamId)?.name;
  const film = last?.liveReplay?.lines.filter(line => /scores|makes|steals|blocks/i.test(line)).slice(-3);
  function tune(to: Channel) {
    setChannel(to);
    dialog.current?.showModal();
  }
  const pins = [
    { name: 'Trophies', icon: Trophy, x: 8, y: 54, action: () => tune('Trophy cabinet') },
    { name: 'Club TV', icon: Radio, x: 23, y: 33, action: () => tune('Club TV') },
    { name: 'Tactics', icon: ClipboardList, x: 83, y: 30, action: () => navigate('Tactics') },
    { name: 'Schedule', icon: CalendarDays, x: 78, y: 59, action: () => navigate(playoff ? 'Playoffs' : 'Schedule') },
    { name: 'Inbox', icon: Laptop, x: 22, y: 76, action: () => navigate('Inbox') },
    { name: 'Board & Finance', icon: Landmark, x: 47, y: 84, action: () => navigate('Board & Finance') },
    { name: 'Phone', icon: Smartphone, x: 65, y: 89, action: phone },
    { name: 'Roster', icon: Users, x: 86, y: 81, action: () => navigate('Roster') },
  ];
  return <section className="gm-office" aria-label="GM Office">
    <div className="office-room" data-room={room}>
      <img src={import.meta.env.BASE_URL + 'art/office/' + room + '.webp'} alt="" />
      <header><span>{team.city} · Season {season}</span><h2>GM Office</h2></header>
      {titles > 0 && <div className="office-shelf"><CrystalAward /></div>}
      {pins.map(({name, icon: Icon, x, y, action}) => <button key={name} type="button" className="office-pin"
        style={{'--x': x + '%', '--y': y + '%'} as CSSProperties} onClick={e => action(e.currentTarget)}>
        <Icon size={18} aria-hidden="true" />{name}
      </button>)}
    </div>
    <footer>
      <div><small>{venueClasses[grade].name} · Arena fund</small><strong>{money.exact(balance)}</strong></div>
      <div><small>{next ? 'Next opponent' : 'Club record'}</small><strong>{next?.name ?? (titles + ' league titles')}</strong></div>
      {next && <button className="primary-action" onClick={matchDay}>{playoff ? 'Playoff preview' : 'Match preview'}</button>}
    </footer>
    <dialog ref={dialog} className="office-dialog" aria-label={channel}>
      <header><LeagueMark league={league} size={44}/><h2>{channel}</h2>
        <button className="secondary-action" onClick={() => dialog.current?.close()}>Close</button></header>
      {channel === 'Trophy cabinet' ? <>
        <h3>{team.name} · {titles} league {titles === 1 ? 'title' : 'titles'}</h3>
        <p>Before this career · {team.championships}</p>
        {wins.length ? <div className="office-awards">{wins.map(year => <figure key={year}><CrystalAward />
          <figcaption>Season {year}</figcaption></figure>)}</div> : <p>No league title yet for this club during this career.</p>}
        <AchievementList heading="h3" />
      </> : last ? <>
        <p className="eyebrow">Latest final</p>
        <h3>{homeName} {last.homeScore} – {last.awayScore} {awayName}</h3>
        <p>{last.summary}</p>
        {star && <p>Player of the game · {star.playerName} · {star.points} PTS / {star.rebounds} REB / {star.assists} AST</p>}
        {!!film?.length && <ol>{film.map((line,i) => <li key={i}>{line}</li>)}</ol>}
        {quote && <blockquote>“{quote}” — {team.shortName} GM</blockquote>}
        <div className="office-tv-controls">
          <SavedCourtReplay game={last} teams={clubs} />
          <button className="primary-action" onClick={() => navigate('Results')}>Full match report</button>
        </div>
      </> : <>
        <h3>{next ? team.name + ' vs ' + next.name : 'Awaiting a fixture'}</h3>
        <p>Your first result and highlights will appear here after the game.</p>
        {next && <button className="primary-action" onClick={matchDay}>See matchup</button>}
      </>}
    </dialog>
  </section>;
}
