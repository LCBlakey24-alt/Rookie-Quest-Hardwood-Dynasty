import { REPORT_SKILL_CUTOFF, type PostgameLead } from './postgameStaff';
import { livePairRead, playbookRead } from './playbookReport';
import { readShotQuality, shotZones, type ShotZone } from './playerSkills';
import type { PlayerBoxScore, SimulatedGameResult } from './simulateGame';

type Pair = [made: number, attempted: number];
type Side = 'home' | 'away';
type Totals = {
  zones: Record<ShotZone, Pair>;
  two: Pair;
  three: Pair;
  expectedThrees: number | null;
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
  let expectedThrees = 0;
  let hasThreeCoverage = true;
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
    for (const zone of ['corner', 'above'] as const) {
      const quality = readShotQuality(shooting, zone);
      if ((quality?.coveredAttempts ?? 0) !== shooting.zones[zone][1]) hasThreeCoverage = false;
      expectedThrees += quality?.expectedMakes ?? 0;
    }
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
  return { zones, two, three, expectedThrees: hasThreeCoverage && three[1] ? expectedThrees : null, inside, free, turnovers, chances, offensiveRebounds, defensiveRebounds };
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

type Adjustment = { title: string; reason: string; test: string; link: boolean; kind?: 'perimeter' | 'watch' };
function readOpponentShotQuality(them: Totals | undefined) {
  if (!them || them.expectedThrees === null) return null;
  const [made, attempts] = them.three;
  if (attempts < 16) return null;
  const expected = them.expectedThrees;
  const expectedRate = expected / attempts;
  const gap = made - expected;
  const kind = expectedRate >= .45 ? 'strong-looks' :
    expectedRate <= .40 && gap >= 3 && gap / attempts >= .12 ? 'outshot-model' : 'unclear';
  const actualVsExpected = `They made ${made}/${attempts} threes. Based on those attempts, the match model expected ${expected.toFixed(1)} makes (${Math.round(expectedRate * 100)}%).`;
  const reading = kind === 'strong-looks' ? 'The model rated those chances highly. Check if it repeats; one game doesn’t tell you why.' :
    kind === 'outshot-model' ? 'They converted well above that estimate. Watch for a repeat before changing your rotation.' :
      'This game alone doesn’t point to a clear perimeter change.';
  return { kind, text: `${actualVsExpected} ${reading}` };
}

function refinePerimeterAdvice(next: Adjustment | null, quality: ReturnType<typeof readOpponentShotQuality>): Adjustment | null {
  // Keep stronger independent findings (handling, boards or paint).
  if (!next || !quality || !next.kind) return next;
  if (quality.kind === 'strong-looks') return {
    kind: 'perimeter',
    title: 'Test more minutes for a perimeter defender',
    reason: 'The model rated the opponent’s three-point chances highly, even before seeing which shots went in.',
    test: 'In Tactics, try one rotation change. Compare expected three-point accuracy over the next few games.',
    link: true,
  };
  if (quality.kind === 'outshot-model') return {
    kind: 'watch',
    title: 'Watch their shot quality before changing the plan',
    reason: 'They made several more threes than the model expected from their chances.',
    test: 'Keep the rotation steady and compare the next few opponents’ expected and actual three-point accuracy.',
    link: false,
  };
  return next;
}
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
      kind: 'perimeter',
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
    kind: 'watch',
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

/** Staff add commentary to a completed result; the underlying analysis is identical for every lead. */
export function buildStaffMatchNotes(game: SimulatedGameResult, report: ReturnType<typeof analyseMatch>, staff: PostgameLead | null | undefined = game.postgameLead) {
  const historical = staff === undefined;
  const lead = staff && [staff.analysis, staff.planning, staff.communication].every(Number.isFinite) ? staff : null;
  if (!report.managed || !lead) return { lead: null, historical, interpretation: null, shotQuality: null,
    adjustment: null, followUp: null, personalRead: null, playbook: null, suspectedPlayer: null };
  const impression = imperfectRead(game, report, lead);
  if (impression) return { lead, historical, interpretation: null, shotQuality: null, adjustment: null, followUp: null,
    personalRead: impression.note, suspectedPlayer: impression.player, playbook: null };
  const canAnalyse = lead && lead.analysis >= REPORT_SKILL_CUTOFF.analysis;
  const quality = canAnalyse ? readOpponentShotQuality(report.details?.them) : null;
  const adjustment = lead.planning >= REPORT_SKILL_CUTOFF.planning
    ? refinePerimeterAdvice(report.next, quality) : null;
  const followUp = adjustment?.link && lead && lead.communication >= REPORT_SKILL_CUTOFF.communication
    ? 'Keep the rest of the plan steady. Review the same number over the next few games before making the change permanent.'
    : null;
  const interpretation = canAnalyse ? interpretShotGap(report.details?.leading) : null;
  const playRows = lead.analysis >= REPORT_SKILL_CUTOFF.analysis && lead.planning >= 70
    ? game.playbookReport?.[game.homeTeamId === report.teamId ? 'home' : 'away'] : undefined;
  const namedRows = playRows ? Object.entries(playRows).filter(([call, row]) => call !== 'No set play' && row.possessions >= 12) : [];
  const pairRow = namedRows.find(([, row]) => row.livePair && row.livePair.tracked >= 12);
  const playbook = playRows && namedRows.length ? pairRow?.[1].livePair
    ? `${pairRow[0]}: ${livePairRead(pairRow[1].livePair)}` : playbookRead(playRows) : null;
  const basic = !interpretation && !quality?.text && !adjustment && !playbook
    ? report.details ? 'I don’t have a firm tactical conclusion from this one. I’d watch the next game before changing the plan.'
      : 'There isn’t enough recorded detail for me to say what changed the game.' : null;
  return { lead, historical, interpretation, shotQuality: quality?.text ?? null, adjustment, followUp, playbook, personalRead: basic, suspectedPlayer: null };
}

function imperfectRead(game: SimulatedGameResult, report: ReturnType<typeof analyseMatch>, staff: PostgameLead) {
  const skill = staff.review ?? Math.round((staff.analysis + staff.planning) / 2);
  if (skill >= 69 || !report.details) return null;
  // Same staff, same fixture, same imperfect observation. No changes to the game RNG or facts.
  const seed = `${staff.id}:${game.homeTeamId}:${game.homeScore}:${game.awayTeamId}:${game.awayScore}`;
  let hash = 2166136261;
  for (const c of seed) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  const roll = (hash >>> 0) % 100;
  if (roll >= Math.min(80, (69 - skill) * 4)) return null;
  const players = game.homeTeamId === report.teamId ? game.homeBoxScore : game.awayBoxScore;
  // A weaker reviewer may anchor on the most visible shooter, even if that player was efficient
  // or the actual recorded issue was handling or defence. Do not invent events or numbers.
  const visible = (players ?? []).filter((player) => player.minutes >= 12 && player.shooting)
    .map((player) => ({
      player, attempts: shotZones.reduce((sum, zone) => sum + (player.shooting?.zones[zone][1] ?? 0), 0),
    })).sort((a, b) => b.attempts - a.attempts);
  const chosen = visible[0];
  if (chosen && chosen.attempts >= 5) return { note: `My first suspicion is ${chosen.player.playerName}’s shot selection. I’d start by reviewing their looks before changing the rotation.`, player: chosen.player.playerName };
  return { note: 'I had the impression our shot selection was the bigger issue than ball security. I’d start by watching the shot choices again.', player: null };
}

type LeadingRow = NonNullable<NonNullable<ReturnType<typeof analyseMatch>['details']>['leading']>;
function interpretShotGap(leading: LeadingRow | null | undefined) {
  if (!leading) return null;
  const [made, attempts] = leading.ourShots;
  const [opponentMade, opponentAttempts] = leading.theirShots;
  const label = leading.label.toLowerCase();
  const minimum = label === 'free throws' ? 5 : 8;
  if (Math.min(attempts, opponentAttempts) < minimum) return null;
  const yourRate = Math.round(rate(made, attempts) * 100);
  const theirRate = Math.round(rate(opponentMade, opponentAttempts) * 100);
  const volume = attempts - opponentAttempts;
  const accuracy = yourRate - theirRate;
  const sample = `On ${label}, you went ${made}/${attempts} (${yourRate}%) and they went ${opponentMade}/${opponentAttempts} (${theirRate}%).`;
  if (!volume) return `${sample} Same number of attempts. The difference was conversion.`;
  if (!accuracy) return `${sample} At almost the same accuracy, the number of attempts explains the difference.`;
  if (Math.sign(volume) !== Math.sign(accuracy)) {
    return `${sample} ${volume > 0 ? 'You took more shots' : 'They took more shots'}, but ${accuracy > 0 ? 'you shot more accurately' : 'they shot more accurately'}.`;
  }
  return `${sample} ${volume > 0 ? 'You' : 'They'} had both more attempts and better accuracy.`;
}
