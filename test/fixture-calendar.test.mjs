import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { leagueKeys, fixturesForLeague, competitions } = await server.ssrLoadModule('/src/data/competitions.ts');
const { scheduledRoundDay, fixtureIsoDate, fixtureDate, restBetweenFixtures } = await server.ssrLoadModule('/src/game/fixtureCalendar.ts');
const { buildClubCalendar } = await server.ssrLoadModule('/src/game/clubCalendar.ts');
const { defaultRoutine } = await server.ssrLoadModule('/src/game/managerRoutine.ts');

test('each competition dates every regular-season fixture without assigning a club two games on one day', () => {
  for (const league of leagueKeys) {
    for (const season of [1, 2, 40]) {
      const schedule = fixturesForLeague(league, season);
      let lastRound = 0;
      let lastDate = 0;
      const occupied = new Set();
      for (const { round, homeTeamId, awayTeamId } of schedule) {
        const day = scheduledRoundDay(league, season, round);
        assert.ok(day, `${league} ${season} round ${round} must have a date`);
        if (round !== lastRound) assert.ok(day > lastDate, `${league} dates are chronological`);
        for (const club of [homeTeamId, awayTeamId]) {
          const key = `${day}:${club}`;
          assert.ok(!occupied.has(key), `${league} double-booked ${club}`);
          occupied.add(key);
        }
        lastDate = day;
        lastRound = round;
      }
      assert.ok(lastDate < scheduledRoundDay(league, season + 1, 1), `${league} does not overlap seasons`);
    }
  }
});

test('weekly and condensed leagues have different, deterministic turnaround', () => {
  const [a, b, c] = [1, 2, 3].map((round) => scheduledRoundDay('BSBL', 1, round));
  assert.equal(fixtureIsoDate(a), '2026-09-27');
  assert.match(fixtureDate(a, true), /Sun.*27 Sep.*2026/);
  assert.equal(b - a, 7);
  assert.equal(restBetweenFixtures(b, c), '6 clear days');
  assert.equal(fixtureIsoDate(scheduledRoundDay('NABL', 1, 1)), '2026-10-20');
  assert.equal(restBetweenFixtures(scheduledRoundDay('NABL', 1, 2), scheduledRoundDay('NABL', 1, 3)), 'Back-to-back');
  assert.equal(restBetweenFixtures(scheduledRoundDay('JPL', 1, 2), scheduledRoundDay('JPL', 1, 3)), '5 clear days');
  assert.equal(scheduledRoundDay('JPL', 1, 0), undefined);
  assert.equal(restBetweenFixtures(undefined, a), undefined);
});

test('GB practice labels follow real calendar weekdays while condensed prep is not seven actual days', () => {
  const inputFor = (league) => {
    const clubs = competitions[league].teams;
    const team = clubs[0];
    const clubSchedule = fixturesForLeague(league, 1).filter((f) => [f.homeTeamId, f.awayTeamId].includes(team.id));
    const [previousFixture, fixture, followingFixture] = clubSchedule;
    return { season: 1, league, phase: 'Regular Season', routine: defaultRoutine, trainingFocus: 'Balanced',
      team, clubs, fixture, previousFixture, followingFixture };
  };
  const weekly = buildClubCalendar(inputFor('BSBL'));
  assert.equal(fixtureIsoDate(weekly.days[1].date), '2026-09-29');
  assert.equal(weekly.days[1].label, 'Balanced practice');
  assert.equal(weekly.days[6].date, weekly.matchDate);
  assert.equal(weekly.rest, '6 clear days');
  const asia = inputFor('JPL');
  const condensed = buildClubCalendar({ ...asia, mode: 'fixture' });
  assert.equal(condensed.days[1].date, undefined);
  assert.equal(condensed.days[6].date, condensed.matchDate);
  assert.equal(condensed.matchDate, scheduledRoundDay('JPL', 1, asia.fixture.round));
  const playoffs = buildClubCalendar({ ...asia, phase: 'Playoffs', mode: 'fixture' });
  assert.equal(playoffs.matchDate, undefined);
  assert.ok(playoffs.days.every((entry) => entry.date === undefined));
});
