import { combineScoutingBands } from '../game/scoutingEvidence';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Player, Team } from '../types/basketball';
import type { FreeAgentEntry } from '../types/careerSave';
import type { TradeContext } from '../game/clubTrades';
import { transferWorld } from '../game/transferWorld';
import { recruitmentKnowledge, missionsFor } from '../game/regionalScouting';
import { getScoutReport, recruitmentScouts, scoutFocus, scoutReportArrived, shortlistIds, SHORTLIST_LIMIT, type ScoutFocus } from '../game/recruitment';
import { playerSkills, skillLabels, type Skill } from '../game/playerSkills';
import { publicRecruitmentIndex, type PublicRecruitmentGames } from '../game/publicRecruitment';
import type { RecruitmentControls } from './RecruitmentCompare';
import { PublicRecruitmentStats } from './PublicRecruitmentStats';
import { PlayerPortrait } from './PlayerPortrait';
import './world-player-directory.css';

type Entry = { player: Player; team?: Team; league: string };
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
type Directory = { rows: Entry[]; open: (id: string) => void };
const DirectoryContext = createContext<Directory | null>(null);
export function PlayerNameLink({ id, name }: { id: string; name: string }) {
  const directory = useContext(DirectoryContext);
  if (!directory) return <span>{name}</span>;
  return <button type="button" className="world-player-link" onClick={() => directory.open(id)}>{name}</button>;
}
const pageSize=8;
export function WorldPlayerDirectory() {
  const directory=useContext(DirectoryContext);
  const rows=directory?.rows??[];
  const [query,setQuery]=useState('');
  const [country,setCountry]=useState('');
  const [league,setLeague]=useState('');
  const [position,setPosition]=useState('');
  const [page,setPage]=useState(0);
  const [age,setAge]=useState('all');
  const terms=fold(query.trim()).split(/\s+/);
  const filtered=rows.filter(r=>(!country||r.team?.nation===country)&&(!league||r.league===league)&&(!position||r.player.position===position)&&(age==='all'||(age==='young'&&r.player.age<=22)||(age==='prime'&&r.player.age>=23&&r.player.age<=28)||(age==='experienced'&&r.player.age>=29))&&terms.every(t=>fold([r.player.name,r.team?.name,r.team?.nation,r.league].join(' ')).includes(t)));
  const pages=Math.max(1,Math.ceil(filtered.length/pageSize)), current=Math.min(page,pages-1);
  return <section className="world-player-directory panel" aria-label="World player directory">
    <h3>All players</h3>
    <p>Search every registered club and the unsigned player pool, even when the transfer window is closed.</p>
    <div className="world-player-filters">
      <label>Search player <input type="search" placeholder="Start typing a player name" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
      <label>Country <select value={country} onChange={e=>{setCountry(e.target.value);setPage(0)}}><option value="">All countries</option>{[...new Set(rows.flatMap(r=>r.team?[r.team.nation]:[]))].sort().map(c=><option key={c}>{c}</option>)}</select></label>
      <label>League <select value={league} onChange={e=>{setLeague(e.target.value);setPage(0)}}><option value="">All leagues</option>{[...new Set(rows.map(r=>r.league))].sort().map(l=><option key={l}>{l}</option>)}</select></label>
      <label>Age range <select value={age} onChange={e=>{setAge(e.target.value);setPage(0)}}><option value="all">All ages</option><option value="young">22 and under</option><option value="prime">23–28</option><option value="experienced">29 and over</option></select></label>
      <label>Position <select value={position} onChange={e=>{setPosition(e.target.value);setPage(0)}}><option value="">All positions</option>{['PG','SG','SF','PF','C'].map(p=><option key={p}>{p}</option>)}</select></label>
    </div>
    <p role="status">{filtered.length.toLocaleString()} players · Page {current+1} of {pages}</p>
    <div className="world-player-rows">{filtered.slice(current*pageSize,(current+1)*pageSize).map(({player,team,league})=><div key={player.id}><PlayerNameLink id={player.id} name={player.name}/><span>{player.position} · {player.age} · {team?.name??'Free agent'} · {league}</span></div>)}</div>
    <div className="action-row"><button type="button" disabled={!current} onClick={()=>setPage(current-1)}>Previous page</button><button type="button" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Next page</button></div>
  </section>;
}
export function WorldPlayerProvider({context,market,recruitmentFor,publicGames,children}:{context:TradeContext;market:FreeAgentEntry[];recruitmentFor:(pool:FreeAgentEntry[])=>RecruitmentControls;publicGames:PublicRecruitmentGames;children:ReactNode}) {
  const {team,history,clock,clubs}=context;
  const rows=useMemo(()=>{
    const world=transferWorld(team,history,clock.season,clubs);
    const byId=new Map<string,Entry>();
    for(const entry of world)for(const player of entry.club.roster)byId.set(player.id,{player,team:entry.club,league:entry.league});
    for(const player of team.roster)byId.set(player.id,{player,team,league:world.find(e=>e.club.id===team.id)?.league??'Your club'});
    for(const {player} of market)if(!byId.has(player.id))byId.set(player.id,{player,league:'Free agents'});
    return [...byId.values()].sort((a,b)=>a.player.name.localeCompare(b.player.name)||a.player.id.localeCompare(b.player.id));
  },[team,history,clock.season,clubs,market]);
  const [id,setId]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const origin=useRef<HTMLElement|null>(null);
  const row=rows.find(r=>r.player.id===id);
  function open(next:string){origin.current=document.activeElement as HTMLElement;setId(next)}
  useEffect(()=>{if(id&&dialog.current&&!dialog.current.open)dialog.current.showModal()},[id]);
  function close(){setId('');requestAnimationFrame(()=>origin.current?.focus({preventScroll:true}))}
  return <DirectoryContext.Provider value={{rows,open}}>{children}{id&&<dialog className="world-player-profile" ref={dialog} aria-label="Player profile" onCancel={e=>{e.preventDefault();close()}}>
    <button className="secondary-action" type="button" onClick={close} autoFocus>Back to previous screen</button>
    {row?<Profile key={id} row={row} context={context} publicGames={publicGames} recruitment={recruitmentFor([{player:row.player}])}/>:<p>This player is not in the current registration database. Archived profiles are not available yet.</p>}
  </dialog>}</DirectoryContext.Provider>;
}
function Profile({row,context,publicGames,recruitment}:{row:Entry;context:TradeContext;publicGames:PublicRecruitmentGames;recruitment:RecruitmentControls}) {
  const {player,team}=row;const own=team?.id===context.team.id;
  const {history,clock}=context;
  const info=team?recruitmentKnowledge(player,team,context.team.id,history,clock):undefined;
  const reports=(history.recruitmentReports??[]).filter(r=>r.playerId===player.id&&scoutReportArrived(r,clock));
  const regional=missionsFor(history,context.team.id).filter(m=>m.completedDay!==undefined&&m.season===clock.season).flatMap(m=>m.findings?.filter(f=>f.playerId===player.id).map(f=>({low:f.low,high:f.high}))??[]);
  const namedOverall=reports.filter(r=>r.season===clock.season).flatMap(r=>r.overallBand?[r.overallBand]:[]);
  const namedPotential=reports.filter(r=>r.season===clock.season).flatMap(r=>r.potentialBand?[r.potentialBand]:[]);
  const evidence=[...regional,...namedOverall];
  const overall=combineScoutingBands(evidence.length?evidence:info?.overall?[info.overall]:[]);
  const stats=publicRecruitmentIndex(history.resultArchive,new Set([player.id]),publicGames)[player.id]??[];
  const [focus,setFocus]=useState<ScoutFocus>('Spacing');
  const [scoutId,setScoutId]=useState('');
  const scouts=recruitmentScouts(recruitment.department), scout=scouts.find(s=>s.id===scoutId)??scouts[0];
  const shortlisted=shortlistIds(history).includes(player.id);
  const pending=getScoutReport(history,player.id,focus);
  const waiting=pending&&!scoutReportArrived(pending,clock);
  const exact=own?playerSkills(player):undefined;
  const label=(band:ReturnType<typeof combineScoutingBands>)=>band?band.low+'–'+band.high+' · '+band.confidence+'% scouting knowledge':'Unknown';
  return <article className="world-profile-card">
    <header className="world-profile-identity">{team&&<PlayerPortrait player={player} team={team} compact decorative/>}
      <div><p className="eyebrow">Player scouting profile</p><h2>{player.name}</h2>
      <p>{team?.name??'Free agent'} · {row.league}</p><div className="world-profile-facts"><span>Age <strong>{player.age}</strong></span><span>Position <strong>{player.position}</strong></span><span>Playing style <strong>{own?player.archetype:info?.role??'Unknown'}</strong></span></div></div>
    </header>
    <div className="world-profile-columns">
      <section className="world-profile-statistics"><h3>Recorded match statistics</h3>{own||info?.level!=='unknown'&&!!info||reports.length>0?<PublicRecruitmentStats name={player.name} lines={stats} expanded/>:<p>Scout this player to establish their public record and abilities.</p>}
      <p className="muted">Only recorded appearances and available scouting information are displayed.</p></section>
      <section className="world-profile-abilities"><h3>Skills and abilities</h3>
      <dl className="world-skill-grid"><div><dt>Overall</dt><dd>{own?player.overall:label(overall)}</dd></div><div><dt>Potential</dt><dd>{own?player.potential:label(combineScoutingBands(namedPotential))}</dd></div>
      {(Object.entries(skillLabels) as [Skill,string][]).map(([skill,title])=>{
        const fresh=reports.filter(r=>r.season===clock.season).flatMap(r=>r.bands.filter(b=>b.skill===skill));
        return <div key={skill}><dt>{title}</dt><dd>{exact?exact[skill]:label(combineScoutingBands(fresh))}</dd></div>})}</dl></section>
    </div>
    {!own&&<section><h3>Scouting reports</h3><button type="button" disabled={!shortlisted&&shortlistIds(history).length>=SHORTLIST_LIMIT} onClick={()=>recruitment.onShortlist(player.id)}>{shortlisted?'Remove from shortlist':'Add to shortlist'}</button>
      <div className="world-player-filters"><label>Focus <select value={focus} onChange={e=>setFocus(e.target.value as ScoutFocus)}>{Object.keys(scoutFocus).map(x=><option key={x}>{x}</option>)}</select></label><label>Scout <select value={scout?.id??''} onChange={e=>setScoutId(e.target.value)}>{scouts.length?scouts.map(s=><option key={s.id} value={s.id}>{s.name}</option>):<option value="">No scout hired</option>}</select></label></div>
      <button type="button" disabled={!shortlisted||!scout||!!waiting||context.busy} onClick={()=>scout&&recruitment.onReport(player.id,scout.id,focus)}>{waiting?'Scouting in progress':'Request scouting report'}</button>
      <p>Estimates become more precise with completed independent reports. Knowledge percentage measures scouting coverage, not certainty of future performance.</p>
    </section>}
  </article>;
}
