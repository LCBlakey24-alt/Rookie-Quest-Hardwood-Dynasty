import { ArrowLeftRight, ChevronUp, RotateCcw } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { workloadLimit } from '../game/fixtureWorkload';
import {
  activeWorkload, foulOutAt, liveMinutesPlayed, liveStrainForNextMinute, liveTime,
  selectLiveFive, setLiveFive, type LiveCoaching,
} from '../game/liveCoaching';
import { playerFoulCount } from '../game/liveTeamFouls';
import { courtRatingLoss } from '../game/matchWorkload';
import type { MatchAtBreak } from '../game/simulateGame';
import type { Player } from '../types/basketball';
import { PlayerPortrait } from './PlayerPortrait';
import '../styles/court-subs.css';

type Props = {
  match: MatchAtBreak;
  live: LiveCoaching;
  onFive: (five: string[] | null) => void;
  disabled: boolean;
  pending: boolean;
  slot: number;
  setSlot: (slot: number) => void;
};

export function CourtSubs({ match, live, onFive, disabled, pending, slot, setSlot }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const drawer = useId();
  const [receipt, setReceipt] = useState<{ minute: number; outgoing: Player; incoming: Player }>();
  const time = liveTime(live);
  const locked = disabled || time.finished;
  const open = !locked && slot >= 0;
  const five = open ? selectLiveFive(match, live, live.sides) : [];
  const latest = !locked && !open && receipt?.minute === time.total && live.manualFive?.includes(receipt.incoming.id)
    && !live.manualFive.includes(receipt.outgoing.id) ? receipt : undefined;

  function close() {
    setSlot(-1);
    trigger.current?.focus();
  }

  return <div className="court-subs">
    <div className="court-subs-bar">
      <button type="button" ref={trigger} className="court-subs-toggle" data-controller-back={open || undefined} aria-expanded={open}
        aria-controls={open ? drawer : undefined} disabled={locked} onClick={() => open ? close() : setSlot(0)}>
        {open ? <ChevronUp aria-hidden="true" /> : <ArrowLeftRight aria-hidden="true" />}
        {open ? 'Close substitutions' : 'Make substitution'}
      </button>
      <span role="status">{pending && 'Finish this minute to make a substitution.'}{latest && <b>{latest.incoming.name} in · {latest.outgoing.name} out · Next minute</b>}</span>
      {!locked && live.manualFive && <button type="button" onClick={() => {
        onFive(null);
        setReceipt(undefined);
        close();
      }}><RotateCcw aria-hidden="true" /> Restore auto</button>}
    </div>
    {open && <div id={drawer} onKeyDown={e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
    }}>
      <Bench key={five[slot]} match={match} live={live} five={five} slot={slot} setSlot={setSlot}
        confirm={(next, outgoing, incoming) => {
          onFive(next);
          setReceipt({ minute: time.total, outgoing, incoming });
          close();
        }} />
    </div>}
  </div>;
}

function Bench({ match, live, five, slot, setSlot, confirm }: Pick<Props, 'match' | 'live' | 'slot' | 'setSlot'> & {
  five: string[]; confirm: (next: string[], outgoing: Player, incoming: Player) => void;
}) {
  const active = useRef<HTMLButtonElement>(null);
  const [pick, choose] = useState('');
  useLayoutEffect(() => { active.current?.focus(); }, []);
  const side = live.sides;
  const team = match[side].team;
  const squad = new Map(team.roster.map(player => [player.id, player]));
  const off = squad.get(five[slot]);
  const minutes = liveMinutesPlayed(live, side);
  const limits = activeWorkload(match, live, side);
  const strain = match.onCourtFatigue && liveStrainForNextMinute(live, side);
  const fouls = (p: Player) => playerFoulCount(live.personalFouls, side, p.id);
  const cap = (p: Player) => limits ? workloadLimit(p, limits) : Infinity;
  const bench = team.roster.filter(p => !five.includes(p.id)).map(player => {
    const next = five.map((id, index) => index === slot ? player.id : id);
    // The engine checks both individual eligibility and the minutes still needed for a legal rotation.
    const reason = setLiveFive(match, live, next) !== live ? ''
      : fouls(player) >= foulOutAt(live) ? 'Fouled out'
      : player.injury && (!limits || !player.injury.medical) ? 'Injured'
      : (minutes.get(player.id) ?? 0) >= cap(player) ? 'Minutes limit'
      : limits ? 'Rotation limits' : 'Unavailable';
    return { player, next, reason };
  });
  const replacement = bench.find(row => row.player.id === pick && !row.reason);

  function card(player: Player, reason = '') {
    const loss = strain && courtRatingLoss(player, strain[player.id] ?? 0);
    return <>
      <PlayerPortrait player={player} team={team} kitSide={match.kits?.[side] ?? side} compact decorative />
      <span>
        <strong>{player.name}</strong>
        <small><b>{player.position}</b> · {minutes.get(player.id) ?? 0}{Number.isFinite(cap(player)) && '/' + cap(player)} min
          {live.personalFouls && ' · ' + fouls(player) + ' PF'}</small>
        {reason ? <small className="sub-limit">{reason}</small> : <>
          {player.injury && <small className="sub-limit">Injured</small>}
          {!!loss && <small className="sub-fatigue">−{loss.toFixed(1)} fatigue penalty</small>}
        </>}
      </span>
    </>;
  }

  if (!off || five.length !== 5) return <p role="status">A manual change needs five eligible players.</p>;
  return <>
    <h3>Off <span>· Five for the next minute</span></h3>
    <div className="court-subs-list" role="group" aria-label="Player to take off">
      {five.map((id, index) => <button type="button" key={id} ref={index === slot ? active : null}
        aria-pressed={index === slot} onClick={() => setSlot(index)}>{card(squad.get(id)!)}</button>)}
    </div>
    <h3>On <span>· Bench</span></h3>
    <div className="court-subs-list" role="group" aria-label="Player to bring on">
      {bench.map(({ player, reason }) => <button type="button" key={player.id} disabled={!!reason}
        aria-pressed={player.id === replacement?.player.id} onClick={() => choose(player.id)}>{card(player, reason)}</button>)}
    </div>
    <div className="court-subs-bar">
      <p role="status">{replacement ? <><b>{replacement.player.name}</b> replaces {off.name}. Manual rotation starts next minute.</>
        : bench.some(row => !row.reason) ? 'Choose a replacement for ' + off.name + '.'
        : 'No legal replacement for ' + off.name + '. Try another player or check the minutes limits.'}</p>
      <button type="button" className="sub-confirm" disabled={!replacement}
        onClick={() => replacement && confirm(replacement.next, off, replacement.player)}>Confirm substitution</button>
    </div>
  </>;
}
