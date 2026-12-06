import { shotZones, type ShotZone } from './playerSkills';
import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';

type Pair = [made: number, attempted: number];
type Side = 'home' | 'away';
type Totals = {
  zones: Record<ShotZone, Pair>;
  two: Pair;
  three: Pair;
  inside: Pair;
  free: Pair;
  turnovers: number;
  chances: number;
  offensiveRebounds: number;
  defensiveRebounds: number;
};

const empty = (): Pair => [0, 0];
const combine = (...pairs: Pair[]): Pair => pairs.reduce<Pair>((a, b) => [a[0] + b[0], a[1] + b[1]], empty());

function teamTotals(rows: PlayerBoxScore[] | undefined, score: number): Totals | null {
  if (!rows?.length || rows.some((row) => !row.shooting || !row.shooting.zones || !Array.isArray(row.shooting.ft))) return null;
  const zones = Object.fromEntries(shotZones.map((zone) => [zone, empty()])) as Totals['zones'];
  let free = empty();
  let turnovers = 0, chances = 0, offensiveRebounds = 0, defensiveRebounds = 0;
  const valid = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0;
  const validPair = (pair: Pair) => Array.isArray(pair) && pair.length === 2 && pair.every(valid) && pair[0] <= pair[1];
  for (const { shooting, rebounds, points } of rows) {
    if (!shooting || !validPair(shooting.ft) || !shotZones.every((zone) => validPair(shooting.zones[zone]))
      || ![shooting.turnovers, shooting.used, shooting.oreb, rebounds, points].every(valid)
      || shooting.turnovers > shooting.used || shooting.oreb > rebounds) return null;
    const fieldPoints = shotZones.reduce((sum, zone) => sum + shooting.zones[zone][0] * (zone === 'corner' || zone === 'above' ? 3 : 2), 0);
    if (fieldPoints + shooting.ft[0] !== points) return null;

    for (const zone of shotZones) zones[zone] = combine(zones[zone], shooting.zones[zone]);
    free = combine(free, shooting.ft);
    turnovers += shooting.turnovers;
    chances += shooting.used;
    offensiveRebounds += shooting.oreb;
    defensiveRebounds += rebounds - shooting.oreb;
  }
  const inside = combine(zones.rim, zones.paint);
  const two = combine(inside, zones.mid);
  const three = combine(zones.corner, zones.above);
  if (two[0] * 2 + three[0] * 3 + free[0] !== score) return null;
  return { zones, two, three, inside, free, turnovers, chances, offensiveRebounds, defensiveRebounds };
}

export function describePeriodSwing(game: SimulatedGameResult, side: Side) {
  if (!game.firstHalf || !game.secondHalf) return null;
  const first = game.firstHalf;
  const second = game.secondHalf;
  const ot = game.overtime;
  if (first.homeScore + second.homeScore + (ot?.homeScore ?? 0) !== game.homeScore ||
      first.awayScore + second.awayScore + (ot?.awayScore ?? 0) !== game.awayScore) return null;
  const [firstFor, firstAgainst, secondFor, secondAgainst] = side === 'home'
    ? [first.homeScore, first.awayScore, second.homeScore, second.awayScore]
    : [first.awayScore, first.homeScore, second.awayScore, second.homeScore];
  const firstDiff = firstFor - firstAgainst;
  const secondDiff = secondFor - secondAgainst;
  const start = firstDiff > 0 ? 'Led' : firstDiff < 0 ? 'Trailed' : 'Level';
  const since = secondDiff > 0 ? 'won' : secondDiff < 0 ? 'lost' : 'drew';
  return `${start} ${firstFor}–${firstAgainst} at half-time, then ${since} the second half ${secondFor}–${secondAgainst}.${ot ? ' The game was decided in overtime.' : ''}`;
}

type Adjustment = { title: string; reason: string; test: string; link: boolean };
const rate = (count: number, opportunities: number) => opportunities ? count / opportunities : 0;

