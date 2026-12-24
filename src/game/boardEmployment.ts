import type { GMMessage } from './gmCommunications';
import type { Team } from '../types/basketball';
import { getPlayerContract, getTeamAnnualWages, releaseContractEligibility } from './contracts';
import type { SimulatedGameResult } from './simulateGame';

const reviews = ['Settling in','Secure','Warning','Review','Praised','Dismissed'] as const;
const kinds = ['Brief','Warning','Review','Praise','Dismissal','Wage warning','Wage review','Wage praise','Wage deferral','Checkpoint','Milestone'] as const;
const wageStates = ['Open','Missed','Cleared','Deferred'] as const;
export const wageRecoveryGames = 3;
export type BoardWageReview = { openedAt: number; deadline: number; status: typeof wageStates[number]; shortWindow?: true };
const decisions = ['Offered','Declined','Accepted'] as const;
export type BoardReview = typeof reviews[number];
export type BoardLedgerEntry = { game: number; kind: typeof kinds[number]; message: string };
export type BoardAppointment = { clubId: string; season: number; formerClubId?: string };
export type BoardApplication = { clubId: string; status: typeof decisions[number]; reason: string };
export type BoardVacancy = { clubId: string; teamName: string; description: string; fit: 'Realistic' | 'Stretch'; rescue: boolean };
export type SeasonObjectivePlan = { version:1; stretchWins:number; reviewedQuarter:number; targetAcknowledged?:true; stretchAcknowledged?:true; revisedBrief?:true };
export type BoardEmployment = {
  clubId: string; season: number; totalGames: number; targetWins: number; wageBudget: number; academyGoal: boolean;
  confidence: number; review: BoardReview; played: number; wins: number; payroll: number; academyPromoted: boolean;
  ledger: BoardLedgerEntry[]; objectivePlan?:SeasonObjectivePlan; wageReview?: BoardWageReview; protectedFirstSeason?: true; outOfWork?: true; applications: BoardApplication[]; appointments: BoardAppointment[];
};
const bounded = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const targetRate = (rep: number) => rep >= 82 ? .68 : rep >= 74 ? .55 : .40;
/** New briefs challenge mid-table clubs; existing stored briefs do not change.
 * A successful previous season may earn a more demanding next-season brief. */
function newTargetWins(team:Team,total:number,season:number,previous?:BoardEmployment){
 const baseline=team.reputation>=82?.68:team.reputation>=74?.58:team.reputation>=65?.50:.45;
 const earned=previous?.clubId===team.id&&previous.season===season-1&&previous.played===previous.totalGames
   &&previous.review==='Praised'&&previous.wins>=previous.targetWins+2
   ?Math.min(.08,Math.max(0,previous.wins/previous.totalGames-baseline)*.45):0;
 return Math.max(1,Math.round(total*Math.min(.76,baseline+earned)));
}
export function objectivePlanFor(board:Pick<BoardEmployment,'targetWins'|'totalGames'|'objectivePlan'>):SeasonObjectivePlan {
 return board.objectivePlan??{version:1,stretchWins:Math.min(board.totalGames,board.targetWins+Math.max(2,Math.round(board.totalGames*.12))),reviewedQuarter:0};
}
const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
export const materialWageOverage = (ceiling: number) => Math.max(10_000, Math.ceil(ceiling * .05));
const severeWageOverage = (ceiling: number) => Math.max(20_000, Math.ceil(ceiling * .10));

