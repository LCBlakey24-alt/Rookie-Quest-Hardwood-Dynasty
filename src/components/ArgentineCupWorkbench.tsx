import { useState } from 'react';
import { Trophy } from 'lucide-react';
import { argentineCupDays, argentineCupHonour, argentineCupSchedule, pendingArgentineCupFixtures,
  type ArgentineCupSeason, type ArgentineCupFixture } from '../game/argentineCup';
import { fixtureDate } from '../game/fixtureCalendar';
import type { Team } from '../types/basketball';
import '../styles/argentine-cup.css';

export function ArgentineCupWorkbench({cup,season,clubs,clubId,due,busy,advance,play}:{
  cup?:ArgentineCupSeason;season:number;clubs:readonly Team[];clubId:string;due:boolean;busy:boolean;
  advance:()=>void;play:(f:ArgentineCupFixture,live:boolean)=>void;
}) {
  const [reportId,setReportId]=useState<string>();
  const [side,setSide]=useState<'home'|'away'>('home');
  const [page,setPage]=useState(0);
  const name=(id:string)=>clubs.find(t=>t.id===id)?.name??'Unknown club';
  const dates=argentineCupDays(season);
  const datesText=dates?`${fixtureDate(dates.semifinal)} – ${fixtureDate(dates.final,true)}`:'Date unavailable';
  const fixtures=argentineCupSchedule(cup),pending=pendingArgentineCupFixtures(cup),honour=argentineCupHonour(cup);
  const report=cup?.games.find(g=>g.fixtureId===reportId);
  const rows=report?.box?.[side]??[],capacity=2, pages=Math.max(1, Math.ceil(rows.length/capacity));
  const shown=Math.min(page,pages-1);
  return <section className="panel argentine-cup-workbench" aria-label="Argentine Midseason Cup">
    <header><div><h2>Argentine Midseason Cup</h2><small>Season {season} · {datesText} · Neutral venue</small></div>
      {honour?<span className="cup-honour" role="status"><Trophy aria-hidden="true"/> {honour.clubId===clubId?'Your club won the cup!':name(honour.clubId)+' won the cup'}</span>:
        <span>{due?'Cup window open':cup?'Four clubs qualified':'Awaiting first-half results'}</span>}</header>
    {!cup?<div className="cup-waiting"><p>Top four after 17 league games per club qualify. The field stays frozen even if league positions change.</p>
      <button type="button" onClick={advance} disabled={busy}>Continue toward first-half checkpoint</button></div>:
      <>
        <nav aria-label="Cup sections"><button type="button" aria-pressed={!report} onClick={()=>setReportId(undefined)}>Bracket</button>
          {report&&<button type="button" aria-pressed>Match report</button>}
          {!due&&!honour&&<button type="button" onClick={advance} disabled={busy}>Advance to cup window</button>}</nav>
        {!report?<div className="cup-fixtures">{fixtures.map((fixture,index)=>{
          const game=cup.games.find(g=>g.fixtureId===fixture.id);
          const mine=fixture.homeTeamId===clubId||fixture.awayTeamId===clubId;
          const playable=due&&!busy&&pending[0]?.day===fixture.day&&!game;
          const label=fixture.stage==='Semifinal'?`Semifinal ${index+1}`:'Final';
          return <article key={fixture.id} className="cup-fixture-row">
            <div><b>{label} · {fixtureDate(fixture.day)}</b><small>{name(fixture.homeTeamId)} vs {name(fixture.awayTeamId)}</small></div>
            {game?<><strong>{game.homeScore}–{game.awayScore}</strong><button type="button" onClick={()=>{setReportId(game.fixtureId);setSide('home');setPage(0)}}>Report</button></>:
              mine?<div className="cup-actions"><button type="button" disabled={!playable} onClick={()=>play(fixture,true)}>Coach Live</button>
              <button type="button" disabled={!playable} onClick={()=>play(fixture,false)}>Quick Sim</button></div>:
              <button type="button" disabled={!playable} onClick={()=>play(fixture,false)}>Simulate {label.toLowerCase()}</button>}
          </article>;
        })}{fixtures.length===2&&<small>Final matchup confirmed after both semifinals.</small>}</div>:
        <div className="cup-result">
          <strong>{name(report.homeTeamId)} {report.homeScore}–{report.awayScore} {name(report.awayTeamId)}</strong>
          <nav aria-label="Cup report teams"><button aria-pressed={side==='home'} onClick={()=>{setSide('home');setPage(0)}}>Home</button><button aria-pressed={side==='away'} onClick={()=>{setSide('away');setPage(0)}}>Away</button>
            <button disabled={shown===0} onClick={()=>setPage(shown-1)}>Previous</button><small>{shown+1}/{pages}</small><button disabled={shown+1>=pages} onClick={()=>setPage(shown+1)}>Next</button></nav>
          {rows.length?<table aria-label="Cup box score"><thead><tr><th>Player</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th></tr></thead>
            <tbody>{rows.slice(shown*capacity,(shown+1)*capacity).map(r=><tr key={r.playerId}><th scope="row">{r.playerName}</th><td>{r.minutes}</td><td>{r.points}</td><td>{r.rebounds}</td><td>{r.assists}</td></tr>)}</tbody></table>:<p>No detailed box score was retained for this result.</p>}
        </div>}
        {!report&&<small>Cup games do not count toward the 34 league games or the league championship.</small>}
      </>}
  </section>;
}