function nextAdjustment(us: Totals, them: Totals): Adjustment {
  if (us.chances >= 20 && them.chances >= 20 && us.turnovers - them.turnovers >= 4
    && rate(us.turnovers, us.chances) - rate(them.turnovers, them.chances) >= 0.045) {
    return {
      title: 'Try a steadier Lead Creator',
      reason: `Your team lost the ball ${us.turnovers} times in ${us.chances} handling chances, compared with ${them.turnovers} in ${them.chances}.`,
      test: 'In Tactics, try a Lead Creator with better Ball Handling who is actually in the rotation. Compare turnovers per handling chance next game.',
      link: true,
    };
  }
  const theirBoardChances = them.offensiveRebounds + us.defensiveRebounds;
  const ourBoardChances = us.offensiveRebounds + them.defensiveRebounds;
  if (theirBoardChances >= 16 && ourBoardChances >= 16 && them.offensiveRebounds - us.offensiveRebounds >= 4
    && rate(them.offensiveRebounds, theirBoardChances) - rate(us.offensiveRebounds, ourBoardChances) >= 0.1) {
    return {
      title: 'Give a stronger defensive rebounder more minutes',
      reason: `They recovered ${them.offensiveRebounds}/${theirBoardChances} available rebounds at their attacking end. You recovered ${us.offensiveRebounds}/${ourBoardChances} at yours.`,
      test: 'Check Defensive Rebounding in Tactics, then compare the opponent’s offensive rebound rate after the change.',
      link: true,
    };
  }
  if (us.three[1] >= 10 && them.three[1] >= 12 && them.three[0] - us.three[0] >= 3
    && rate(...them.three) - rate(...us.three) >= 0.12) {
    return {
      title: 'Try more minutes for a perimeter defender',
      reason: `They went ${them.three.join('/')} from three; you went ${us.three.join('/')}. That gap matters, but one game cannot tell you whether it was defence or hot shooting.`,
      test: 'Compare Perimeter Defence in Tactics. Try one rotation change and watch opponents’ three-point attempts and accuracy over the next few games.',
      link: true,
    };
  }
  if (us.inside[1] >= 14 && them.inside[1] >= 16 && them.inside[0] - us.inside[0] >= 4
    && rate(...them.inside) - rate(...us.inside) >= 0.12) {
    return {
      title: 'Test a stronger rim protector',
      reason: `They made ${them.inside.join('/')} in the paint (including at the rim), compared with your ${us.inside.join('/')}.`,
      test: 'Check Rim Protection in Tactics and consider a minutes change. Track opponent paint efficiency over a few matches before making it permanent.',
      link: true,
    };
  }
  return {
    title: 'Look for a pattern before changing the plan',
    reason: 'This game alone doesn’t flag a clear handling, rebounding or defensive problem at the current thresholds.',
    test: 'Pick one measure in this report and compare it after the next game, rather than changing several settings at once.',
    link: false,
  };
}

export function analyseMatch(game: SimulatedGameResult, selectedTeamId: string) {
  const managed = [game.homeTeamId, game.awayTeamId].includes(selectedTeamId);
  const side: Side = managed ? game.homeTeamId === selectedTeamId ? 'home' : 'away'
    : game.winnerTeamId === game.homeTeamId ? 'home' : 'away';
  const teamId = side === 'home' ? game.homeTeamId : game.awayTeamId;
  const oppositionId = side === 'home' ? game.awayTeamId : game.homeTeamId;
  const margin = side === 'home' ? game.homeScore - game.awayScore : game.awayScore - game.homeScore;
  const period = describePeriodSwing(game, side);
  const base = { managed, teamId, oppositionId, margin, period };
  const home = teamTotals(game.homeBoxScore, game.homeScore);
  const away = teamTotals(game.awayBoxScore, game.awayScore);
  if (!home || !away) return { ...base, details: null, next: null };
  const [us, them] = side === 'home' ? [home, away] : [away, home];
  const scoring = ([
    ['Two-pointers', us.two, them.two, 2],
    ['Three-pointers', us.three, them.three, 3],
    ['Free throws', us.free, them.free, 1],
  ] as const).map(([label, ourShots, theirShots, value]) => ({
    label, ourShots, theirShots, ourPoints: ourShots[0] * value, theirPoints: theirShots[0] * value,
    margin: (ourShots[0] - theirShots[0]) * value,
  }));
  const direction = margin >= 0 ? 1 : -1;
  const sources = scoring.filter((row) => row.margin * direction > 0).sort((a, b) => Math.abs(b.margin) - Math.abs(a.margin));
  const leading = margin ? sources[0] ?? null : null;
  return { ...base, details: { us, them, scoring, leading }, next: managed ? nextAdjustment(us, them) : null };
}
