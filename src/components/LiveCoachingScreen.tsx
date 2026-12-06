import { useEffect, useState } from 'react';
import { eligibleLivePlayers, livePeriodLabel, liveTime, selectLiveFive, type LiveCoaching } from '../game/liveCoaching';
import type { MatchAtBreak } from '../game/simulateGame';
import { tacticOptions, type TacticalSettings } from '../game/tactics';

export function LiveCoachingScreen({ match, live, onTick, onFive, onTactics, exportSave }: {
  match: MatchAtBreak; live: LiveCoaching; onTick: () => void; onFive: (five: string[] | null) => void;
  onTactics: (tactics: TacticalSettings) => void; exportSave: () => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1000);
  const [periodView, setPeriodView] = useState(-1);
  const time = liveTime(live);
  const warning = !time.remaining;
  const five = selectLiveFive(match, live, live.sides);
  const candidates = eligibleLivePlayers(match, live);
  const shown = periodView < 0 ? time.index : periodView;
  const feed = live.feed.filter((line) => line.startsWith(livePeriodLabel(shown) + ' '));
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      onTick();
      if (time.remaining <= 1) setPlaying(false);
    }, speed);
    return () => window.clearTimeout(timer);
  }, [playing, onTick, speed, time.remaining]);
  function start() {
    setPeriodView(-1);
    if (warning) onTick();
    setPlaying(true);
  }
  return <article className="panel live-coaching" aria-labelledby="live-game-title">
    <p className="eyebrow">Live coaching</p>
    <h1 id="live-game-title">{warning ? (time.index === 1 ? 'Half-time' : `End of ${livePeriodLabel(time.index)}`) : livePeriodLabel(time.index)}</h1>
    <p className="muted">{time.remaining}:00 on the game clock · {playing ? 'Playing' : 'Paused'}</p>
    <div className="halftime-scoreboard" aria-label="Live score">
      {([[match.home.team.name, time.home], [match.away.team.name, time.away]] as const).map(([name, score]) =>
        <div className="halftime-score" key={name}><span>{name}</span><strong>{score}</strong></div>)}
    </div>
    <div className="tactics-summary-row" aria-label="Quarter scoring">
      {live.periods.map((p, i) => <span key={i}>{livePeriodLabel(i)}: {p.homeScore}–{p.awayScore}</span>)}
    </div>
    <div className="option-row">
      <button className="primary-action" onClick={playing ? () => setPlaying(false) : start}>
        {playing ? 'Pause and Coach' : warning ? `Start ${livePeriodLabel(time.index + 1)}` : time.total ? 'Resume Play' : 'Tip Off'}
      </button>
      <button className="secondary-action" disabled={playing} onClick={onTick}> {warning ? 'Advance to next period' : 'Play Next Minute'} </button>
      <label>Speed <select aria-label="Speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
        <option value={1500}>Slow</option><option value={1000}>Normal</option><option value={400}>Fast</option>
      </select></label>
    </div>
    <p className="muted">The game updates one match-clock minute at a time and pauses at every break. Pause to make changes for the next minute.</p>
    <div className="result-grid">
      <fieldset className="panel" disabled={playing}>
        <legend>Lineup for the next minute</legend>
        <p className="muted">{live.manualFive ? 'Manual five' : 'Automatic rotation'} · Match only</p>
        {five.map((id, i) => <label key={i}>Slot {i + 1} <select aria-label={`Slot ${i + 1}`} value={id} onChange={(e) => onFive(five.map((p, index) => index === i ? e.target.value : p))}>
          {candidates.filter((p) => p.id === id || !five.includes(p.id)).map((p) =>
            <option key={p.id} value={p.id}>{p.name} · {p.position}{p.injury ? ' · Injured' : ''}</option>)}
        </select></label>)}
        <button className="secondary-action" disabled={!live.manualFive} onClick={() => onFive(null)}>Use Auto-Rotation</button>
      </fieldset>
      <fieldset className="panel" disabled={playing}>
        <legend>Tactics for the next minute</legend>
        <label>Pace <select aria-label="Pace" value={live.tactics.pace} onChange={(e) => onTactics({ ...live.tactics, pace: e.target.value as TacticalSettings['pace'] })}>
          {tacticOptions.pace.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Offence <select aria-label="Offence" value={live.tactics.offensiveFocus} onChange={(e) => onTactics({ ...live.tactics, offensiveFocus: e.target.value as TacticalSettings['offensiveFocus'] })}>
          {tacticOptions.offensiveFocus.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Defence <select aria-label="Defence" value={live.tactics.defensiveStyle} onChange={(e) => onTactics({ ...live.tactics, defensiveStyle: e.target.value as TacticalSettings['defensiveStyle'] })}>
          {tacticOptions.defensiveStyle.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Rebounding <select aria-label="Rebounding" value={live.tactics.reboundingFocus} onChange={(e) => onTactics({ ...live.tactics, reboundingFocus: e.target.value as TacticalSettings['reboundingFocus'] })}>
          {tacticOptions.reboundingFocus.map((x) => <option key={x}>{x}</option>)}</select></label>
      </fieldset>
    </div>
    <section aria-label="Play by play">
      <h2>Play by play</h2>
      <label>Period <select aria-label="Period" value={periodView} onChange={(e) => setPeriodView(Number(e.target.value))}>
        <option value={-1}>Current period</option>
        {live.periods.map((_, i) => <option key={i} value={i}>{livePeriodLabel(i)}</option>)}
      </select></label>
      {feed.length ? <ol className="live-feed" tabIndex={0}>{[...feed].reverse().map((line, i) => <li key={i}>{line}</li>)}</ol>
        : <p className="muted">No recorded events to show for this period yet.</p>}
    </section>
    <button className="secondary-action" onClick={exportSave}>Export Save</button>
  </article>;
}
