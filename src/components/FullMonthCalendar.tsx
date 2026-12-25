import { GameReportButton } from './GameReportButton';
import { useEffect, useRef, useState } from 'react';
import type { Fixture, Nation, Team } from '../types/basketball';
import type { SimulatedGameResult } from '../game/simulateGame';
import { fixtureDate, fixtureIsoDate } from '../game/fixtureCalendar';
import { gameDateMonth, gameMonthCells, gameMonthLabel, seasonMonthBounds } from '../game/monthCalendar';
import { calendarPurposeKinds, calendarPurposeLegend, fixtureCalendarPurposes, type CalendarPurpose } from '../game/calendarEventPurpose';
import { themesOnDate, themeNights } from '../game/themeNights';
import '../styles/full-month-calendar.css';

export type DatedCalendarEvent = { id:string; day:number; title:string; purposes:CalendarPurpose[]; detail?:string; result?:SimulatedGameResult; fixtureId?:string; destination?:'argentineCup' };
type Props = {
  fixtures:readonly Fixture[]; teams:readonly Team[]; nextFixture?:Fixture; selectedTeamId:string; nation?:Nation;
  dateFor:(round:number)=>number|undefined; resultFor:(fixture:Fixture)=>SimulatedGameResult|undefined; today?:number;
  additionalEvents?:readonly DatedCalendarEvent[]; activitiesForDay?:(date:number)=>readonly DatedCalendarEvent[];
  undatedNotes?:readonly string[]; onOpenArgentineCup?:()=>void; onPlanTraining?:(day:number)=>void; onPlanFixture?:(id:string)=>void; onClose:()=>void;
};
export function FullMonthCalendar({ fixtures, teams, nextFixture, selectedTeamId, nation, dateFor, resultFor, today,
  additionalEvents=[], activitiesForDay, undatedNotes=[], onOpenArgentineCup, onPlanTraining, onPlanFixture, onClose }:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal();},[]);
  const [monthOverride,setMonth]=useState<number>();
  const [dayOverride,setDay]=useState<number>();
  const [eventOverride,setEvent]=useState<string>();
  const clubNames=new Map(teams.map(team=>[team.id,team.name]));
  const games=new Map<number,DatedCalendarEvent[]>();
  const add=(event:DatedCalendarEvent)=>{
    if(!Number.isSafeInteger(event.day))return;
    const entries=games.get(event.day)??[];
    if(!entries.some(entry=>entry.id===event.id))entries.push(event);
    games.set(event.day,entries);
  };
  for(const fixture of fixtures){
    const day=dateFor(fixture.round);
    if(day===undefined)continue;
    const result=resultFor(fixture);
    const own=fixture.homeTeamId===selectedTeamId||fixture.awayTeamId===selectedTeamId;
    add({id:fixture.id,day,title:`${clubNames.get(fixture.homeTeamId)??fixture.homeTeamId} vs ${clubNames.get(fixture.awayTeamId)??fixture.awayTeamId}`,
      purposes:fixtureCalendarPurposes(fixture,'league'),detail:result?`${result.homeScore}–${result.awayScore} Final`:'Scheduled',
      ...(result?{result}:own?{fixtureId:fixture.id}:{})});
  }
  additionalEvents.forEach(add);
  const dates=[...games.keys()].sort((a,b)=>a-b);
  const nextDay=nextFixture?dateFor(nextFixture.round):undefined;
  const anchor=today??nextDay??dates.at(-1);
  const bounds=anchor===undefined?null:seasonMonthBounds(Math.min(dates[0]??anchor,anchor),dates.at(-1)??anchor);
  const startingMonth=anchor===undefined?undefined:gameDateMonth(anchor);
  const month=monthOverride??startingMonth;
  const cells=month===undefined?[]:gameMonthCells(month);
  const monthDates=dates.filter(day=>gameDateMonth(day)===month);
  const selected=dayOverride!==undefined&&gameDateMonth(dayOverride)===month?dayOverride
    : nextDay!==undefined&&gameDateMonth(nextDay)===month?nextDay
    : monthDates[0]??(today!==undefined&&gameDateMonth(today)===month?today:cells.find(c=>c.inMonth)?.day);
  const eventsOnDay=(day:number):DatedCalendarEvent[]=>{
    const events=[...(games.get(day)??[]),...(activitiesForDay?.(day)??[])];
    if(nation)for(const theme of themesOnDate(nation,day))events.push({id:'holiday-'+theme,day,
      title:themeNights[theme].name.replace(/ night(?: \(.*\))?$/,''),purposes:[{kind:'holiday',label:'Local observance'}],
      detail:'Observance only; a themed club event is not automatically booked.'});
    return events;
  };
  const selectedEvents=selected===undefined?[]:eventsOnDay(selected);
  const selectedIndex=Math.max(0,selectedEvents.findIndex(event=>event.id===eventOverride));
  const picked=selectedEvents[selectedIndex];
  const selectMonth=(value:number)=>{if(!bounds)return;setDay(undefined);setEvent(undefined);setMonth(Math.max(bounds.first,Math.min(value,bounds.last)));};
  return <dialog ref={dialog} className="season-calendar-dialog full-month-calendar" aria-label="Season calendar" onClose={onClose}>
    <header className="panel-header full-month-toolbar">
      <button className="secondary-action" onClick={()=>month!==undefined&&selectMonth(month-1)} disabled={!bounds||month===undefined||month<=bounds.first}>Previous month</button>
      <h3 aria-live="polite">{month===undefined?'Season calendar':gameMonthLabel(month)}</h3>
      <button className="secondary-action" onClick={()=>month!==undefined&&selectMonth(month+1)} disabled={!bounds||month===undefined||month>=bounds.last}>Next month</button>
      <button className="secondary-action" onClick={()=>startingMonth!==undefined&&selectMonth(startingMonth)} disabled={startingMonth===undefined}>Current month</button>
      <button className="secondary-action calendar-close" onClick={()=>dialog.current?.close()}>Close calendar</button>
    </header>
    <div className="calendar-purpose-legend" aria-label="Calendar legend">
      {Object.entries(calendarPurposeLegend).map(([kind,p])=><span data-purpose={kind} key={kind}><b>{p.mark}</b> {p.name}</span>)}
    </div>
    <div className="calendar-purpose-body">
      <div className="full-month-grid" aria-label="Calendar dates">
        {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(day=><abbr key={day} className="full-month-weekday" title={day}>{day.slice(0,3)}</abbr>)}
        {cells.map(cell=>{
          if(!cell.inMonth)return <span className="full-month-void" key={cell.day} aria-hidden="true"/>;
          const events=eventsOnDay(cell.day);
          const kinds=calendarPurposeKinds(events.flatMap(event=>event.purposes));
          const fixture=events.some(event=>event.purposes.some(p=>['league','cup','playoff'].includes(p.kind)));
          return <button key={cell.day} type="button" className="full-month-cell" data-fixture={fixture} data-selected={cell.day===selected}
            aria-label={fixtureDate(cell.day,true)+' · '+(events.length?events.length+(events.length===1?' event: ':' events: ')+kinds.map(kind=>calendarPurposeLegend[kind].name).join(', '):'No scheduled events')}
            aria-current={cell.day===today?'date':undefined} aria-pressed={cell.day===selected} onClick={()=>{setDay(cell.day);setEvent(undefined);}}>
            <time dateTime={fixtureIsoDate(cell.day)}>{cell.number}</time>
            <span className="calendar-purpose-markers">{kinds.map(kind=><b key={kind} data-purpose={kind} title={calendarPurposeLegend[kind].label}>{calendarPurposeLegend[kind].mark}</b>)}</span>
            {events.length>1&&<small className="calendar-event-count">{events.length}</small>}
          </button>;
        })}
      </div>
      <aside className="full-month-fixtures" aria-label="Selected date fixtures">
        <h4 aria-live="polite">{selected===undefined?'Selected date':fixtureDate(selected,true)}</h4>
        {picked?<><div className="calendar-event-page" aria-live="polite">
          <div className="calendar-purpose-tags">{picked.purposes.map(p=><span data-purpose={p.kind} key={p.kind+':'+p.label}>{p.label}</span>)}</div>
          <strong>{picked.title}</strong>{picked.detail&&<p>{picked.detail}</p>}
          {picked.result&&<GameReportButton game={picked.result} teams={teams}/>}
          {picked.destination==='argentineCup'&&onOpenArgentineCup&&<button type="button" className="secondary-action" onClick={onOpenArgentineCup}>Open Argentine Cup</button>}
          {picked.fixtureId&&onPlanFixture&&<button type="button" className="secondary-action" onClick={()=>onPlanFixture(picked.fixtureId!)}>Plan workload</button>}
        </div>{selectedEvents.length>1&&<div className="calendar-event-pagination">
          <button type="button" className="secondary-action" disabled={selectedIndex===0} onClick={()=>setEvent(selectedEvents[selectedIndex-1].id)}>Previous event</button>
          <span>{selectedIndex+1}/{selectedEvents.length}</span>
          <button type="button" className="secondary-action" disabled={selectedIndex===selectedEvents.length-1} onClick={()=>setEvent(selectedEvents[selectedIndex+1].id)}>Next event</button>
        </div>}</>:<p className="muted">No scheduled events on this date.</p>}
        {selected!==undefined&&onPlanTraining&&<button type="button" className="secondary-action" onClick={()=>onPlanTraining(selected)}>Open training for this date</button>}
        {undatedNotes.length>0&&<div className="calendar-undated"><strong>Date not confirmed</strong><p>{undatedNotes.join(' · ')}</p></div>}
      </aside>
    </div>
  </dialog>;
}
