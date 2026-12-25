import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import { fixtureDate, fixtureIsoDate } from '../game/fixtureCalendar';
import { calendarPurposeLegend } from '../game/calendarEventPurpose';
import type { buildClubCalendar } from '../game/clubCalendar';

type Calendar = ReturnType<typeof buildClubCalendar>;

function CalendarDaysList({ days, mode }: Pick<Calendar, 'days' | 'mode'>) {
  return <ol className="gm-calendar-days" tabIndex={0} aria-label={mode === 'fixture' ? 'Current and upcoming fixture slots' : 'Today and the next six days'}>
    {days.map(({ weekday, shortLabel, today, kind, label, date, meeting, meetingTitle, holidays, purposes }, index) => (
      <li key={index} aria-current={today ? (mode === 'fixture' ? 'step' : 'date') : undefined} data-kind={kind}
        title={`${weekday}: ${label}${purposes.length ? ' · '+purposes.map(p=>p.label).join(' + ') : ''}${meeting ? ` · ${meetingTitle ?? 'Board'}: ${meeting}` : ''}${holidays.length ? ' · '+holidays.map(event=>event.name).join(', ') : ''}`}>
        <strong>{date === undefined ? <abbr title={weekday}>{shortLabel}</abbr>
          : <time dateTime={fixtureIsoDate(date)}>{fixtureDate(date)}</time>}{today && <small>{mode === 'fixture' ? 'Now' : 'Today'}</small>}</strong>
        <span>{label}{purposes.length > 0 && <small className="gm-calendar-purpose" title={purposes.map(p=>p.label).join(' + ')}> · {purposes.map(p=>calendarPurposeLegend[p.kind].name).join(' + ')}</small>}</span>
        {holidays.length > 0 && <span className="gm-calendar-holiday" style={{ color: holidays[0].accent }} title={holidays.map(event=>event.name).join(', ')}>✦ {holidays.map(event=>event.name).join(' / ')}</span>}
        {meeting && <span className="gm-calendar-meeting">{meetingTitle ?? 'Board'}: {meeting}</span>}
      </li>
    ))}
  </ol>;
}

type ClubCalendarProps = {
  calendar: Calendar;
  openSchedule?: () => void;
  openStaff?: () => void;
  currentShortcut?: 'schedule' | 'staff';
  compact?: boolean;
  /** Inner pages: each day on one line so the strip takes less of the screen. */
  condensed?: boolean;
  /** The career's Continue control, at the end of the bar. */
  action?: ReactNode;
};

export function ClubCalendar({ calendar, openSchedule, openStaff, currentShortcut, compact, condensed, action }: ClubCalendarProps) {
  const strip = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const calendarElement = strip.current;
    const content = calendarElement?.closest<HTMLElement>('.content-area');
    if (!calendarElement || !content) return;
    const measure = () => content.style.setProperty('--gm-calendar-height', `${calendarElement.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(calendarElement);
    return () => {
      observer.disconnect();
      content.style.removeProperty('--gm-calendar-height');
    };
  }, [compact]);
  const { season, position, days, note, mode, matchDate, rest, beforeNext, staffDeadlineCount, holidayHint } = calendar;
  const header = <><CalendarDays size={17} aria-hidden="true" /><strong>Season {season} · {position}</strong></>;
  const match = matchDate !== undefined && <span className="gm-calendar-fixture-date">
    Next game <time dateTime={fixtureIsoDate(matchDate)}>{fixtureDate(matchDate, true)}</time>
    {rest === 'Back-to-back' ? ' · Back-to-back' : beforeNext === 'Back-to-back' ? ' · Next game the following day' : ''}
  </span>;
  const holiday = holidayHint && <span className="gm-calendar-holiday" style={{ color: holidayHint.accent }} title={holidayHint.name}>✦ {holidayHint.name} · <time dateTime={fixtureIsoDate(holidayHint.date)}>{fixtureDate(holidayHint.date)}</time></span>;
  const staffDeadline = staffDeadlineCount > 0 && <span className="gm-calendar-note gm-calendar-deadline">
    Season end: {staffDeadlineCount} staff {staffDeadlineCount === 1 ? 'deal ends' : 'deals end'}
    {openStaff && <button type="button" className="gm-calendar-review" aria-current={currentShortcut === 'staff' ? 'page' : undefined} onClick={openStaff}>Review staff deals</button>}
  </span>;
  if (compact) return <details className="gm-calendar gm-calendar-compact">
    <summary className="gm-calendar-header">{header}{match}{holiday}<span className="gm-calendar-note">{days[0]?.meeting ? `${days[0].meetingTitle ?? 'Board'}: ${days[0].meeting}` : days[0]?.label}</span><span className="gm-calendar-expand">Calendar</span></summary>
    <CalendarDaysList days={days} mode={mode} />
    {staffDeadline}
  </details>;
  return <section ref={strip} className={`gm-calendar gm-calendar-strip${days.length ? ' gm-calendar-has-days' : ''}`} aria-label="Club calendar"
    data-condensed={condensed || undefined}>
    <div className="gm-calendar-header">
      {header}
      {match}
      {holiday}
      {openSchedule && <button type="button" className="gm-calendar-open" aria-current={currentShortcut === 'schedule' ? 'page' : undefined} onClick={openSchedule}>Full schedule</button>}
    </div>
    {days.length > 0 && <CalendarDaysList days={days} mode={mode} />}
    {action}
    {(staffDeadline || note) && <div className="gm-calendar-notes">
      {staffDeadline}
      {note && <span className="gm-calendar-note">{note}</span>}
    </div>}
  </section>;
}