function reviewWages(board: BoardEmployment, payroll: number, played: number, ledger: BoardLedgerEntry[], blockedAtOpening: boolean) {
  const prior = board.wageReview;
  const over = payroll - board.wageBudget;
  if (!prior) {
    if (over < materialWageOverage(board.wageBudget)) return undefined;
    const shortWindow = played + wageRecoveryGames > board.totalGames;
    const deadline = Math.min(played + wageRecoveryGames, board.totalGames);
    if (blockedAtOpening || shortWindow) {
      ledger.push({ game: played, kind: 'Wage deferral', message:
        shortWindow
          ? 'The board has deferred the wage deadline because fewer than three league games remain. Any remaining savings target carries into next season.'
          : 'The board has deferred the wage deadline. The trade window had already closed and no paid player could be released under contract and key-starter rules, even with a replacement. Any remaining savings target carries into next season.' });
      return { openedAt: played, deadline, status: 'Deferred', ...(shortWindow ? { shortWindow: true } as const : {}) } satisfies BoardWageReview;
    }
    ledger.push({ game: played, kind: 'Wage warning', message:
      `Player payroll is ${pounds.format(over)} above the board ceiling. Get it to ${pounds.format(board.wageBudget)} or below before the end of league game ${deadline}.` });
    return { openedAt: played, deadline, status: 'Open' } satisfies BoardWageReview;
  }
  if (over <= 0 && prior.status !== 'Cleared') {
    ledger.push({ game: played, kind: 'Wage praise', message: prior.status === 'Missed'
      ? 'Player payroll is back within the board ceiling. The earlier missed deadline remains on record.'
      : prior.status === 'Deferred' ? 'You brought player payroll back inside the board ceiling before the deferred review.'
      : 'You brought the player payroll back inside the board ceiling by the deadline.' });
    return { ...prior, status: 'Cleared' } satisfies BoardWageReview;
  }
  // A breach opened with too little time never gets a same-season deadline.
  if (prior.shortWindow && prior.status === 'Cleared' && over >= materialWageOverage(board.wageBudget)) {
    return { ...prior, status: 'Deferred' } satisfies BoardWageReview;
  }
  // Returning to surplus does not restart the clock on the same warning.
  if (prior.status === 'Cleared' && over >= materialWageOverage(board.wageBudget)) {
    const status = played >= prior.deadline ? 'Missed' : 'Open';
    if (!ledger.some(row => row.kind === 'Wage review')) ledger.push({ game: played, kind: 'Wage review', message:
      `Player payroll is back above the ceiling. The original game ${prior.deadline} deadline still applies.` });
    return { ...prior, status } satisfies BoardWageReview;
  }
  if (prior.status === 'Open' && played >= prior.deadline) {
    ledger.push({ game: played, kind: 'Wage review', message:
      `The game ${prior.deadline} payroll deadline has passed. Player wages are still over the ceiling.` });
    return { ...prior, status: 'Missed' } satisfies BoardWageReview;
  }
  return prior;
}

export function startBoardEmployment(team: Team, season: number, totalGames: number, previous?: BoardEmployment, backedCeiling?: number): BoardEmployment {
  if (previous?.outOfWork || (previous?.clubId === team.id && previous.season === season)) return previous;
  const payroll = getTeamAnnualWages(team);
  const targetWins = newTargetWins(team,totalGames,season,previous);
  const objectivePlan={...objectivePlanFor({targetWins,totalGames}),revisedBrief:true as const};
  // A board can retain the manager after a missed brief but require savings
  // next year. Otherwise inherited payroll always starts below its own ceiling.
  const recoveryBrief = previous?.clubId === team.id && previous.season === season - 1
    && previous.played === previous.totalGames && previous.wins <= previous.targetWins - 2 && previous.review !== 'Praised'; // A title answers a missed wins target.
  const ordinaryBudget = recoveryBrief ? Math.round(payroll * .94) : backedCeiling ?? Math.round(payroll * 1.06);
  const carriedWageCeiling = previous?.clubId === team.id && previous.season === season - 1
    && previous.wageReview?.status === 'Deferred' && previous.payroll > previous.wageBudget
    ? previous.wageBudget : undefined;
  const wageBudget = Math.min(ordinaryBudget, carriedWageCeiling ?? ordinaryBudget);
  const academyGoal = team.reputation < 74;
  return { clubId: team.id, season, totalGames, targetWins, wageBudget, academyGoal, confidence: 70, review: 'Settling in', played: 0, wins: 0,
    payroll, academyPromoted: false, objectivePlan, ledger: [{ game: 0, kind:'Brief', message: `${carriedWageCeiling !== undefined ? 'The board carried forward the unresolved wage review. ' : recoveryBrief ? 'The board kept you on after last season’s shortfall but reduced the wage ceiling. ' : ''}${targetWins} wins from ${totalGames} games; stretch ambition ${objectivePlan.stretchWins} wins (not a dismissal threshold); annual player wage ceiling ${pounds.format(wageBudget)}${academyGoal ? '; give an academy player a senior deal' : ''}.` }],
    applications: previous?.applications.filter((row) => row.status === 'Accepted') ?? [],
    appointments: previous?.appointments ?? [{clubId:team.id,season}] };
}

