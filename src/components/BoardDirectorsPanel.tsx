import { useState } from 'react';
import { boardRelationshipEffect, directorFor, directorOffice, meetingAgendas, type DirectorOffice, type DirectorRole, type DirectorSlot,
  type MeetingAction, type MeetingAgenda, type directorMeetingEvidence } from '../game/boardDirectors';
import { fixtureDate } from '../game/fixtureCalendar';
import { PRACTICE_SLOTS } from '../game/managerRoutine';

/** `slots` are the dated meeting slots before the next game. `weekly` is Britain's one-game week, where a slot is a weekday. */
type Props = { clubId: string; office?: DirectorOffice; season: number; day: number; fixtureId?: string; slots: DirectorSlot[]; weekly: boolean;
  busy: boolean; trainingLead: string; detailed: boolean; evidence: ReturnType<typeof directorMeetingEvidence>;
  book: (role: DirectorRole, day: number) => void; resolve: (action: MeetingAction, agenda?: MeetingAgenda) => void };
const roles = ['finance','development'] as const;
const signed = (n: number) => n > 0 ? '+'+n : String(n);

export function BoardDirectorsPanel({clubId, office: value, season, day, fixtureId, slots, weekly, busy, trainingLead, detailed, evidence, book, resolve}: Props) {
  const [agenda,setAgenda] = useState<MeetingAgenda|''>('');
  const office = directorOffice(value);
  const meeting = office.pending?.season===season ? office.pending : undefined;
  const due = meeting?.fixtureId===fixtureId && meeting?.day===day;
  const last = office.recent.at(-1);
  const slotName = (slot: number) => weekly ? PRACTICE_SLOTS.find(entry => entry.day === slot)?.label ?? '' : `Prep slot ${slot + 1}`;
  const agendaHelp = {
    Payroll: evidence.Payroll ? 'Wages are within the ceiling.' : 'Wages are above the ceiling.',
    Academy: evidence.Academy ? 'An academy graduate played senior league minutes.' : 'No academy graduate has played senior league minutes.',
    Results: evidence.Results ? 'Wins are on pace with the season target.' : 'Not yet on target or fewer than four games played.',
  };
  return <section className="panel" aria-label="Board directors">
    <div className="section-heading"><h3>Board directors</h3><span className="chip">Confidence from relationships: {signed(boardRelationshipEffect(office))}</span></div>
    <p>Each director takes one meeting per season. Trust carries into future seasons, but it does not change formal targets or dismissal rules.</p>
    <div className="box-score-list">
      {roles.map(role => {
        const director=directorFor(clubId,role);
        const met=office.recent.some(row=>row.season===season&&row.role===role&&row.status!=='Cancelled');
        const open=slots.filter(slot => slot.fixtureId===fixtureId && slot.day>=day &&
          !office.recent.some(row=>row.status==='Cancelled'&&row.role===role&&row.season===season&&row.fixtureId===fixtureId&&row.day===slot.day));
        return <article className="box-score-row" aria-label={director.title} key={role}>
          <div><strong>{director.name}</strong><span>{director.title} · {director.personality} · Trust {office.trust[role]}/100</span><span>{director.brief}</span></div>
          <div className="action-row">
            {!meeting && !met && open.map(slot=><button type="button" className="secondary-action" disabled={busy} key={slot.day}
                onClick={()=>{setAgenda('');book(role,slot.day);}}>Book {director.title.toLowerCase()} · {slotName(slot.day)}
                {!weekly && ` · ${fixtureDate(slot.date)}`}</button>)}
            {!meeting && !met && fixtureId && !open.length && <span>No meeting slot left before the next game</span>}
            {met&&<span>Meeting used this season</span>}
          </div>
        </article>;
      })}
    </div>
    {meeting && <article className="panel" aria-label="Scheduled board meeting" data-meeting-due={due ? true : undefined} tabIndex={-1}>
      <h4>{directorFor(clubId,meeting.role).name} · {fixtureDate(meeting.date,true)}{!weekly && ` · ${slotName(meeting.day)}`}</h4>
      <p>{due ? 'Meeting due now.' : 'Meeting confirmed.'} Advancing past it without sending anyone costs trust.</p>
      {due && <>
        <label>Bring evidence on <select value={agenda} data-controller-primary={agenda ? undefined : true}
          onChange={e=>setAgenda(e.target.value as MeetingAgenda|'')}>
          <option value="">Choose an agenda</option>{meetingAgendas.map(item=><option key={item}>{item}</option>)}
        </select></label>
        {agenda&&<p>{agendaHelp[agenda]}</p>}
        <p>{detailed ? 'Your coaches will run the dated sessions as scheduled.' : `${trainingLead} decides this practice’s focus if you attend.`}</p>
        <div className="action-row">
          <button className="primary-action" type="button" disabled={busy||!agenda} data-controller-primary={agenda ? true : undefined}
            onClick={()=>agenda&&resolve('Attend',agenda)}>Attend meeting</button>
          <button className="secondary-action" type="button" disabled={busy} onClick={()=>resolve('Delegate')}>Send club secretary</button>
          <button className="secondary-action" type="button" disabled={busy} onClick={()=>resolve('Advance')}>Skip meeting</button>
        </div>
      </>}
      <button className="secondary-action" type="button" disabled={busy||meeting.fixtureId!==fixtureId||day>meeting.day}
        onClick={()=>resolve('Cancel')}>Cancel meeting</button>
    </article>}
    {last && <p role="status">{directorFor(clubId,last.role).name}: {last.status}. {last.note} Trust {signed(last.change)}.</p>}
    {office.recent.length > 1 && <details><summary>Meeting history</summary><ul>{[...office.recent].reverse().map((row,index)=>
      <li key={row.fixtureId+':'+row.role+':'+row.day+':'+index}>{fixtureDate(row.date,true)} · {directorFor(clubId,row.role).name}
        {' · '}{row.status} · Trust {signed(row.change)}</li>)}</ul></details>}
  </section>;
}
