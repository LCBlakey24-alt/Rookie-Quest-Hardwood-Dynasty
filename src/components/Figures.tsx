import type { ReactNode } from 'react';
import type { Player, Team } from '../types/basketball';
import { PlayerPortrait } from './PlayerPortrait';

/** A slim bar beside a figure that is always written out as well, so screen readers skip it.
 *  `mark` draws a tick on the bar: a target, or the league's average. */
export function Meter({ value, max = 100, mark, tone }: { value: number; max?: number; mark?: number; tone?: 'good' | 'poor' | 'quiet' }) {
  const share = (amount: number) => `${max > 0 ? Math.min(100, Math.max(0, amount / max * 100)) : 0}%`;
  return <span className="meter-track" data-tone={tone} aria-hidden="true">
    <span className="meter-fill" style={{ inlineSize: share(value) }} />
    {mark !== undefined && <span className="meter-mark" style={{ insetInlineStart: share(mark) }} />}
  </span>;
}

/** One player as a card: face, name, position and age, then a few facts. */
export function PlayerCard({ player, team, facts, children }: {
  player: Player; team?: Team; facts?: [label: string, value: ReactNode][]; children?: ReactNode;
}) {
  return <div className="player-card">
    <div className="player-card-face"><PlayerPortrait player={player} team={team} decorative /></div>
    <div className="player-card-body">
      <strong className="player-card-name">{player.name}</strong>
      <span className="player-card-note">{player.position} · Age {player.age}</span>
      {facts && <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      {children}
    </div>
  </div>;
}

/** Keeps a card's place before anybody is chosen, so the page does not jump. */
export function EmptyPlayerCard({ children }: { children: ReactNode }) {
  return <div className="player-card player-card-empty">
    <div className="player-card-face"><svg viewBox="0 0 100 120" aria-hidden="true"><path fill="currentColor" d="M50 22c12 0 20 9 20 22s-8 25-20 25-20-12-20-25 8-22 20-22Zm0 55c24 0 40 14 42 43H8c2-29 18-43 42-43Z" /></svg></div>
    <p className="muted">{children}</p>
  </div>;
}
