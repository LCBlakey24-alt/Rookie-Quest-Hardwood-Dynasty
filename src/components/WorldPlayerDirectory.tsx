import { leagueKeys, type LeagueKey } from '../data/competitions';
import { peakAgeEstimate } from '../game/careerAging';
import { pageWindow } from '../singleScreen';
import { ViewportPages } from './ViewportPages';
import { courtBands,detailGroups,detailedSkills } from '../game/courtSkills';
import { physicalProfileRows, type PhysicalVisibility } from '../game/physicalProfile';
import { ScoutAssessmentCard } from './ScoutAssessmentCard';
import { tendencyLabels } from '../game/courtTendencies';
import {attributeRatings,fullAttributeKeys,validAttributeBands,type AttributeKey} from '../game/scoutingAttributes';
import { combineScoutingBands, currentScoutingEstimate } from '../game/scoutingEvidence';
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
type Directory = { rows: Entry[]; viewportCapacity: number; open: (id: string, origin: HTMLElement) => void };
const DirectoryContext = createContext<Directory | null>(null);
export function PlayerNameLink({ id, name }: { id: string; name: string }) {
  const directory = useContext(DirectoryContext);
  if (!directory) return <span>{name}</span>;
  return <button type="button" className="world-player-link" data-world-player={id} onClick={event => directory.open(id,event.currentTarget)}>{name}</button>;
}
export function WorldPlayerDirectory() {
  const directory=useContext(DirectoryContext);
  const rows=directory?.rows??[];
  const pageSize=directory?.viewportCapacity?directory.viewportCapacity*2:8;
  const [query,setQuery]=useState('');
  const [country,setCountry]=useState('');
  const [league,setLeague]=useState('');
  const [position,setPosition]=useState('');
  const [page,setPage]=useState(0);
  const [age,setAge]=useState('all');
  const terms=fold(query.trim()).split(/\s+/);
  const filtered=rows.filter(r=>(!country||r.team?.nation===country)&&(!league||r.league===league)&&(!position||r.player.position===position)&&(age==='all'||(age==='young'&&r.player.age<=22)||(age==='prime'&&r.player.age>=23&&r.player.age<=28)||(age==='experienced'&&r.player.age>=29))&&terms.every(t=>fold([r.player.name,r.team?.name,r.team?.nation,r.league].join(' ')).includes(t)));
  const range=pageWindow(filtered.length,page,pageSize);
  return <section className="world-player-directory panel" data-paged={directory?.viewportCapacity?true:undefined} aria-label="World player directory">
    <h3>All players</h3>
    <p>Search every registered club and the unsigned player pool, even when the transfer window is closed.</p>
    <div className="world-player-filters">
      <label>Search player <input type="search" placeholder="Start typing a player name" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
      <label>Country <select value={country} onChange={e=>{setCountry(e.target.value);setPage(0)}}><option value="">All countries</option>{[...new Set(rows.flatMap(r=>r.team?[r.team.nation]:[]))].sort().map(c=><option key={c}>{c}</option>)}</select></label>
      <label>League <select value={league} onChange={e=>{setLeague(e.target.value);setPage(0)}}><option value="">All leagues</option>{[...new Set(rows.map(r=>r.league))].sort().map(l=><option key={l}>{l}</option>)}</select></label>
      <label>Age range <select value={age} onChange={e=>{setAge(e.target.value);setPage(0)}}><option value="all">All ages</option><option value="young">22 and under</option><option value="prime">23–28</option><option value="experienced">29 and over</option></select></label>
      <label>Position <select value={position} onChange={e=>{setPosition(e.target.value);setPage(0)}}><option value="">All positions</option>{['PG','SG','SF','PF','C'].map(p=><option key={p}>{p}</option>)}</select></label>
    </div>
    <p>{filtered.length.toLocaleString()} players match</p>
    <div className="world-player-rows">{filtered.slice(range.start,range.end).map(({player,team,league})=><div key={player.id}><PlayerNameLink id={player.id} name={player.name}/><span>{player.position} · {player.age} · {team?.name??'Free agent'} · {league}</span></div>)}</div>
    <ViewportPages label="Players" total={filtered.length} page={range.page} size={pageSize} onPage={setPage}/>
  </section>;
}
export function WorldPlayerProvider({context,market,recruitmentFor,publicGames,children,viewportCapacity=0}:{viewportCapacity?:number;context:TradeContext;market:FreeAgentEntry[];recruitmentFor:(pool:FreeAgentEntry[])=>RecruitmentControls;publicGames:PublicRecruitmentGames;children:ReactNode}) {
  const {team,history,clock,clubs}=context;
  const rows=useMemo(()=>{
    const world=transferWorld(team,history,clock.season,clubs);
    const byId=new Map<string,Entry>();
    for(const entry of world)for(const player of entry.club.roster)byId.set(player.id,{player,team:entry.club,league:entry.league});
    for(const player of team.roster)byId.set(player.id,{player,team,league:world.find(e=>e.club.id===team.id)?.league??'Your club'});
    for(const {player} of market)if(!byId.has(player.id))byId.set(player.id,{player,league:'Free agents'});
    return [...byId.values()].sort((a,b)=>a.player.name.localeCompare(b.player.name)||a.player.id.localeCompare(b.player.id));
  },[team,history,clock.season,clubs,market]);
  const [smallLandscape,setSmallLandscape]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(orientation: landscape) and (max-height: 500px)').matches);
  useEffect(()=>{const q=window.matchMedia('(orientation: landscape) and (max-height: 500px)');const update=()=>setSmallLandscape(q.matches);q.addEventListener('change',update);return()=>q.removeEventListener('change',update)},[]);
  const profileCapacity=smallLandscape?1:viewportCapacity;
  const [id,setId]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const origin=useRef<HTMLElement|null>(null);
  const row=rows.find(r=>r.player.id===id);
  function open(next:string,control:HTMLElement){origin.current=control;setId(next)}
  useEffect(()=>{if(id&&dialog.current&&!dialog.current.open)dialog.current.showModal()},[id]);
  function close(){setId('');requestAnimationFrame(()=>origin.current?.focus({preventScroll:true}))}
  return <DirectoryContext.Provider value={{rows,open,viewportCapacity}}>{children}{id&&<dialog className="world-player-profile" data-paged={profileCapacity>0||undefined} ref={dialog} aria-label="Player profile" onCancel={e=>{e.preventDefault();close()}}>
    <button className="secondary-action" type="button" onClick={close} data-controller-back autoFocus>Back to previous screen</button>
    {row?<DirectoryPlayerProfile key={id} row={row} context={context} publicGames={publicGames} viewportCapacity={profileCapacity} recruitment={recruitmentFor([{player:row.player}])}/>:<p>This player is not in the current registration database. Archived profiles are not available yet.</p>}
  </dialog>}</DirectoryContext.Provider>;
}
export function DirectoryPlayerProfile({row,context,publicGames,recruitment,viewportCapacity=0}:{viewportCapacity?:number;row:Entry;context:TradeContext;publicGames:PublicRecruitmentGames;recruitment:RecruitmentControls}) {
  const [section,setSection]=useState<'Overview'|'Match record'|'Core skills'|'Shooting'|'Movement and technique'|'Physical profile'|'Tendencies'|'Scouting reports'>('Overview');
  const [detailPage,setDetailPage]=useState(0);
  const [reportView,setReportView]=useState<'Request'|'Verdict'>('Request');
  const paged=viewportCapacity>0;
  const {player,team}=row;const own=team?.id===context.team.id;
  const {history,clock}=context;
  const stats=publicRecruitmentIndex(history.resultArchive,new Set([player.id]),publicGames)[player.id]??[];
  const info=recruitmentKnowledge(player,team,context.team.id,history,clock,stats,leagueKeys.includes(row.league as LeagueKey)?row.league as LeagueKey:undefined);
  const reports=(history.recruitmentReports??[]).filter(r=>r.playerId===player.id&&scoutReportArrived(r,clock));
  const findings=missionsFor(history,context.team.id).filter(m=>m.completedDay!==undefined).flatMap(m=>
    m.findings?.filter(f=>f.playerId===player.id).map(f=>({m,f}))??[]);
  const currentFindings=findings.filter(({m})=>m.season===clock.season);
  const currentReports=reports.filter(r=>r.season===clock.season);
  const regional=currentFindings.map(({f})=>({low:f.low,high:f.high}));
  const namedOverall=currentReports.flatMap(r=>r.overallBand?[r.overallBand]:[]);
  const namedPotential=currentReports.flatMap(r=>r.potentialBand?[r.potentialBand]:[]);
  const evidence=[...regional,...namedOverall];
  const overall=currentScoutingEstimate(evidence,info?.publicOverall);
  const freshAttributeBands=[
    ...currentFindings.flatMap(({f})=>validAttributeBands(f.attributes)),
    ...currentReports.flatMap(r=>[...validAttributeBands(r.attributes),...validAttributeBands(r.bands.map(b=>({...b,key:b.skill})))]),
  ];
  const datedAttributeBands=[
    ...findings.filter(({m})=>m.season<clock.season).flatMap(({m,f})=>validAttributeBands(f.attributes).map(b=>({...b,season:m.season}))),
    ...reports.filter(r=>r.season<clock.season).flatMap(r=>[...validAttributeBands(r.attributes),...validAttributeBands(r.bands.map(b=>({...b,key:b.skill})))].map(b=>({...b,season:r.season}))),
  ];
  const coverage=new Set(freshAttributeBands.map(b=>b.key)).size;
  const oldOverall=findings.filter(({m})=>m.season<clock.season).map(({m,f})=>({season:m.season,low:f.low,high:f.high}))
    .concat(reports.filter(r=>r.season<clock.season&&r.overallBand).map(r=>({season:r.season,...r.overallBand!})))
    .sort((a,b)=>b.season-a.season)[0];
  const [focus,setFocus]=useState<ScoutFocus>('Spacing');
  const [scoutId,setScoutId]=useState('');
  const scouts=recruitmentScouts(recruitment.department), scout=scouts.find(s=>s.id===scoutId)??scouts[0];
  const shortlisted=shortlistIds(history).includes(player.id);
  const pending=getScoutReport(history,player.id,focus);
  const waiting=pending&&!scoutReportArrived(pending,clock);
  const exact=own?attributeRatings(player):undefined;
  const measured = [...currentFindings.map(({f})=>f.physical),...currentReports.map(r=>r.physical)].find((value): value is import('../game/scoutingAttributes').PhysicalObservation => Array.isArray(value));
  const physicalVisibility: PhysicalVisibility = own ? 'exact' : measured ? 'assessed' : info?.publicLevel==='known'||info?.publicLevel==='star' ? 'public' : 'unknown';
  const measurementRows = physicalProfileRows(player,detailedSkills(player,playerSkills(player)),own?'exact':physicalVisibility==='public'?'public':'unknown');
  const displayBand=(band:ReturnType<typeof combineScoutingBands>)=>band?band.low+'–'+band.high:'Unknown';
  function attributeLabel(key:AttributeKey){
    if(exact)return String(exact[key]);
    const observed=freshAttributeBands.filter(b=>b.key===key);
    const publicBand=info?.publicAttributes.find(b=>b.key===key);
    const band=currentScoutingEstimate(observed,publicBand);
    if(observed.length&&band)return displayBand(band);
    const stale=datedAttributeBands.filter(b=>b.key===key).sort((a,b)=>b.season-a.season)[0];
    return stale?stale.low+'–'+stale.high+' (Season '+stale.season+' · stale)':publicBand?publicBand.low+'–'+publicBand.high+' ('+publicBand.source+')':'Unknown';
  }
  const athleticKeys:Record<string,AttributeKey>={
    'Speed without ball':'detail:speedOffBall','Speed with ball':'detail:speedWithBall','Acceleration':'detail:acceleration',
    'Lateral quickness':'detail:lateral','Vertical leap':'detail:vertical','Strength':'detail:strength'};
  const measurements=measurementRows.map(group=>({
    ...group,rows:group.rows.map(([label,value])=>[label,own?value:
      athleticKeys[label]?attributeLabel(athleticKeys[label]):measured?.find(g=>g.title===group.title)?.rows.find(([title])=>title===label)?.[1]??value])
  }));
  const oldPotential=reports.filter(r=>r.season<clock.season&&r.potentialBand).sort((a,b)=>b.season-a.season)[0];
  const potential=combineScoutingBands(namedPotential);
  const grid=(items:[AttributeKey,string][]) => <dl className="world-skill-grid">{items.map(([key,title])=><div key={key}><dt>{title}</dt><dd>{attributeLabel(key)}</dd></div>)}</dl>;
  const coreItems=Object.entries(skillLabels) as [AttributeKey,string][];
  const shootingItems=courtBands.flatMap(group=>group.spots.map(spot=>['spot:'+spot.id,spot.label] as [AttributeKey,string]));
  const techniqueItems=detailGroups.flatMap(group=>Object.entries(group.ratings).map(([key,title])=>['detail:'+key,title] as [AttributeKey,string])).concat([['hand:left','Left-hand handling'],['hand:right','Right-hand handling']]);
  const physicalItems=measurements.flatMap(group=>group.rows.map(([label,value])=>({label:group.title+' · '+label,value})));
  const pageSize=viewportCapacity*3;
  const skillItems=section==='Core skills'?coreItems:section==='Shooting'?shootingItems:techniqueItems;
  const range=pageWindow(skillItems.length,detailPage,pageSize);
  const physicalRange=pageWindow(physicalItems.length,detailPage,pageSize);
  const statRange=pageWindow(stats.length,detailPage,viewportCapacity);
  const canReadRecord=stats.length>0||own||info?.level!=='unknown'&&!!info||reports.length>0;
  const written=reports.find(r=>r.assessment&&r.season===clock.season)??reports.find(r=>r.assessment);
  const regionalWritten=findings.filter(({f})=>f.assessment).sort((a,b)=>b.m.season-a.m.season||(b.m.completedDay??0)-(a.m.completedDay??0))[0];
  const verdict=written?.season===clock.season||!regionalWritten?written:regionalWritten.m.season===clock.season?undefined:written;
  const scoutingControls=!own&&<section><h3>Scouting reports</h3><nav aria-label="Scouting report controls" className="option-row">{(['Request','Verdict'] as const).map(x=><button key={x} type="button" className="option-button" aria-pressed={reportView===x} onClick={()=>setReportView(x)}>{x}</button>)}</nav>
      {reportView==='Verdict'?<ScoutAssessmentCard key={verdict?.author??regionalWritten?.m.id??'none'} assessment={verdict?.assessment??regionalWritten?.f.assessment} author={verdict?.author??regionalWritten?.m.scout} stale={(verdict?.season??regionalWritten?.m.season??clock.season)<clock.season}/>:<><button type="button" disabled={!shortlisted&&shortlistIds(history).length>=SHORTLIST_LIMIT} onClick={()=>recruitment.onShortlist(player.id)}>{shortlisted?'Remove from shortlist':'Add to shortlist'}</button>
      <div className="world-player-filters"><label>Focus <select value={focus} onChange={e=>setFocus(e.target.value as ScoutFocus)}>{Object.keys(scoutFocus).map(x=><option key={x}>{x}</option>)}</select></label><label>Scout <select value={scout?.id??''} onChange={e=>setScoutId(e.target.value)}>{scouts.length?scouts.map(s=><option key={s.id} value={s.id}>{s.name}</option>):<option value="">No scout hired</option>}</select></label></div>
      <button type="button" disabled={!shortlisted||!scout||!!waiting||context.busy} onClick={()=>scout&&recruitment.onReport(player.id,scout.id,focus)}>{waiting?'Scouting in progress':'Request scouting report'}</button>
      <p>Overall estimate confidence is separate from individual attribute coverage. Complete reports assess all core, movement, defence, passing, dribbling and shooting locations; previous-season estimates are stale.</p></>}
    </section>;
  const overviewRatings=<dl className="world-skill-grid"><div><dt>Overall</dt><dd>{own?player.overall:overall?displayBand(overall)+' · '+overall.confidence+'% estimate confidence':oldOverall?oldOverall.low+'–'+oldOverall.high+' (Season '+oldOverall.season+' · stale)':'Unknown'}</dd></div>
      <div><dt>Expected Peak{peakAgeEstimate(player,own)?' · '+peakAgeEstimate(player,own):''}</dt><dd>{own?player.potential:potential?displayBand(potential):oldPotential&&oldPotential.potentialBand?oldPotential.potentialBand.low+'–'+oldPotential.potentialBand.high+' (Season '+oldPotential.season+' · stale)':'Unknown'}</dd></div></dl>;
  const tendencyItems=Object.entries(tendencyLabels).map(([key,title])=>['tendency:'+key,title] as [AttributeKey,string]);
  const tendencyPanel=<section className="world-profile-abilities"><h3>Court tendencies</h3>{grid(tendencyItems)}<p className="muted">Plan commitment, improvisation and team-first preferences. Unknown until observed; a tendency is not a measure of skill.</p></section>;
  const coverageSummary=<p className="muted">{own?'All current club ratings available.':coverage+' of '+fullAttributeKeys.length+' individual attributes covered by current reports. '+(info.publicSource&&!evidence.length?info.publicSource+' · broad estimate, not a scout assessment.':'Public estimates do not count as scouting coverage.')}</p>;
  const measurementSummary=<p className="muted">{physicalVisibility==='exact'?'Club measurements and current athletic ratings.':physicalVisibility==='assessed'?'Recorded current-season scouting estimates, not verified combine tests.':physicalVisibility==='public'?'Publicly familiar height and weight estimates only. Complete a scouting report to learn more.':'Physical details are unknown. Complete a current scouting report to reveal estimated ranges.'}</p>;
  return <article className="world-profile-card" data-paged={paged||undefined}>
    <header className="world-profile-identity">{team&&<PlayerPortrait player={player} team={team} compact decorative/>}
      <div><p className="eyebrow">Player scouting profile</p><h2>{player.name}</h2>
      <p>{team?.name??'Free agent'} · {row.league}</p><div className="world-profile-facts"><span>Age <strong>{player.age}</strong></span><span>Position <strong>{player.position}</strong></span><span>{own||info.level==='scouted'?'Playing style':'Public roster role'} <strong>{own?player.archetype:info.role??'Unknown'}</strong></span></div></div>
    </header>
    {paged?<><nav className="viewport-sections world-profile-sections" aria-label="Player profile sections">
      {(['Overview','Match record','Core skills','Shooting','Movement and technique','Physical profile','Tendencies',...(!own?['Scouting reports']:[])] as typeof section[]).map(value=>
        <button className="option-button" type="button" key={value} aria-pressed={section===value} onClick={()=>{setSection(value);setDetailPage(0)}}>{value}</button>)}
    </nav>
    {section==='Overview'&&<div className="world-profile-columns">
      <section className="world-profile-statistics"><h3>Recorded match statistics</h3><p>{canReadRecord?stats.length?stats.reduce((sum,line)=>sum+line.games,0)+' recorded appearances. Open Match record for all season and phase breakdowns.':'No public game stats yet.':'Scout this player to establish their public record and abilities.'}</p><p className="muted">Only recorded appearances and available scouting information are displayed.</p></section>
      <section className="world-profile-abilities"><h3>Skills and abilities</h3>{coverageSummary}{overviewRatings}<p>Use the skill, shooting, movement and physical tabs for individual attributes.</p>
      {!own&&currentFindings.length>0&&coverage===0&&<p>Older regional report recorded only an overall estimate. Request new scouting to reveal individual skills.</p>}
      {!own&&coverage===0&&datedAttributeBands.length>0&&<p>Previous-season estimates are marked stale. Request an updated report for current knowledge.</p>}</section>
    </div>}
    {section==='Match record'&&<section className="world-profile-statistics"><h3>Recorded match statistics</h3>{canReadRecord?<><PublicRecruitmentStats name={player.name} lines={stats.slice(statRange.start,statRange.end)} expanded/><ViewportPages label="Records" total={stats.length} page={statRange.page} size={viewportCapacity} onPage={setDetailPage}/></>:<p>Scout this player to establish their public record and abilities.</p>}</section>}
    {(['Core skills','Shooting','Movement and technique'] as string[]).includes(section)&&<section className="world-profile-abilities"><h3>{section}</h3>{coverageSummary}{grid(skillItems.slice(range.start,range.end))}<ViewportPages label="Attributes" total={skillItems.length} page={range.page} size={pageSize} onPage={setDetailPage}/></section>}
    {section==='Physical profile'&&<section><h3>Physical profile &amp; athleticism</h3>{measurementSummary}<dl className="world-measurement-grid">{physicalItems.slice(physicalRange.start,physicalRange.end).map(({label,value})=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><ViewportPages label="Measurements" total={physicalItems.length} page={physicalRange.page} size={pageSize} onPage={setDetailPage}/></section>}
    {section==='Tendencies'&&tendencyPanel}
    {section==='Scouting reports'&&scoutingControls}
    </>:<>
    <div className="world-profile-columns">
      <section className="world-profile-statistics"><h3>Recorded match statistics</h3>{canReadRecord?<PublicRecruitmentStats name={player.name} lines={stats} expanded/>:<p>Scout this player to establish their public record and abilities.</p>}
      <p className="muted">Only recorded appearances and available scouting information are displayed.</p></section>
      <section className="world-profile-abilities"><h3>Skills and abilities</h3>
      {coverageSummary}{overviewRatings}{grid(coreItems)}
      {!own&&currentFindings.length>0&&coverage===0&&<p>Older regional report recorded only an overall estimate. Request new scouting to reveal individual skills.</p>}
      {!own&&coverage===0&&datedAttributeBands.length>0&&<p>Previous-season estimates are marked stale. Request an updated report for current knowledge.</p>}</section>
    </div>
    <details className="world-profile-measurements"><summary>Shooting profile · all 18 court locations</summary>
      <div className="world-profile-columns">{courtBands.map(group=><section key={group.label}><h3>{group.label}</h3>
      {grid(group.spots.map(s=>['spot:'+s.id,s.label] as [AttributeKey,string]))}</section>)}</div>
    </details>
    <details className="world-profile-measurements"><summary>Movement, defence, passing &amp; dribbling</summary>
      <div className="world-profile-columns">{detailGroups.map(group=><section key={group.label}><h3>{group.label}</h3>
      {grid(Object.entries(group.ratings).map(([key,title])=>['detail:'+key,title] as [AttributeKey,string]))}</section>)}
      <section><h3>Dribbling hands</h3>{grid([['hand:left','Left-hand handling'],['hand:right','Right-hand handling']])}</section></div>
    </details>
    <details className="world-profile-measurements"><summary>Physical profile &amp; athleticism</summary>
      <p className="muted">{physicalVisibility==='exact'?'Club measurements and current athletic ratings.':physicalVisibility==='assessed'?'Recorded current-season scouting estimates, not verified combine tests.':physicalVisibility==='public'?'Publicly familiar height and weight estimates only. Complete a scouting report to learn more.':'Physical details are unknown. Complete a current scouting report to reveal estimated ranges.'}</p>
      <div className="world-profile-columns">{measurements.map(({title,rows})=><section key={title}><h3>{title}</h3><dl className="world-measurement-grid">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>)}</div>
    </details>
    <details className="world-profile-measurements"><summary>Court tendencies</summary>{tendencyPanel}</details>
    {scoutingControls}</>}
  </article>;
}
