import { useState } from 'react';
import { nextCareerMonth, parseCareerDate } from '../game/calendarAdvance';
import { fixtureDate, fixtureIsoDate } from '../game/fixtureCalendar';

export function CalendarAdvance({ today, latest, busy, offseason, notice, arenaOpening, onAdvance }: {
  today: number; latest: number; busy: boolean; offseason: boolean; notice: string | null; arenaOpening?: number; onAdvance: (day: number) => void;
}) {
  const [picked, setPicked] = useState('');
  const date = parseCareerDate(picked);
  const hasDays = today < latest;
  const allowed = date !== undefined && date > today && date <= latest && !busy;
  return <details className="panel" open={notice ? true : undefined}>
    <summary>Advance calendar</summary>
    <p>Today: <strong>{fixtureDate(today, true)}</strong>. {hasDays && <>Advance up to {fixtureDate(latest, true)}.</>}</p>
    <p className="muted">{offseason
      ? 'Runs scheduled offseason training before the chosen date. Starting a new season is a separate decision.'
      : 'Quick-simulates games before the chosen date. Stops for board meetings or governor briefings. Playoffs are separate.'}</p>
    {!hasDays ? <p>No further date is available in this phase.</p> : <div className="option-row">
      <button type="button" className="secondary-action" disabled={busy} onClick={() => onAdvance(Math.min(latest, today + 7))}>Advance one week</button>
      <button type="button" className="secondary-action" disabled={busy} onClick={() => onAdvance(Math.min(latest, nextCareerMonth(today)))}>Advance one month</button>
      {arenaOpening !== undefined && arenaOpening > today && arenaOpening <= latest && <button type="button" className="secondary-action" disabled={busy}
        onClick={() => onAdvance(arenaOpening)}>Advance to arena opening</button>}
      <label>Advance to <input type="date" value={picked} onChange={event => setPicked(event.target.value)}
        min={fixtureIsoDate(today + 1)} max={fixtureIsoDate(latest)} disabled={busy} /></label>
      <button type="button" className="secondary-action" disabled={!allowed} onClick={() => { if (allowed) onAdvance(date); }}>Advance to date</button>
    </div>}
    {notice && <p role="status">{notice}</p>}
  </details>;
}
