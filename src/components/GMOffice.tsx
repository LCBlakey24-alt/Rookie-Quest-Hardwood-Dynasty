import { ManagerProfileOfficeButton } from './ManagerProfilePanel';
import type { ManagerProfile, ManagerSkill } from '../game/managerProfile';
import type { clubConfidence } from '../game/clubConfidence';
import { SavedCourtReplay } from './CourtReplay';
import { useRef, useState, type CSSProperties } from 'react';
import { CalendarDays, ClipboardList, Landmark, Laptop, Radio, Smartphone, Trophy, Users } from 'lucide-react';
import { venueClasses, type VenueSite } from '../game/arenaDevelopment';
import { officeScene } from '../game/officeScene';
import { OfficeSceneArt } from './OfficeSceneArt';
import { gameStar, pressQuote } from '../game/broadcast';
import { clubTitles } from '../game/clubTitles';
import type { LeagueKey } from '../data/competitions';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import type { SeasonChampionRecord } from '../types/careerSave';
import { LeagueMark } from './LeagueIdentity';
import { useCurrency } from './useCurrency';
import { AchievementList } from './Achievements';
import { CompetitionAward } from './CrystalAward';
import { titleCelebrations, type TitleCelebration } from '../game/titleCelebration';
import { competitions } from '../data/competitions';
import '../styles/gm-office.css';

type Destination = 'Inbox' | 'Roster' | 'Schedule' | 'Tactics' | 'Board & Finance' | 'Results' | 'Playoffs';
type Channel = 'Club TV' | 'Trophy cabinet';
type Props = {
  team: Team; league: LeagueKey; season: number; grade: number; balance: number; site?: VenueSite; today?:number;
  champions: SeasonChampionRecord[]; championId?: string; celebrations?: TitleCelebration[];
  confidence?: ReturnType<typeof clubConfidence>; bounded?: boolean;
  profile?:ManagerProfile; profileLocked?:boolean; onProfileCreate:(profile:ManagerProfile)=>void; onProfileAllocate:(skill:ManagerSkill,expectedSpent:number)=>void;
  clubs: Team[]; last: SimulatedGameResult | null; next?: Team; playoff: boolean;
  navigate: (view: Destination) => void; matchDay: () => void; phone: (trigger: HTMLButtonElement) => void;
};