export function reviewBoardEmployment(board: BoardEmployment, team: Team,
  results: readonly Pick<SimulatedGameResult, 'fixtureId'|'homeTeamId'|'awayTeamId'|'winnerTeamId'>[], seasonEnded = false,
  options: { academyPromoted?: boolean; tradeWindowClosed?: boolean; champion?: boolean } = {}): BoardEmployment {
  if (board.outOfWork || team.id !== board.clubId) return board;
  const seen = new Set<string>();
  const games = results.filter((g) => {
    const key = g.fixtureId ?? `${g.homeTeamId}:${g.awayTeamId}`;
    if (seen.has(key) || ![g.homeTeamId,g.awayTeamId].includes(board.clubId) || ![g.homeTeamId,g.awayTeamId].includes(g.winnerTeamId)) return false;
    seen.add(key); return true;
  }).slice(0,board.totalGames);
  if (games.length < board.played) return board;
  const payroll = getTeamAnnualWages(team);
  const academyPromoted = board.academyPromoted || options.academyPromoted === true;
  const ledger = [...board.ledger];
  let warning = ledger.find((row) => row.kind === 'Warning')?.game;
  let wins = 0;
  const minimum = Math.max(6, Math.ceil(board.totalGames * .36));
  let review: BoardReview = 'Settling in';
  let confidence = 70;
  for (const [i, g] of games.entries()) {
    wins += Number(g.winnerTeamId === board.clubId);
    const played = i+1;
    if (played < minimum) continue;
    const deficit = board.targetWins * played / board.totalGames - wins;
    const recent = games.slice(Math.max(0,i-4),i+1).filter((row) => row.winnerTeamId === board.clubId).length;
    const concerning = deficit >= Math.max(2, played * .14) && recent <= 2;
    confidence = bounded(Math.round(73 - 76 * deficit / played + (recent - 2.5) * 2
      + (academyPromoted && board.academyGoal ? 3 : 0) - (payroll > board.wageBudget ? 4 : 0)),20,96);
    review = concerning ? (warning !== undefined && played >= warning + 3 ? 'Review' : 'Warning') : confidence >= 85 ? 'Praised' : 'Secure';
    if (concerning && warning === undefined && played > board.played && played < board.totalGames) {
      warning = played;
      ledger.push({game:played,kind:'Warning',message:`${wins} wins after ${played} games leaves the club behind its ${board.targetWins}-win brief. The board wants results to improve.`});
    }
    if (review === 'Review' && played > board.played && !ledger.some((row) => row.kind === 'Review')) {
      ledger.push({game:played,kind:'Review',message:`${wins} wins from ${played} games. Results have not recovered since the board warned you.`});
    }
  }
  const plan={...objectivePlanFor(board)};
  const reached=Math.min(3,Math.floor(games.length*4/board.totalGames));
  // A batch simulation may cross more than one checkpoint. Review the real
  // current payroll and actual completed results once, never fake earlier snapshots.
  if(reached>plan.reviewedQuarter&&games.length>0){
    const expected=Math.ceil(board.targetWins*games.length/board.totalGames);
    const recent=games.slice(-5).filter(g=>g.winnerTeamId===board.clubId).length;
    const recentCount=Math.min(5,games.length);
    ledger.push({game:games.length,kind:'Checkpoint',message:`Season checkpoint ${reached}/3: ${wins} wins from ${games.length} games (target pace ${expected}); ${recent} wins in the last ${recentCount}. ${payroll<=board.wageBudget?'Player payroll is within the ceiling.':'Player payroll is above the ceiling.'}${board.academyGoal?academyPromoted?' Academy promotion complete.':' Academy promotion remains open.':''} ${wins>=board.targetWins?'Original target achieved; keep working towards the stretch ambition.':wins>=expected?'Track is on pace; maintain results.':'Results are below pace; we expect improvement.'}`});
    plan.reviewedQuarter=reached;
  }
  if(wins>=board.targetWins&&!plan.targetAcknowledged){
    ledger.push({game:games.length,kind:'Milestone',message:`The original ${board.targetWins}-win brief is achieved. Well done. It remains unchanged; aim for ${plan.stretchWins} wins as a stretch ambition, finish the season strongly and honour the wage and development objectives.`});
    plan.targetAcknowledged=true;
  }
  if(wins>=plan.stretchWins&&!plan.stretchAcknowledged){
    ledger.push({game:games.length,kind:'Milestone',message:`Stretch ambition achieved: ${plan.stretchWins} wins. The board expects consistent effort through the remaining fixtures and a full season review.`});
    plan.stretchAcknowledged=true;
  }
  if (academyPromoted && board.academyGoal && !board.academyPromoted) {
    ledger.push({game:games.length,kind:'Praise',message:'The board welcomes the promotion of an academy player to the senior squad.'});
  }
  // Only grant a deferral when no paid contract could be released even after
  // recruiting a replacement, and the trade window is closed by rule.
  const blockedAtOpening = !board.wageReview && options.tradeWindowClosed === true
    && team.roster.every(player => !releaseContractEligibility(player).approved || getPlayerContract(player, team).annualWage <= 0);
  const wageReview = reviewWages(board, payroll, games.length, ledger, blockedAtOpening);
  if (wageReview?.status === 'Open' || wageReview?.status === 'Deferred') {
    confidence = Math.max(20, confidence - 5);
    if (review !== 'Review') review = 'Warning';
  } else if (wageReview?.status === 'Missed') {
    confidence = Math.max(20, confidence - 12);
    review = 'Review';
  }
  const finished = seasonEnded && games.length === board.totalGames;
  const financialDismissal = wageReview?.status === 'Missed' && payroll - board.wageBudget >= severeWageOverage(board.wageBudget);
  const resultsDismissal = !options.champion && warning !== undefined && warning <= board.totalGames - 3 && wins / board.totalGames <= (plan.revisedBrief && board.targetWins/board.totalGames>=.55 ? .42 : .36)
    && board.targetWins - wins >= Math.max(4, Math.ceil(board.totalGames * .20));
  if (finished && !board.protectedFirstSeason && (resultsDismissal || financialDismissal)) {
    review = 'Dismissed';
    confidence = Math.min(confidence, 28);
    ledger.push({game:games.length,kind:'Dismissal',message: financialDismissal ? `Contract ended: player wages remained ${pounds.format(payroll - board.wageBudget)} over the ceiling after the game ${wageReview.deadline} deadline.`
      : `Contract ended: ${wins} wins from ${board.totalGames}, against a ${board.targetWins}-win brief and a prior formal warning.`});
  } else if (finished) {
    const wagesSettled = wageReview?.status !== 'Missed' && wageReview?.status !== 'Deferred';
    if ((wins >= board.targetWins || options.champion) && wagesSettled) review = 'Praised';
    if (options.champion) {
      confidence = bounded(confidence + 20, wagesSettled ? 88 : 20, 96);
      const title = 'You won the league title. The board counts that above any wins target.';
      if (!ledger.some(row => row.message === title)) ledger.push({ game: games.length, kind: 'Praise', message: title });
    }
    const metWages = payroll <= board.wageBudget;
    const summary = `Season review: ${wins} of ${board.targetWins} target wins; stretch ambition ${plan.stretchWins} wins ${wins>=plan.stretchWins?'achieved':'not achieved (not a dismissal threshold)'}; ${board.academyGoal?(academyPromoted?'academy promotion complete; ':'academy promotion open; '):''}${metWages ? 'player wages stayed within the current ceiling at the review' : wageReview?.status === 'Deferred' ? 'the board deferred the unresolved wage review to next season' : 'player wages are over the ceiling'}.`;
    if (!ledger.some(row => row.message === summary)) ledger.push({game:games.length,kind:wins >= board.targetWins && wageReview?.status !== 'Missed' && wageReview?.status !== 'Deferred' ? 'Praise' : 'Review',message:summary});
  }
  // Avoid storing duplicate transitions if the GM repeatedly goes back over the line.
  const unique = ledger.filter((row, i) => ledger.findIndex(other => other.kind === row.kind
    && (row.kind.startsWith('Wage ') || other.game === row.game && other.message === row.message)) === i);
  return { ...board, confidence, review, wins, played:games.length, payroll, academyPromoted, objectivePlan:plan, ledger: unique, ...(wageReview ? { wageReview } : {}),
    ...(review === 'Dismissed' ? {outOfWork:true as const} : {}) };
}

