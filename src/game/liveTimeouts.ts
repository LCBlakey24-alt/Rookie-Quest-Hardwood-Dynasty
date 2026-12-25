import type { CourtAction, CourtTape } from './courtTape';

type End = 'home' | 'away';
export type TimeoutClock = {index: number; total: number; remaining: number; finished: boolean};
export type TimeoutReason = 'opponent basket' | 'last free throw made' | 'official whistle';
export type TimeoutGrant = {period: number; total: number; remaining: number; reason: TimeoutReason};
export type LiveTimeouts = {
  version: 1; grants: TimeoutGrant[];
  queued?: {period: number; requestedAt: number};
  active?: true;
};

export const openingTimeouts = (): LiveTimeouts => ({version:1, grants:[]});

/** FIBA 2026 article 18: two in the first half, three in the second
 * (at most two of those in the final two minutes), one in each OT. */
export function availableTimeouts(clock: TimeoutClock, grants: readonly TimeoutGrant[]) {
  const {index,remaining} = clock;
  if (clock.finished) return 0;
  if (index < 2) return Math.max(0,2-grants.filter(g=>g.period<2).length);
  if (index < 4) {
    const second=grants.filter(g=>g.period>=2&&g.period<4);
    const left=3-second.length;
    return Math.max(0,index===3&&remaining<=2 ? Math.min(left,2-second.filter(g=>g.period===3&&g.remaining<=2).length) : left);
  }
  return Math.max(0,1-grants.filter(g=>g.period===index).length);
}

export function timeoutReason(action: CourtAction | undefined, side: End): TimeoutReason | undefined {
  if (!action) return undefined;
  if (action.kind==='make' && action.side!==side && (action.points===2||action.points===3)) return 'opponent basket';
  if (action.kind==='freeThrows' && ((action.stoppage==='last-free-throw-made' && (action.points??0)>0) || (action.attempts && action.points===action.attempts))) return 'last free throw made';
  if ((action.kind==='turnover'||action.kind==='foul') && action.stoppage==='whistle') return 'official whistle';
  return undefined;
}

export function timeoutOpportunity(tape: CourtTape | undefined, clock: TimeoutClock, side: End) {
  if (!clock.total || !clock.remaining || clock.finished || tape?.version!==1 || !Array.isArray(tape.minutes)) return undefined;
  const minute=tape.minutes[clock.total-1];
  return minute?.period===clock.index && Array.isArray(minute.plays) ? timeoutReason(minute.plays.at(-1)?.action,side) : undefined;
}

/** Resolve only fully committed and revealed minute boundaries. Never stop mid-roll
 * or revise an event to make a timeout fit the request. */
export function resolveTimeout(ledger: LiveTimeouts, clock: TimeoutClock, side: End, tape?: CourtTape): LiveTimeouts {
  if (!ledger.queued || ledger.active) return ledger;
  if (!clock.remaining || clock.finished || clock.index!==ledger.queued.period || !availableTimeouts(clock,ledger.grants))
    return {version:1,grants:ledger.grants}; // period ends unused; no allowance consumed
  if (clock.total<ledger.queued.requestedAt || ledger.grants.some(g=>g.total===clock.total)) return ledger;
  const reason=timeoutOpportunity(tape,clock,side);
  if (!reason) return ledger;
  return {version:1,active:true,grants:[...ledger.grants,{period:clock.index,total:clock.total,remaining:clock.remaining,reason}]};
}

export function requestTimeout(ledger: LiveTimeouts, clock: TimeoutClock, side: End, revealed: boolean, tape?: CourtTape): LiveTimeouts {
  if (ledger.active||ledger.queued||!clock.total||!clock.remaining||clock.finished||!availableTimeouts(clock,ledger.grants))return ledger;
  const queued: LiveTimeouts={...ledger,queued:{period:clock.index,requestedAt:clock.total}};
  return revealed ? resolveTimeout(queued,clock,side,tape) : queued;
}
export function cancelTimeout(ledger: LiveTimeouts): LiveTimeouts {
  return ledger.queued&&!ledger.active ? {version:1,grants:ledger.grants} : ledger;
}
export function endTimeout(ledger: LiveTimeouts): LiveTimeouts {
  return ledger.active ? {version:1,grants:ledger.grants} : ledger;
}

function clockAt(total: number): TimeoutClock {
  const index=total<=40?Math.floor((total-1)/10):4+Math.floor((total-41)/5);
  const remaining=index<4?(index+1)*10-total:40+(index-3)*5-total;
  return {index,total,remaining,finished:false};
}
export function validTimeouts(value: LiveTimeouts, clock: TimeoutClock, side: End, tape?: CourtTape) {
  if (value?.version!==1||!Array.isArray(value.grants)||value.grants.length>clock.total||
      (value.active!==undefined&&value.active!==true)||value.active&&value.queued) return false;
  const prior: TimeoutGrant[]=[];
  for (const grant of value.grants) {
    if (!grant||!Number.isSafeInteger(grant.total)||grant.total<1||grant.total>clock.total||
      grant.total<=(prior.at(-1)?.total??0))return false;
    const sample=clockAt(grant.total);
    if (sample.index!==grant.period||sample.remaining!==grant.remaining||!sample.remaining||
      !availableTimeouts(sample,prior)||!grant.reason||timeoutOpportunity(tape,sample,side)!==grant.reason)return false;
    prior.push(grant);
  }
  if(value.active&&(!clock.remaining||clock.finished||prior.at(-1)?.total!==clock.total))return false;
  const q=value.queued;
  return q===undefined||Boolean(q&&q.period===clock.index&&Number.isSafeInteger(q.requestedAt)&&q.requestedAt>=1&&
    q.requestedAt<=clock.total&&clockAt(q.requestedAt).index===q.period);
}