export function GMOffice({ team, clubs, league, season, grade, balance, site, today=0, champions, championId, celebrations=[], last, next, playoff, navigate, matchDay, phone, confidence, bounded, profile, profileLocked, onProfileCreate,onProfileAllocate }: Props) {
  const money = useCurrency(league);
  const dialog = useRef<HTMLDialogElement>(null);
  const [channel, setChannel] = useState<Channel>('Club TV');
  const [awardPage,setAwardPage]=useState(0);
  const [officePage,setOfficePage]=useState<'Room'|'Confidence'|'Club controls'>('Room');
  const scene=officeScene(team,site??{grade},today);
  const room=scene.room;
  const titles = clubTitles(team, champions, { seasonNumber: season, championTeamId: championId });
  const wins = champions.filter(record => record.championTeamId === team.id).map(record => record.seasonNumber);
  if (titles > team.championships + wins.length) wins.push(season);
  const awardPageCount=Math.max(1,Math.ceil(wins.length/3));
  const currentAwardPage=Math.min(awardPage,awardPageCount-1);
  const verifiedAwards=titleCelebrations({titleCelebrations:celebrations});
  const awardFor=(year:number)=>verifiedAwards.find(row=>row.clubId===team.id&&row.season===year);
  const star = last && gameStar(last);
  const quote = last && pressQuote(last, team.id);
  const homeName = last?.homeBoxScore?.[0]?.teamName ?? clubs.find(c => c.id === last?.homeTeamId)?.name;
  const awayName = last?.awayBoxScore?.[0]?.teamName ?? clubs.find(c => c.id === last?.awayTeamId)?.name;
  const film = last?.liveReplay?.lines.filter(line => /scores|makes|steals|blocks/i.test(line)).slice(-3);
  function tune(to: Channel) {
    setChannel(to);
    setAwardPage(0);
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
  return <section className="gm-office" data-bounded={bounded || undefined} data-office-page={officePage} aria-label="GM Office">
    <nav className="office-mobile-tabs" aria-label="Office sections">{(['Room','Confidence','Club controls'] as const).map(page=><button key={page} type="button" className="secondary-action" aria-pressed={officePage===page} onClick={()=>setOfficePage(page)}>{page}</button>)}</nav>
    <div className="office-room" data-room={room}>
      <div className="office-room-art">
      <OfficeSceneArt scene={scene}/>
      <header><span>{team.city} · Season {season}</span><h2>GM Office</h2></header>
      <div className="office-scene-caption" title={scene.locationLabel+" · Illustrative location view"}><strong>{scene.facilityLabel}</strong><span>{scene.locationLabel} · Illustrative view</span></div>
      {titles > 0 && <div className="office-shelf"><CompetitionAward league={awardFor(wins.at(-1)??0)?.league??league} /></div>}
      </div>
      <div className="office-pin-bank" role="group" aria-label="Office shortcuts">
      {pins.map(({name, icon: Icon, x, y, action}) => <button key={name} type="button" className="office-pin"
        style={{'--x': x + '%', '--y': y + '%'} as CSSProperties} onClick={e => action(e.currentTarget)}>
        <Icon size={18} aria-hidden="true" />{name}
      </button>)}
      </div>
    </div>
    {confidence && <section className="office-confidence" aria-label="Club confidence">
      {([{name:'Supporter confidence',value:confidence.supporters,detail:confidence.factors.map(f=>`${f.label} ${f.change>=0?'+':''}${f.change}`).join(' · ')},{name:'Board confidence',value:confidence.board,detail:'Board targets, budgets and relationship with directors'},{name:'Squad confidence',value:confidence.squad,detail:`Average morale ${confidence.squadMorale}%${confidence.chemistryPenalty?` · Rivalry tension −${confidence.chemistryPenalty}`:''}`}]).map(m=><article key={m.name}><div><strong>{m.name}</strong><b>{m.value}%</b></div><meter min={0} max={100} value={m.value} aria-label={m.name}/><small>{m.detail}</small></article>)}
    </section>}
    <footer>
      <div><small>{venueClasses[grade].name} · Arena fund</small><strong>{money.exact(balance)}</strong></div>
      <div><small>{next ? 'Next opponent' : 'Club record'}</small><strong>{next?.name ?? (titles + ' league titles')}</strong></div>
      <ManagerProfileOfficeButton profile={profile} season={season} disabled={profileLocked} onCreate={onProfileCreate} onAllocate={onProfileAllocate}/>
      {next && <button className="primary-action" onClick={matchDay}>{playoff ? 'Playoff preview' : 'Match preview'}</button>}
    </footer>
    <dialog ref={dialog} className="office-dialog" aria-label={channel}>
      <header><LeagueMark league={league} size={44}/><h2>{channel}</h2>
        <button className="secondary-action" onClick={() => dialog.current?.close()}>Close</button></header>
      {channel === 'Trophy cabinet' ? <>
        <h3>{team.name} · {titles} league {titles === 1 ? 'title' : 'titles'}</h3>
        <p>Before this career · {team.championships}</p>
        {team.championships>0&&<div className="office-awards"><figure><CompetitionAward/><figcaption>Historic honours ×{team.championships}</figcaption></figure></div>}
        {wins.length ? <div className="office-awards">{wins.slice(currentAwardPage*3,currentAwardPage*3+3).map(year => {const award=awardFor(year);return <figure key={year}><CompetitionAward league={award?.league??(year===season?league:undefined)} />
          <figcaption>Season {year}<br/><small>{award?.competitionName??(year===season?competitions[league].title:'League championship')}</small></figcaption></figure>;})}</div> : <p>No league title yet for this club during this career.</p>}
        {awardPageCount>1&&<div className="office-tv-controls" aria-label="Trophy cabinet pages">
          <button className="secondary-action" disabled={currentAwardPage===0} onClick={()=>setAwardPage(currentAwardPage-1)}>Previous</button>
          <span>{currentAwardPage+1} / {awardPageCount}</span>
          <button className="secondary-action" disabled={currentAwardPage+1===awardPageCount} onClick={()=>setAwardPage(currentAwardPage+1)}>Next</button>
        </div>}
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
