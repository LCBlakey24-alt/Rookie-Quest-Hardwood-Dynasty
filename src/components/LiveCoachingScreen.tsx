import { type FixtureWorkload, workloadLimit } from '../game/fixtureWorkload';
import { quarterLength, regulationPeriods } from '../game/competitionRules';
import { playerFoulCount, teamFoulBucket, teamFoulLimit } from '../game/liveTeamFouls';
import { displayMatchClock, playbackPreference, playbackSpeed, playbackSpeeds } from '../game/liveMatchSettings';
import { readLocalPreference, writeLocalPreference } from '../game/localSave';
import { useEffect, useState } from 'react';
import { activeWorkload, liveMinutesPlayed, eligibleLivePlayers, foulOutAt, livePeriodLabel, liveStrainForNextMinute, liveTime, previewLiveAdjustment, revealedScore, selectLiveFive, setLiveFive, type LiveCoaching } from '../game/liveCoaching';
import { courtRatingLoss } from '../game/matchWorkload';
import type { MatchAtBreak } from '../game/simulateGame';
import { setPlays, tacticOptions, type TacticalSettings } from '../game/tactics';
import { livePlayPair, playbookCall, playNotes } from '../game/playbook';

export function LiveCoachingScreen({ match, live, onTick, onFive, onTactics, onWorkload, exportSave, onFinal, reducedMotion }: {
  match: MatchAtBreak; live: LiveCoaching; onTick: () => void; onFive: (five: string[] | null) => void;
  onFinal: () => void; reducedMotion: boolean;
  onWorkload?: (plan: FixtureWorkload) => void;
  onTactics: (tactics: TacticalSettings) => void; exportSave: () => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(() => playbackSpeed(readLocalPreference(playbackPreference)));
  const timing = playbackSpeeds[speed];
  const [highlights, setHighlights] = useState(false);
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [cursor, setCursor] = useState({ minute: -1, count: 0 });
  const [periodView, setPeriodView] = useState(-1);
  const [workloadPlayer, setWorkloadPlayer] = useState('');
  const time = liveTime(live);
  const warning = !time.remaining;
  const foulBucket = teamFoulBucket(time.index);
  const teamFouls = live.teamFouls;
  const adjustment = previewLiveAdjustment(match, live);
  const play = playbookCall(live.tactics.setPlay);
  const coach = match[live.sides].preparation?.playCoach;
  const five = selectLiveFive(match, live, live.sides);
  const pair = play ? livePlayPair(play, match[live.sides].team.roster, five, live.tactics) : undefined;
  const candidates = eligibleLivePlayers(match, live);
  const limits = activeWorkload(match, live, live.sides);
  const minutes = limits ? liveMinutesPlayed(live, live.sides) : null;
  const regulation = quarterLength(live.rules) * regulationPeriods(live.rules);
  const strain = match.onCourtFatigue ? liveStrainForNextMinute(live, live.sides) : undefined;
  const personalCounts = (['home', 'away'] as const).flatMap((end) => match[end].team.roster.map((player) =>
    ({ player, team: match[end].team.shortName, count: playerFoulCount(live.personalFouls, end, player.id) })))
    .filter(({ count }) => count > 0).sort((a, b) => b.count - a.count);
  const shown = periodView < 0 ? time.index : periodView;
  const batch = live.lastMinute;
  const length = batch?.events.length ?? 0;
  const revealed = cursor.minute !== time.total || reduced || reducedMotion ? length : Math.min(length, cursor.count);
  const hidden = length - revealed;
  const animating = hidden > 0;
  const displayed = batch && animating ? revealedScore(batch, revealed) : time;
  const feed = live.feed.slice(0, live.feed.length - hidden).filter((line) => line.startsWith(livePeriodLabel(shown) + ' ')
    && (!highlights || /Coaching change:|workload exception|Workload cap:|ends ·|scores|makes|steals|turns it over|blocks|foul/i.test(line)));
  function advance() {
    setCursor({ minute: time.total + 1, count: 0 });
    if (time.remaining === 1) setPlaying(false);
    onTick();
  }
  useEffect(() => {
    if (!animating) return;
    const timer = window.setTimeout(() => setCursor((value) => ({ ...value, count: value.count + 1 })), timing.event);
    return () => window.clearTimeout(timer);
  }, [animating, timing.event, revealed]);
  useEffect(() => {
    if (!playing || animating || !time.remaining) return;
    const timer = window.setTimeout(() => {
      setCursor({ minute: time.total + 1, count: 0 });
      if (time.remaining === 1) setPlaying(false);
      onTick();
    }, reduced || reducedMotion ? timing.grouped : timing.gap);
    return () => window.clearTimeout(timer);
  }, [playing, onTick, timing, reduced, reducedMotion, time.remaining, time.total, animating]);
  function start() {
    setPeriodView(-1);
    if (warning) advance();
    setPlaying(true);
  }
  function pause() {
    setPlaying(false);
    setCursor({ minute: -1, count: 0 });
  }
  return <article className="panel live-coaching" aria-labelledby="live-game-title">
    <p className="eyebrow">Live coaching</p>
    <h1 id="live-game-title">{time.finished && !animating ? 'Full time' : warning && !animating ? (time.index === 1 ? 'Half-time' : `End of ${livePeriodLabel(time.index)}`) : livePeriodLabel(time.index)}</h1>
    {match.neutralVenue && <p className="muted">Neutral court · Neither club has home advantage.</p>}
    <div className="live-clock-controls">
      <p className="muted">{displayMatchClock(time.remaining, animating ? revealed : length, length)} on the game clock · {animating ? 'Showing plays' : time.finished ? 'Final score' : playing ? 'Playing' : 'Paused'}</p>
      <label>Playback speed <select aria-label="Playback speed" value={speed} onChange={(e) => {
        const next = playbackSpeed(e.target.value);
        setSpeed(next);
        writeLocalPreference(playbackPreference, next);
      }}>
        {Object.keys(playbackSpeeds).map((name) => <option key={name}>{name}</option>)}
      </select></label>
    </div>
    <div className="halftime-scoreboard" aria-label="Live score">
      {([[match.home.team.name, displayed.home], [match.away.team.name, displayed.away]] as const).map(([name, score]) =>
        <div className="halftime-score" key={name}><span>{name}</span><strong>{score}</strong></div>)}
    </div>
    {teamFouls && !animating && <div className="tactics-summary-row" aria-label="Team fouls and bonus">
      <span>{time.index >= 4 && !live.rules ? 'Q4 + overtime' : livePeriodLabel(time.index)} team fouls</span>
      {(['home', 'away'] as const).map((side) => {
        const count = live.rules ? (live.nablPenalty?.counts[side] ?? 0) : teamFouls[side][foulBucket];
        const inBonus = live.rules ? count >= (time.index < 4 ? 4 : 3) || (time.remaining <= 2 && (live.nablPenalty?.late[side] ?? 0) >= 1) : count >= teamFoulLimit;
        return <span key={side}>{match[side].team.name}: {count}{inBonus ? ' · Opponent in bonus' : ''}</span>;
      })}
    </div>}
    {live.personalFouls && !animating && <div className="tactics-summary-row" role="group" aria-label="Personal fouls">
      {personalCounts.length ? personalCounts.map(({ player, team, count }) =>
        <span key={player.id}>{player.name} ({team}): {count} PF{count === foulOutAt(live) ? ' · Fouled out'
          : count === foulOutAt(live) - 1 ? ' · One from fouling out' : ''}</span>) : <span>No personal fouls yet</span>}
    </div>}
    <div className="tactics-summary-row" aria-label="Quarter scoring">
      {live.periods.map((p, i) => <span key={i}>{livePeriodLabel(i)}: {p.homeScore - (i === time.index ? time.home - displayed.home : 0)}–{p.awayScore - (i === time.index ? time.away - displayed.away : 0)}</span>)}
    </div>
    <div className="option-row">
      {time.finished && !animating ? <button className="primary-action" onClick={onFinal}>View Results</button>
        : <button className="primary-action" onClick={playing || animating ? pause : start}>
          {playing || animating ? 'Pause and Coach' : warning ? `Start ${livePeriodLabel(time.index + 1)}` : time.total ? 'Resume Play' : 'Tip Off'}
        </button>}
      {!time.finished && <button className="secondary-action" disabled={playing || animating} onClick={advance}>{warning ? 'Advance to next period' : 'Play Next Minute'}</button>}

    </div>
    <p className="muted">Playback speed changes how quickly you watch, not the result or tactical pace. The game pauses at each quarter break. Changes take effect next minute.</p>
    <div className="result-grid">
      <fieldset className="panel" disabled={playing || animating || time.finished}>
        <legend>Lineup for the next minute</legend>
        <p className="muted">{live.manualFive ? 'Manual five' : 'Automatic rotation'} · Match only</p>
        {strain && <p className="muted" aria-label="Court fatigue">Court fatigue shows the temporary rating loss. Bench minutes and breaks reduce it.</p>}
        {five.map((id, i) => <label key={i}>Slot {i + 1} <select aria-label={`Slot ${i + 1}`} value={id} onChange={(e) => onFive(five.map((p, index) => index === i ? e.target.value : p))}>
          {candidates.filter((p) => p.id === id || !five.includes(p.id)).map((p) =>
            <option key={p.id} value={p.id} disabled={Boolean(limits && p.id !== id && setLiveFive(match, live, five.map((other, index) => i === index ? p.id : other)) === live)}>{p.name} · {p.position}{live.personalFouls && !animating ? ` · ${playerFoulCount(live.personalFouls, live.sides, p.id)} PF` : ''}{p.injury ? ' · Injured' : ''}{strain && !animating ? ` · −${courtRatingLoss(p, strain[p.id] ?? 0).toFixed(1)} rating from fatigue` : ''}</option>)}
        </select></label>)}
        {limits && onWorkload && <details>
          <summary>Adjust minutes limits</summary>
          <p className="muted">Changes apply only to this game and return the lineup to automatic. Clear a limit to remove it. Medical limits remain in effect.</p>
          <label>Player <select value={workloadPlayer} onChange={(e) => setWorkloadPlayer(e.target.value)}>
            <option value="">Choose a player</option>
            {match[live.sides].team.roster.map((p) => <option key={p.id} value={p.id}>{p.name} · {minutes?.get(p.id) ?? 0} min
              {Number.isFinite(workloadLimit(p, limits)) ? ` / ${workloadLimit(p, limits)} cap` : ''}</option>)}
          </select></label>
          {workloadPlayer && <label>Match cap <input key={workloadPlayer} type="number" step={1}
            min={minutes?.get(workloadPlayer) ?? 0} max={Math.max(regulation, minutes?.get(workloadPlayer) ?? 0)}
            placeholder="Auto" value={limits[workloadPlayer] ?? ''} onChange={(e) => {
              const next = { ...limits };
              if (!e.target.value) delete next[workloadPlayer];
              else if (e.target.validity.valid) next[workloadPlayer] = Number(e.target.value);
              else return;
              onWorkload(next);
            }} /></label>}
          {workloadPlayer &&
            <button className="secondary-action" onClick={() => onWorkload({ ...limits, [workloadPlayer]: minutes?.get(workloadPlayer) ?? 0 })}>Rest for the remaining game</button>}
        </details>}
        {live.workloadExceptions?.filter((row) => row.side === live.sides).map((row) =>
          <p role="status" className="muted" key={`${row.playerId}-${row.cause}-${row.cap}`}>{row.cause}: {row.playerName} played {row.minutes} minutes on a {row.cap}-minute limit.</p>)}
        <button className="secondary-action" disabled={!live.manualFive} onClick={() => onFive(null)}>Use Auto-Rotation</button>
      </fieldset>
      <fieldset className="panel" disabled={playing || animating || time.finished}>
        <legend>Tactics for the next minute or quarter</legend>
        {live.adjustment && <p className="muted" role="status" aria-label="Plan familiarity">
          {adjustment.attack || adjustment.defence
            ? `Adjusting: ${[adjustment.attack ? `offence ${adjustment.attack} min` : '', adjustment.defence ? `defence ${adjustment.defence} min` : ''].filter(Boolean).join(' · ')}. Execution takes a temporary hit.`
            : 'Settled plan. Unfamiliar changes take time to bed in; the opening plan and your coach’s preferred set play are familiar.'}
        </p>}
        <label>Pace <select aria-label="Pace" value={live.tactics.pace} onChange={(e) => onTactics({ ...live.tactics, pace: e.target.value as TacticalSettings['pace'] })}>
          {tacticOptions.pace.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Offence <select aria-label="Offence" value={live.tactics.offensiveFocus} onChange={(e) => onTactics({ ...live.tactics, offensiveFocus: e.target.value as TacticalSettings['offensiveFocus'] })}>
          {tacticOptions.offensiveFocus.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Defence <select aria-label="Defence" value={live.tactics.defensiveStyle} onChange={(e) => onTactics({ ...live.tactics, defensiveStyle: e.target.value as TacticalSettings['defensiveStyle'] })}>
          {tacticOptions.defensiveStyle.map((x) => <option key={x}>{x}</option>)}</select></label>
        {match.playbookEnabled && <label>Set play <select aria-label="Set play" value={play ?? ''} onChange={(event) => {
          const setPlay = playbookCall(event.target.value);
          const next = { ...live.tactics };
          if (setPlay) next.setPlay = setPlay;
          else delete next.setPlay;
          onTactics(next);
        }}>
          <option value="">No set play</option>
          {setPlays.map((name) => <option key={name}>{name}</option>)}
        </select><span className="muted">{play ? playNotes[play].fit : coach ? `${coach.name} favours ${coach.preferredPlay}.` : 'Use your standard offence.'}</span></label>}
        {match.playbookEnabled && play && !playing && !animating && !time.finished && <p className="muted" role="status" aria-label="Set-play lineup fit">
          {pair ? `Pair on court next minute: ${pair.handler.name} → ${pair.receiver.name}.`
            : `No matching pair in this five. Look for ${playNotes[play].fit}.`}
        </p>}
        <label>Rebounding <select aria-label="Rebounding" value={live.tactics.reboundingFocus} onChange={(e) => onTactics({ ...live.tactics, reboundingFocus: e.target.value as TacticalSettings['reboundingFocus'] })}>
          {tacticOptions.reboundingFocus.map((x) => <option key={x}>{x}</option>)}</select></label>
      </fieldset>
    </div>
    <section aria-label="Play by play">
      <h2>Play by play</h2>
      <label><input type="checkbox" checked={highlights} onChange={(e) => setHighlights(e.target.checked)} /> Key plays only</label>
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
