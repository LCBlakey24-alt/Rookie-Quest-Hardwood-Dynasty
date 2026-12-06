import type { TrainingFocus } from '../components/TrainingScreen';
import type { Fixture, Team } from '../types/basketball';
import { beginNextWeek, FOCUS_LABELS, MATCH_DAY, PRACTICE_SLOTS, resolveTraining, WEEK_DAYS, type ManagerRoutine } from './managerRoutine';

type CalendarFixture = Pick<Fixture, 'round' | 'homeTeamId' | 'awayTeamId' | 'neutralVenue'>;
type CalendarInput = {
  season: number;
  phase: 'Regular Season' | 'Playoffs' | 'Offseason';
  routine: ManagerRoutine;
  trainingFocus: TrainingFocus;
  team: Team;
  clubs: Team[];
  fixture?: CalendarFixture;
  followingFixture?: CalendarFixture;
  inProgress?: boolean;
};

export function buildClubCalendar({ season, phase, routine, trainingFocus, team, clubs, fixture, followingFixture, inProgress }: CalendarInput) {
  const currentDay = inProgress ? MATCH_DAY : routine.day;
  const position = fixture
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
      : slot ? `${FOCUS_LABELS[resolveTraining(team, plan, trainingFocus, slot)]} practice` : 'Recovery';
    return { weekday: WEEK_DAYS[day], today: index === 0, kind, label };
  }) : [];
  const note = inProgress ? 'Match in progress' : !fixture
    ? phase === 'Offseason' ? 'New fixtures begin next season' : 'No club fixture confirmed'
    : followingFixture || currentDay === 0 ? null : 'Calendar shown through the confirmed fixture';
  return { season, position, days, note };
}
