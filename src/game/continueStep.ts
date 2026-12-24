/** What the persistent Continue button does next. One rule for every page, so the career
 *  always moves forward from the same corner, with a mouse, a keyboard (Space) or a pad (Y). */
export type ContinueKind = 'advance' | 'meeting' | 'match-day' | 'playoff-game' | 'finish-league' | 'playoffs' | 'summary' | 'demo-report';

export type ContinueState = {
  /** Sacked or between jobs: the job centre has its own choices. */
  outOfWork: boolean;
  /** A live or half-time match is open; its own screen owns the main action. */
  matchPending: boolean;
  /** The managed club has a regular-season fixture to prepare for. */
  hasFixture: boolean;
  /** The managed club has a playoff game to prepare for. */
  hasPlayoffFixture: boolean;
  /** The preparation days are used up: the next fixture is today. */
  matchDay: boolean;
  /** A board meeting or governor briefing the GM booked is due in the current slot. */
  meetingDue: boolean;
  /** League fixtures still unplayed (any clubs). */
  regularGamesLeft: number;
  /** The final has been played. */
  championDecided: boolean;
  /** This is the demo and its last game has been played. */
  demoOver?: boolean;
  /** The page on screen, so the button never sends you to the page you are on. */
  view: string;
};

export function nextContinueStep(state: ContinueState): ContinueKind | null {
  if (state.outOfWork || state.matchPending) return null;
  if (state.demoOver) return state.view === 'Dashboard' ? null : 'demo-report';
  if (state.hasFixture || state.hasPlayoffFixture) {
    // Never advance past a booked meeting: Continue opens it, and the meeting's own page owns the decision.
    if (!state.matchDay) return !state.meetingDue ? 'advance' : state.view === 'Board & Finance' ? null : 'meeting';
    if (state.hasFixture) return 'match-day';
    return state.view === 'Playoffs' ? null : 'playoff-game';
  }
  if (state.championDecided) return state.view === 'Summary' ? null : 'summary';
  if (state.regularGamesLeft > 0) return 'finish-league';
  return state.view === 'Playoffs' ? null : 'playoffs';
}
