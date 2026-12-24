import type { ReactNode, Ref } from 'react';
import { intervalRead } from '../game/broadcast';
import { clubThemeProperties } from '../game/clubTheme';
import type { MatchAtBreak, PlayerBoxScore } from '../game/simulateGame';
import type { TacticalSettings } from '../game/tactics';
import type { Team } from '../types/basketball';
import { MatchScoreboard } from './MatchScoreboard';
import { PlayerPortrait } from './PlayerPortrait';
import '../styles/half-time.css';

type Pace = TacticalSettings['pace'];
const PACES: Record<Pace, string> = {
  Slow: 'Longer attacks and fewer points for both teams.',
  Balanced: 'No push either way.',
  Fast: 'More attacks and more points for both teams.',
};

const total = (rows: PlayerBoxScore[], read: (row: PlayerBoxScore) => number) => rows.reduce((sum, row) => sum + read(row), 0);
/** Field goals, threes or free throws as [made, taken]. */
const shots = (rows: PlayerBoxScore[], kind: 'field' | 'three' | 'free') => [0, 1].map(part => total(rows, ({ shooting }) => !shooting ? 0
  : kind === 'free' ? shooting.ft[part]
  : Object.entries(shooting.zones).reduce((sum, [zone, line]) => sum + (kind === 'field' || zone === 'corner' || zone === 'above' ? line[part] : 0), 0)));

function Compared({ label, home, away, text, fewer = false }: {
  label: string; home: number; away: number; text?: [home: string, away: string]; fewer?: boolean;
}) {
  const share = home + away > 0 ? home / (home + away) * 100 : 50, ahead = home === away ? undefined : (home > away) !== fewer ? 'home' : 'away';
  return <div className="half-compared" data-ahead={ahead}>
    <dt>{label}</dt>
    <dd>{text?.[0] ?? home}</dd><dd>{text?.[1] ?? away}</dd>
    <span className="half-share" style={{ gridTemplateColumns: `${share}% 1fr` }} aria-hidden="true"><i /><i /></span>
  </div>;
}

function Leaders({ team, rows }: { team: Team; rows: PlayerBoxScore[] }) {
  const best = [...rows].sort((a, b) => b.points - a.points || b.rebounds + b.assists - a.rebounds - a.assists).slice(0, 3);
  return <div className="half-leaders" style={clubThemeProperties(team)}>
    <h3>{team.name}</h3>
    <ol>{best.map(row => {
      const player = team.roster.find(({ id }) => id === row.playerId);
      return <li key={row.playerId}>
        {player && <PlayerPortrait player={player} team={team} compact decorative />}
        <span><strong>{row.playerName}</strong><small>{row.rebounds} REB · {row.assists} AST{(row.personalFouls ?? 0) >= 3 ? ` · ${row.personalFouls} fouls` : ''}</small></span>
        <b>{row.points}<small> PTS</small></b>
      </li>;
    })}</ol>
  </div>;
}

/** The interval of a match played from tip-off to half-time in one go: the half in numbers, then one decision about pace. */
export function HalfTimeScreen({ match, clubId, stage, pace, venue, busy, actionRef, onPlay }: {
  match: MatchAtBreak; clubId: string; stage: string; pace: Pace; venue: ReactNode; busy: boolean;
  actionRef: Ref<HTMLButtonElement>; onPlay: (pace?: Pace) => void;
}) {
  const { home, away, firstHalf } = match, { homeBoxScore: ours, awayBoxScore: theirs } = firstHalf;
  const rate = (line: number[]) => line[1] ? line[0] / line[1] * 100 : 0;
  const shot = (label: string, kind: Parameters<typeof shots>[1]) => {
    const lines = [shots(ours, kind), shots(theirs, kind)];
    return <Compared label={label} home={rate(lines[0])} away={rate(lines[1])}
      text={[`${lines[0].join('/')} · ${Math.round(rate(lines[0]))}%`, `${lines[1].join('/')} · ${Math.round(rate(lines[1]))}%`]} />;
  };
  return <article className="half-time" aria-labelledby="half-time-heading">
    <header className="half-masthead">
      <p className="eyebrow">{stage}</p>
      <h1 id="half-time-heading">Half-time</h1>
      {venue}
    </header>
    <MatchScoreboard label="Half-time score" home={{ team: home.team, score: firstHalf.homeScore }} away={{ team: away.team, score: firstHalf.awayScore }}>
      <span>Interval</span><strong>HT</strong>
    </MatchScoreboard>
    <section className="panel half-decision" aria-labelledby="half-plan-heading">
      <h2 id="half-plan-heading">Second-half plan</h2>
      <p className="interval-read"><strong>Coach’s read</strong> {intervalRead(firstHalf.homeScore, firstHalf.awayScore, home.team.id === clubId)}</p>
      <div className="half-paces">
        {(Object.keys(PACES) as Pace[]).map(option => <div key={option} className="half-pace" data-current={option === pace || undefined}>
          <h3>{option} pace{option === pace && <span className="chip">Now</span>}</h3>
          <p>{PACES[option]}</p>
          {option === pace
            ? <button ref={actionRef} type="button" className="primary-action" data-controller-primary disabled={busy} onClick={() => onPlay()}>Keep Plan</button>
            : <button type="button" className="secondary-action" disabled={busy} onClick={() => onPlay(option)}>Switch to {option}</button>}
        </div>)}
      </div>
      <p className="muted">A change lasts for the rest of this game. Your first-half stats and regular tactics stay as they are.</p>
    </section>
    <div className="half-columns">
      <section className="panel" aria-labelledby="half-numbers-heading">
        <h2 id="half-numbers-heading">The half in numbers</h2>
        <div className="half-sides" aria-hidden="true"><span>{home.team.shortName}</span><span>{away.team.shortName}</span></div>
        <dl className="half-numbers" style={{ '--half-home': clubThemeProperties(home.team)['--club-accent' as never], '--half-away': clubThemeProperties(away.team)['--club-accent' as never] } as never}>
          {shot('Field goals', 'field')}{shot('Threes', 'three')}{shot('Free throws', 'free')}
          <Compared label="Rebounds" home={total(ours, row => row.rebounds)} away={total(theirs, row => row.rebounds)} />
          <Compared label="Assists" home={total(ours, row => row.assists)} away={total(theirs, row => row.assists)} />
          <Compared label="Turnovers" fewer home={total(ours, row => row.shooting?.turnovers ?? 0)} away={total(theirs, row => row.shooting?.turnovers ?? 0)} />
          <Compared label="Fouls" fewer home={total(ours, row => row.personalFouls ?? 0)} away={total(theirs, row => row.personalFouls ?? 0)} />
        </dl>
      </section>
      <section className="panel" aria-labelledby="half-leaders-heading">
        <h2 id="half-leaders-heading">Leading scorers</h2>
        <div className="half-leader-columns"><Leaders team={home.team} rows={ours} /><Leaders team={away.team} rows={theirs} /></div>
      </section>
    </div>
  </article>;
}
