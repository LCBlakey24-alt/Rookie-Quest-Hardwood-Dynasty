import { useState } from 'react';
import { fixtureDate } from '../game/fixtureCalendar';
import { governorClashesWithPractice, governorFor, governorPriorities, type GovernorAction, type GovernorOffice,
  type GovernorPriority, type GovernorSlot, type GovernorStance, type governorEvidence } from '../game/nablGovernor';

export function GovernorBriefingPanel({clubId, office, season, choices, activeFixtureId, day, busy, detailed, trainingLead, evidence,
  onBook,onResolve}:{
  clubId:string; office:GovernorOffice; season:number; choices:GovernorSlot[]; activeFixtureId?:string; day:number; busy:boolean;
  detailed:boolean; trainingLead:string; evidence:ReturnType<typeof governorEvidence>;
  onBook:(slot:GovernorSlot)=>void; onResolve:(action:GovernorAction, brief?:{stance:GovernorStance;priority:GovernorPriority})=>void;
}) {
  const person=governorFor(clubId);
  const [position,setPosition]=useState<GovernorStance>('Support');
  const [priority,setPriority]=useState<GovernorPriority>(person.priority);
  const [selected,setSelected]=useState('');
  const liveBooking=office.booking?.season===season?office.booking:undefined;
  const due=liveBooking?.fixtureId===activeFixtureId&&liveBooking?.day===day;
  const passed=Boolean(liveBooking && liveBooking.fixtureId===activeFixtureId && day>liveBooking.day);
  const complete=office.last?.season===season&&office.last.status!=='Cancelled';
  const offers=choices.filter(slot=>(!liveBooking||slot.fixtureId!==liveBooking.fixtureId||slot.day!==liveBooking.day)
    && (!(office.last?.season===season&&office.last.status==='Cancelled')||slot.fixtureId!==office.last.fixtureId||slot.day!==office.last.day));
  const key=(slot:GovernorSlot)=>slot.fixtureId+':'+slot.day;
  const target=offers.find(slot=>key(slot)===selected)??offers[0];
  const brief={stance:position,priority};
  return <section className="panel" aria-label="Governor briefing">
    <h3>Governor briefing</h3>
    <p><strong>{person.name}</strong> · {person.personality} · Trust {office.trust}/100</p>
    <p>Preferred evidence: <strong>{person.priority}</strong>. One briefing per season on the equal-weight lottery motion. Only your club’s vote can be influenced.</p>
    {liveBooking&&<article className="panel" aria-label="Booked governor briefing" data-meeting-due={due ? true : undefined} tabIndex={-1}>
      <h4>{fixtureDate(liveBooking.date,true)} · Prep slot {liveBooking.day+1}</h4>
      <p>{due?'Briefing due now.':'Briefing confirmed.'} Moving past the slot without sending anyone costs trust.</p>
      {due&&<>
        <div className="action-row">
          <label>Briefing position <select value={position} onChange={e=>setPosition(e.target.value as GovernorStance)}><option>Support</option><option>Oppose</option></select></label>
          <label>Briefing evidence <select value={priority} onChange={e=>setPriority(e.target.value as GovernorPriority)}>
            {governorPriorities.map(item=><option key={item}>{item}</option>)}</select></label>
        </div>
        <p>{evidence[priority].note} {evidence[priority].ready?'Evidence ready.':'Not enough evidence yet.'}</p>
        <p>{detailed?'Dated training sessions are already staff-led and run as booked.'
          :governorClashesWithPractice(day)?`${trainingLead} decides this practice’s focus if you attend.`:'This slot does not overlap a weekly practice.'}</p>
        <div className="action-row">
          <button type="button" className="primary-action" disabled={busy} data-controller-primary onClick={()=>onResolve('Attend',brief)}>Attend governor briefing</button>
          <button type="button" className="secondary-action" disabled={busy} onClick={()=>onResolve('Delegate',brief)}>Send secretary to briefing</button>
          <button type="button" className="secondary-action" disabled={busy} onClick={()=>onResolve('Advance')}>Skip briefing</button>
        </div>
      </>}
      <button type="button" className="secondary-action" disabled={busy||passed} onClick={()=>onResolve('Cancel')}>Cancel governor briefing</button>
    </article>}
    {!complete&&!due&&!passed&&target&&<div className="action-row">
      <label>Governor appointment <select value={key(target)} onChange={e=>setSelected(e.target.value)}>
        {offers.map(slot=><option key={key(slot)} value={key(slot)}>{fixtureDate(slot.date,true)} · Prep slot {slot.day+1}</option>)}
      </select></label>
      <button type="button" className="secondary-action" disabled={busy} onClick={()=>onBook(target)}>{liveBooking?'Reschedule governor briefing':'Book governor briefing'}</button>
    </div>}
    {!liveBooking&&!complete&&!target&&<p>No clear date available before the next two games. Appointments don’t use match days.</p>}
    {office.last&&<p role="status">Season {office.last.season}: {office.last.status}. {office.last.note} Trust {office.last.change>0?'+':''}{office.last.change}.
      {' '}{office.last.brief&&`Briefed: ${office.last.brief.stance}.`}</p>}
    {office.last?.season===season&&office.last.brief&&<p className="muted">Send the same recommendation after the Finals for any evidence from this briefing to count.</p>}
  </section>;
}