export function boardJobCandidates(board: BoardEmployment, clubs: readonly Team[]): BoardVacancy[] {
  if (!board.outOfWork) return [];
  const available = [...clubs].filter((club) => club.id !== board.clubId)
    .sort((a,b) => a.reputation - b.reputation || a.id.localeCompare(b.id));
  const shortlist = [...available.slice(0,3), ...available.slice(-2)].filter((club,i,rows) => rows.findIndex((x) => x.id === club.id) === i);
  const evidence = board.wins / Math.max(1,board.totalGames);
  return shortlist.map((club) => {
    const rescue = available[0]?.id === club.id;
    const realistic = rescue || targetRate(club.reputation) <= evidence + .18;
    return {clubId:club.id,teamName:club.name,rescue,fit:realistic?'Realistic':'Stretch',
      description:rescue?'Rebuild brief. This board is prepared to offer a route back into management.'
        : realistic?'This board will consider your results against a lower-pressure brief.'
        :'This role requires stronger recent results than your current record.'};
  });
}

/** Accepted rows belong to previous employment stints, not this vacancy search. */
export function currentBoardApplication(board: BoardEmployment, clubId: string): BoardApplication | undefined {
  if (!board.outOfWork) return undefined;
  return board.applications.find(row => row.clubId === clubId && row.status !== 'Accepted');
}

