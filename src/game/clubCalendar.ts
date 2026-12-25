import { fixtureCalendarPurposes } from './calendarEventPurpose';
import type { LeagueKey } from '../data/competitions';
import { themesOnDate, themeNights, nextThemeDate } from './themeNights';
import { fixtureDate, scheduledRoundDay, restBetweenFixtures } from './fixtureCalendar';
import type { TrainingFocus } from '../components/TrainingScreen';
import type { Fixture, Team } from '../types/basketball';
import { beginNextWeek, FOCUS_LABELS, MATCH_DAY, PRACTICE_SLOTS, prepDayLabel, resolveTraining, WEEK_DAYS, type CalendarMode, type ManagerRoutine } from './managerRoutine';

type CalendarFixture = Pick<Fixture, 'round' | 'homeTeamId' | 'awayTeamId' | 'neutralVenue' | 'calendarPurpose'> & { id?: string };
type CalendarInput = {
  season: number;
  today?: number;
  league?: LeagueKey;
  phase: 'Regular Season' | 'Playoffs' | 'Offseason';
  routine: ManagerRoutine;
  trainingFocus: TrainingFocus;
  team: Team;
  clubs: Team[];
  fixture?: CalendarFixture;
  followingFixture?: CalendarFixture;
  previousFixture?: Pick<CalendarFixture, 'round'|'id'>;
  dateFor?: (id:string)=>number|undefined;
  cup?:boolean;
  inProgress?: boolean;
  detailed?: boolean;
  meeting?: { fixtureId: string; day: number; name: string; title?: string; date?: number };
  staffDeadlineCount?:number;
  recoveryFixture?: boolean;
  recoveryFollowing?: boolean;
  mode?: CalendarMode;
  /** Existing fictional postseason condition slot; optional so legacy calendars remain unchanged. */
  postseason?: { today: number; fixtureDay?: number };
};

export function buildClubCalendar({ season, today, league, phase, routine, trainingFocus, team, clubs, fixture, followingFixture, previousFixture, inProgress, detailed, meeting, recoveryFixture, recoveryFollowing, staffDeadlineCount=0, mode = 'weekly', postseason, dateFor, cup }: CalendarInput) {
  const dayFor = (entry: Pick<CalendarFixture, 'round'|'id'> | undefined) =>
    league && phase === 'Regular Season' && entry ? (entry.id && dateFor ? dateFor(entry.id) : scheduledRoundDay(league, season, entry.round)) : undefined;
  const datedPostseason = phase === 'Playoffs' && postseason;
  const matchDate = datedPostseason ? datedPostseason.fixtureDay : dayFor(fixture);
  const rest = restBetweenFixtures(dayFor(previousFixture), matchDate);
  const beforeNext = restBetweenFixtures(matchDate, dayFor(followingFixture));
  const currentDay = inProgress ? MATCH_DAY : routine.day;
  const position = datedPostseason ? `Playoffs · ${fixture ? prepDayLabel(currentDay,'fixture')+' · ' : ''}${fixtureDate(datedPostseason.today)}`
    : cup && fixture ? `Argentine Cup · ${prepDayLabel(currentDay,'fixture')}`
    : fixture && mode === 'fixture'
    ? `${phase === 'Playoffs' ? 'Playoffs · ' : ''}Round ${fixture.round} · ${prepDayLabel(currentDay, mode)}`
    : fixture
    ? `${phase === 'Regular Season' ? `Week ${fixture.round}` : 'Playoffs'} · ${WEEK_DAYS[currentDay]}`
    : phase;
  const days = fixture ? Array.from({ length: WEEK_DAYS.length }, (_, index) => {
    const offset = currentDay + index;
    const following = offset >= WEEK_DAYS.length;
    const day = offset % WEEK_DAYS.length;
    const scheduled = following ? followingFixture : fixture;
    const plan = following ? beginNextWeek(routine) : routine;
    const slot = PRACTICE_SLOTS.find((entry) => entry.day === day)?.slot;
    const home = scheduled?.homeTeamId === team.id;
    const opponent = scheduled && clubs.find((club) => club.id === (home ? scheduled.awayTeamId : scheduled.homeTeamId));
    const kind = !scheduled ? 'pending' : day === MATCH_DAY ? 'fixture' : slot ? 'practice' : 'recovery';
    const label = kind === 'pending' ? 'To be confirmed'
      : kind === 'fixture' ? `${home || scheduled?.neutralVenue ? 'vs' : 'at'} ${opponent?.name ?? 'Opponent TBD'}${scheduled?.neutralVenue ? ' · Neutral' : ''}`
      : detailed ? 'See team training calendar'
      : slot ? `${FOCUS_LABELS[(following ? recoveryFollowing : recoveryFixture) ? 'Conditioning' : resolveTraining(team, plan, trainingFocus, slot)]} practice`
      : (following ? beforeNext : rest) === 'Back-to-back' ? 'No passive rest' : 'Recovery';
    const hasMeeting = meeting && scheduled?.id === meeting.fixtureId && day === meeting.day;
    const date = datedPostseason ? index===0 ? datedPostseason.today : !following && day===MATCH_DAY ? datedPostseason.fixtureDay : undefined
      : matchDate === undefined ? undefined : mode === 'weekly'
      ? matchDate - MATCH_DAY + offset : day === MATCH_DAY ? dayFor(scheduled) : hasMeeting ? meeting.date : undefined;
    return {
      date,
      holidays: themesOnDate(team.nation, date).map(event => ({ name: themeNights[event].name.replace(/ night(?: \(.*\))?$/, ''), accent: themeNights[event].accent })),
      weekday: prepDayLabel(day, datedPostseason?'fixture':mode),
      shortLabel: datedPostseason || mode === 'fixture' ? (day === MATCH_DAY ? 'Match' : `Prep ${day + 1}`) : WEEK_DAYS[day].slice(0, 3),
      today: index === 0, kind, label,
      purposes: kind === 'fixture' && scheduled ? fixtureCalendarPurposes(scheduled, phase === 'Playoffs' ? 'playoff' : 'league') : [],
      meeting: hasMeeting ? meeting.name : undefined,
      meetingTitle: meeting?.title,
    };
  }) : [];
  const note = inProgress ? 'Match in progress' : !fixture
    ? phase === 'Offseason' ? 'New fixtures begin next season' : 'No club fixture confirmed'
    : followingFixture || currentDay === 0 ? null : 'Calendar shown through the confirmed fixture';
  const holidayHint = mode === 'fixture' || !days.length ? nextThemeDate(team.nation, today ?? (datedPostseason ? datedPostseason.today : matchDate)) : undefined;
  return { season, position, days, note, mode, matchDate, rest, beforeNext, staffDeadlineCount, holidayHint };
}
