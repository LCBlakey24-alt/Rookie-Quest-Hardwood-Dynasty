import { CalendarDays } from 'lucide-react';
import type { buildClubCalendar } from '../game/clubCalendar';

type Calendar = ReturnType<typeof buildClubCalendar>;

function CalendarDaysList({ days }: Pick<Calendar, 'days'>) {
  return <ol className="gm-calendar-days" aria-label="Today and the next six days">
    {days.map(({ weekday, today, kind, label }) => (
      <li key={weekday} aria-current={today ? 'date' : undefined} data-kind={kind}>
        <strong><abbr title={weekday}>{weekday.slice(0, 3)}</abbr>{today && <small>Today</small>}</strong>
        <span>{label}</span>
      </li>
    ))}
  </ol>;
}

export function ClubCalendar({ calendar, openSchedule, compact }: { calendar: Calendar; openSchedule?: () => void; compact?: boolean }) {
  const { season, position, days, note } = calendar;
  const header = <><CalendarDays size={17} aria-hidden="true" /><strong>Season {season} · {position}</strong></>;
  if (compact) return <details className="gm-calendar gm-calendar-compact">
    <summary className="gm-calendar-header">{header}<span className="gm-calendar-note">{days[0]?.label}</span><span className="gm-calendar-expand">Calendar</span></summary>
    <CalendarDaysList days={days} />
  </details>;
  return <section className={`gm-calendar gm-calendar-strip${days.length ? ' gm-calendar-has-days' : ''}`} aria-label="Club calendar">
    <div className="gm-calendar-header">
      {header}
      {openSchedule && <button type="button" className="gm-calendar-open" onClick={openSchedule}>Full schedule</button>}
    </div>
    {days.length > 0 && <CalendarDaysList days={days} />}
    {note && <span className="gm-calendar-note">{note}</span>}
  </section>;
}