export function applyBoardJob(board: BoardEmployment, clubs: readonly Team[], clubId: string): BoardEmployment {
  if (currentBoardApplication(board, clubId)) return board;
  const vacancy = boardJobCandidates(board, clubs).find((row) => row.clubId === clubId);
  if (!vacancy) return board;
  const status = vacancy.fit === 'Realistic' ? 'Offered' : 'Declined';
  return {...board,applications:[...board.applications,{clubId,status,reason:vacancy.description}]};
}

export function acceptBoardJob(board: BoardEmployment, clubs: readonly Team[], clubId: string, season: number, totalGames: number, backedCeiling?: number): BoardEmployment {
  const team = clubs.find((c) => c.id === clubId);
  if (!team || !board.outOfWork || season !== board.season + 1 || currentBoardApplication(board, clubId)?.status !== 'Offered') return board;
  const brief = startBoardEmployment(team,season,totalGames,undefined,backedCeiling);
  return {...brief,appointments:[...board.appointments,{clubId,season,formerClubId:board.clubId}],
    applications:[...board.applications.filter((row) => row.status === 'Accepted'),{clubId,status:'Accepted',reason:'Appointment confirmed.'}]};
}

export function normaliseBoardEmployment(raw: unknown): BoardEmployment | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const b = raw as BoardEmployment;
  const n = (x: unknown, lo: number, hi: number) => typeof x === 'number' && Number.isSafeInteger(x) && x >= lo && x <= hi;
  const s = (x: unknown) => typeof x === 'string' && x.length > 0 && x.length <= 512;
  if (!s(b.clubId) || !n(b.season,1,7000) || !n(b.totalGames,6,120) || !n(b.targetWins,1,b.totalGames)
      || !n(b.played,0,b.totalGames) || !n(b.wins,0,b.played) || !n(b.confidence,0,100)
      || !n(b.wageBudget,0,1000000000) || !n(b.payroll,0,1000000000) || !reviews.includes(b.review)
      || typeof b.academyPromoted !== 'boolean' || typeof b.academyGoal !== 'boolean'
      || (b.protectedFirstSeason !== undefined && b.protectedFirstSeason !== true)
      || (b.outOfWork !== undefined && b.outOfWork !== true) || (b.outOfWork === true) !== (b.review === 'Dismissed')
      || (b.wageReview !== undefined && (!b.wageReview || !wageStates.includes(b.wageReview.status)
        || !n(b.wageReview.openedAt,0,b.played)
        || (b.wageReview.shortWindow !== undefined && b.wageReview.shortWindow !== true)
        || (b.wageReview.shortWindow === true
          ? b.wageReview.openedAt + wageRecoveryGames <= b.totalGames || b.wageReview.deadline !== b.totalGames
            || (b.wageReview.status !== 'Deferred' && b.wageReview.status !== 'Cleared')
          : !n(b.wageReview.deadline,b.wageReview.openedAt + wageRecoveryGames,b.totalGames)
            || b.wageReview.deadline !== b.wageReview.openedAt + wageRecoveryGames)))
      || (b.objectivePlan!==undefined&&(!b.objectivePlan||b.objectivePlan.version!==1
        ||!n(b.objectivePlan.stretchWins,b.targetWins,b.totalGames)||!n(b.objectivePlan.reviewedQuarter,0,3)
        ||[b.objectivePlan.targetAcknowledged,b.objectivePlan.stretchAcknowledged,b.objectivePlan.revisedBrief].some(flag=>flag!==undefined&&flag!==true)))
      || !Array.isArray(b.ledger) || !b.ledger.length || b.ledger.length > 24 || !b.ledger.every((row) => row && kinds.includes(row.kind) && n(row.game,0,b.played) && s(row.message))
      || !Array.isArray(b.applications) || !b.applications.every((row) => row && s(row.clubId) && decisions.includes(row.status) && s(row.reason))
      || !Array.isArray(b.appointments) || !b.appointments.length || !b.appointments.every((row) => row && s(row.clubId) && n(row.season,1,b.season) && (row.formerClubId === undefined || s(row.formerClubId)))) return undefined;
  return b;
}

/** Inbox messages are derived from the same saved ledger as the Board panel.
 * No fabricated reply, duplicate checkpoint mail, or external communication. */
export function boardObjectiveEmails(board:BoardEmployment|undefined,clubName:string,letter:(text:string)=>string=(text=>text)):GMMessage[]{
 if(!board)return [];
 return board.ledger.filter(row=>row.kind!=='Brief').map(row=>({
  id:`board-objective:${board.clubId}:${board.season}:${row.game}:${row.kind}:${board.ledger.indexOf(row)}`,
  channel:'Email',sender:clubName+' Board',date:`Season ${board.season} · After league game ${row.game}`,
  subject:row.kind==='Checkpoint'?'Quarter-season objective review':row.kind==='Milestone'?'Season objective milestone':row.kind==='Warning'?'Formal results warning':row.kind==='Review'?'Board performance review':row.kind,
  body:letter(row.message),quiet:false,
 }));
}
