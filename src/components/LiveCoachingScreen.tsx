import { LiveCourt } from './LiveCourt';
import { MatchView } from './MatchView';
import { chooseDimension, openingDimension, type CourtView } from './courtDimension';
import { realTime } from './realTime';
import { competitionAt } from '../data/competitions';
import { linesFor } from '../game/courtLines';
import { transition } from '../game/courtMotion';
import { usePlayClock } from './usePlayClock';
import { courtFrames } from '../game/courtTape';
import { timedFrames, timedLines } from '../game/matchClock';
import { RunningClock } from './RunningClock';
import { isCourtHighlight } from '../game/courtHighlights';
import { coveragePreference, courtCoverage, movementTime, nextCourtBeat, rest, settledCursor, type Coverage } from '../game/courtPlayback';
import { LeadTrack, TipOff } from './Broadcast';
import { MatchAudio } from './MatchAudio';
import type { SoundPreferences } from '../game/presentationPreferences';
import { intervalRead, margins } from '../game/broadcast';
import { ArrowRight, Hand, ListOrdered, Pause, Play, SkipForward, SlidersHorizontal, UsersRound } from 'lucide-react';
import { MatchVenueHeader } from './MatchVenueHeader';
import { LivePeriodScores } from './LivePeriodScores';
import { type FixtureWorkload, workloadLimit } from '../game/fixtureWorkload';
import { PlayerPortrait } from './PlayerPortrait';
import { MatchScoreboard } from './MatchScoreboard';
import { isCollegeRules, isNABLRules, quarterLength, regulationPeriods } from '../game/competitionRules';
import { collegeBonus, playerFoulCount, teamFoulBucket, teamFoulLimit } from '../game/liveTeamFouls';
import { displayMatchClock, matchRates, playbackPreference, playbackSpeed, playbackSpeeds } from '../game/liveMatchSettings';
import { readLocalPreference, writeLocalPreference } from '../game/localSave';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gameSoFar } from '../game/courtSummary';
import { canCallTimeout, staffTalk, timeoutsLeft, type TimeoutTalk } from '../game/timeouts';
import { TimeoutDesk } from './TimeoutDesk';
import { activeWorkload, callTimeout, dueTimeouts, liveMinutesPlayed, eligibleLivePlayers, foulOutAt, livePeriodLabel, liveStrainForNextMinute, liveTime, previewLiveAdjustment, revealedScore, selectLiveFive, setLiveFive, type LiveCoaching } from '../game/liveCoaching';
import { courtRatingLoss } from '../game/matchWorkload';
import type { MatchAtBreak } from '../game/simulateGame';
import { setPlays, tacticOptions, type TacticalSettings } from '../game/tactics';
import { livePlayPair, playbookCall, playNotes } from '../game/playbook';

export function LiveCoachingScreen({ match, live, onTick, onFive, onTactics, onTimeouts, onWorkload, exportSave, onFinal, reducedMotion, sound, onSound }: {
  match: MatchAtBreak; live: LiveCoaching; onTick: (timeout?: TimeoutTalk) => void; onTimeouts: (staff: boolean) => void; onFive: (five: string[] | null) => void;
  onFinal: () => void; reducedMotion: boolean;
  sound: SoundPreferences; onSound: (value: SoundPreferences) => void;
  onWorkload?: (plan: FixtureWorkload) => void;
  onTactics: (tactics: TacticalSettings) => void; exportSave: () => void;
}) {
  const desk = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const controls = desk.current;
    const board = controls?.querySelector<HTMLElement>('.broadcast-board');
    if (!controls || !board) return;
    // On phones only the score sticks. On TV the entire control bar can wrap.
    const observer = new ResizeObserver(() => {
      const height = controls.offsetHeight || board.offsetHeight;
      controls.parentElement?.style.setProperty('--broadcast-clearance', (height + 12) + 'px');
    });
    observer.observe(controls);
    observer.observe(board);
    return () => observer.disconnect();
  }, []);
  const [playback, setPlayback] = useState<'paused' | 'minute' | 'playing'>('paused');
  const [highlights, setHighlights] = useState(false);
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  const [coverage, setCoverage] = useState(() => courtCoverage(readLocalPreference(coveragePreference)));
  function changeCoverage(next: Coverage) { setCoverage(next); writeLocalPreference(coveragePreference, next); }
  const [dimension, setDimension] = useState(() => openingDimension(reduced || reducedMotion));
  const view: CourtView = [dimension, (next, chosen) => { if (chosen) chooseDimension(next); setDimension(next); }];
  // Until someone picks a speed, the 3D match runs in real time and the 2D court at its usual pace.
  const [picked, setPicked] = useState(() => readLocalPreference(playbackPreference));
  const running = coverage === 'match';
  const speed = playbackSpeed(picked, dimension === '3d' || running ? 'Real time' : 'Medium');
  const timing = playbackSpeeds[speed];
  const frames = useMemo(() => courtFrames(live.court, live.feed), [live.court, live.feed]);
  // With the clock running, every play has its own time on it and so does its line.
  const timed = useMemo(() => running ? timedFrames(live.court, frames, live.feed, live.rules) : frames, [running, live.court, live.feed, live.rules, frames]);
  const told = useMemo(() => running ? timedLines(live.feed, timed) : live.feed, [running, live.feed, timed]);
  const [periodView, setPeriodView] = useState(-1);
  const [workloadPlayer, setWorkloadPlayer] = useState('');
  const time = liveTime(live);
  const warning = !time.remaining;
  const college = isCollegeRules(live.rules);
  const nabl = isNABLRules(live.rules);
  const periodName = (index: number) => livePeriodLabel(index, live.rules);
  const foulBucket = college ? Math.min(time.index, 1) : teamFoulBucket(time.index);
  const teamFouls = live.teamFouls;
  const play = playbookCall(live.tactics.setPlay);
  const coach = match[live.sides].preparation?.playCoach;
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
  const quiet = reduced || reducedMotion;
  const [cursor, setCursor] = useState(() => settledCursor(time.total, length, frames, coverage, live.rules));
  const revealed = cursor.minute !== time.total || quiet ? length : Math.min(length, cursor.count);
  // Grouped playback commits the whole minute, including when motion is restored mid-match.
  useLayoutEffect(() => {
    if (quiet) setCursor(settledCursor(time.total, length, frames, coverage, live.rules));
  }, [quiet, time.total, length, frames, coverage, live.rules]);
  const hidden = length - revealed;
  const animating = hidden > 0;
  const inFlight = animating && cursor.inFlight;
  const watching = playback === 'playing' || (playback === 'minute' && animating);
  // The result is settled as soon as the last minute is worked out. Nothing may show it before that minute has been watched.
  const over = time.finished && !animating;
  const displayed = batch && animating ? revealedScore(batch, revealed) : time;
  const atBreak = warning && !animating;
  // ---- Timeouts. One asked for while a minute is on is taken at the end of it, like a request at the scorer's table.
  const [asked, setAsked] = useState(false), [said, setSaid] = useState<TimeoutTalk>();
  const book = live.timeouts, rival = live.sides === 'home' ? 'away' : 'home';
  const now = { rules: live.rules, ...time }, left = { home: book ? timeoutsLeft(book.used.home, now) : 0, away: book ? timeoutsLeft(book.used.away, now) : 0 };
  const mayCall = !!book && !book.staff && !time.finished && canCallTimeout(book, live.sides, now, live.periods.at(-1)!.minutes);
  const calling = asked && mayCall, ahead = live.sides === 'home' ? time.home - time.away : time.away - time.home;
  const suggested = staffTalk(now, ahead), talk = said ?? suggested;
  // Their coach works it out from the match alone, so it is known when the last play is over.
  const theirs = !!book && !book.staff && !animating && dueTimeouts(match, live).some(({ side }) => side === rival);
  const stopped = !watching && !animating && (calling || theirs);
  // While the game is stopped the next minute is planned as it will be after the talk.
  const planned = calling && stopped ? callTimeout(match, live, talk) : live;
  const adjustment = previewLiveAdjustment(match, planned);
  const five = selectLiveFive(match, planned, live.sides);
  const pair = play ? livePlayPair(play, match[live.sides].team.roster, five, live.tactics) : undefined;
  let periodTitle = periodName(time.index);
  if (atBreak) {
    periodTitle = time.index + 1 === regulationPeriods(live.rules) / 2 ? 'Half-time' : `End of ${periodTitle}`;
    if (time.finished) periodTitle = 'Full time';
  }
  const clock = displayMatchClock(time.remaining, revealed, length);
  const visibleCount = live.feed.length - hidden;
  // Only what has been shown counts: a run is mentioned when the player has seen it.
  const run = useMemo(() => book && !book.staff ? gameSoFar(frames.filter(({ index }) => index < visibleCount)).run : undefined, [book, frames, visibleCount]);
  const urged = mayCall && !theirs && !!run && run.side === rival && run.points >= 7;
  const pips = (end: 'home' | 'away') => book && !over ? { left: left[end], of: timeoutsLeft([], now) } : undefined;
  const periodPrefix = periodName(shown) + ' ';
  // A separate text filter lets a GM see the whole log while the court
  // plays highlights. Keep coaching and period messages without court frames.
  const routine = useMemo(() => new Set(frames.filter(frame => !isCourtHighlight(frame,live.rules))
    .map(frame => frame.index)), [frames,live.rules]);
  const feed = [];
  for (let index = visibleCount - 1; index >= 0; index--) {
    const line = told[index];
    if (!line.startsWith(periodPrefix)) continue;
    const legacy = !frames.length || index < frames[0].index;
    if (!highlights || (legacy ? /Coaching change:|workload exception|Workload cap:|ends ·|scores|makes|steals|turns it over|blocks|foul/i.test(line)
      : !routine.has(index))) {
      feed.push({ line, index });
    }
  }

  const previousCount = useRef(visibleCount);
  const newestPlay = useRef<HTMLLIElement>(null);
  const intervalBanner = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const advanced = visibleCount > previousCount.current;
    previousCount.current = visibleCount;
    if (quiet || !advanced) return;
    // Stable sequence numbers keep replays and filter changes separate from an arriving play.
    const row = newestPlay.current;
    const banner = intervalBanner.current;
    row?.classList.add('play-arrival');
    banner?.classList.add('period-arrival');
    return () => {
      row?.classList.remove('play-arrival');
      banner?.classList.remove('period-arrival');
    };
  }, [visibleCount, quiet]);

  function advance(mode: 'playing' | 'minute' = 'minute') {
    setPlayback(time.remaining === 1 ? 'minute' : mode);
    setCursor({ ...cursor, minute: time.total + 1, count: 0, inFlight: false });
    onTick(calling ? talk : undefined);
    setAsked(false);
    setSaid(undefined);
  }
  const starters = live.starters.home.length ? live.starters : { home: selectLiveFive(match, live, 'home'), away: selectLiveFive(match, live, 'away') };
  // A play keeps its own length while it is shown, so whoever is still moving after it, such as a referee, keeps the same pace.
  const shownClock = (running || speed === 'Real time') && timed[cursor.position]
    ? realTime(transition(timed, cursor.position, cursor.previous, starters, regulationPeriods(live.rules) / 2, linesFor(competitionAt(match.home.team.id, live.rules)))) : undefined;
  const playClock = inFlight ? shownClock : undefined;
  const beat = animating ? nextCourtBeat(cursor, timed, live.feed.length - length, length, coverage, speed, live.rules, playClock?.seconds) : null;
  // The last play shown, or the one on the floor now, says what the clock reads.
  const shownBeat = running && !quiet && time.total ? timed[cursor.position]?.beat : undefined;
  const step = [time.total, revealed, inFlight, quiet].join('/');
  const gone = usePlayClock(step, watching && (animating || time.remaining > 0), beat?.duration ?? (quiet ? timing.grouped : shownBeat ? rest(timed[cursor.position], undefined, false, coverage, speed) : timing.gap), () => {
    if (beat) setCursor(beat.next);
    else if (calling || theirs) setPlayback('paused');
    else advance('playing');
  }, playClock);

  // Tip-off brings the score to the top. This waits for the choice of view to go, or the browser keeps the old place.
  const waiting = time.total === 0 && !animating;
  const waited = useRef(waiting);
  useLayoutEffect(() => {
    if (waited.current && !waiting && desk.current && desk.current.getBoundingClientRect().top > 0) {
      desk.current.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    waited.current = waiting;
  }, [waiting]);

  function start() {
    setPeriodView(-1);
    if (atBreak || stopped || !time.total) advance('playing');
    else setPlayback(warning ? 'minute' : 'playing');
  }
  return <article className="panel live-coaching" aria-labelledby="live-game-title" data-reduced-motion={quiet}>
    <MatchVenueHeader title="Match night" grade={match.presentation?.grade} home={match.home.team} neutral={match.neutralVenue} rules={live.rules} />
    <div ref={desk} className="broadcast-desk">
      <MatchScoreboard label="Live score" home={{ team: match.home.team, score: displayed.home, timeouts: pips('home') }}
        away={{ team: match.away.team, score: displayed.away, timeouts: pips('away') }}
        animateScores={!quiet}>
        <h1 id="live-game-title">{periodTitle}</h1>
        {shownBeat && !atBreak ? <RunningClock beat={shownBeat} moving={inFlight} ticking={watching} gone={gone} /> : <strong aria-label={`${clock} on the game clock`}>{clock}</strong>}
        <span className="broadcast-state" data-playing={watching}>{time.finished && atBreak ? 'Final score' : watching ? 'Playing' : atBreak ? 'Interval' : stopped ? 'Timeout' : 'Paused'}</span>
      </MatchScoreboard>
      <div className="live-clock-controls">
        <div className="option-row">
          {over ? <button className="primary-action" data-controller-primary onClick={onFinal}><ArrowRight aria-hidden="true" /> View Results</button>
            : <button className="primary-action" data-controller-primary="press" onClick={watching ? () => setPlayback('paused') : start}>
              {watching ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {watching ? 'Pause and Coach' : atBreak ? `Start ${periodName(time.index + 1)}` : stopped ? 'Back to Play' : time.total ? 'Resume Play' : 'Tip Off'}
            </button>}
          {!over && <button className="secondary-action" disabled={watching}
            onClick={() => animating ? setPlayback('minute') : advance()}>
            <SkipForward aria-hidden="true" /> {animating && !watching ? 'Finish this minute' : atBreak ? 'Advance to next period' : 'Play Next Minute'}
          </button>}
          {book && !book.staff && time.total > 0 && !atBreak && <button type="button" className="timeout-button" aria-pressed={calling} data-urged={urged && !calling}
            disabled={!mayCall || theirs} title={mayCall ? undefined : left[live.sides] ? 'The period is about to end.' : 'No timeouts left to use now.'}
            onClick={() => {
              setAsked(!calling);
              if (!calling && animating && !watching) setPlayback('minute');
            }}>
            <Hand aria-hidden="true" /> {calling && !stopped ? 'Timeout next' : 'Timeout'} <b aria-label={`${left[live.sides]} left`}>{left[live.sides]}</b>
          </button>}
        </div>
        <label>Playback speed <select aria-label="Playback speed" value={speed} onChange={(e) => {
          const next = playbackSpeed(e.target.value);
          setPicked(next);
          writeLocalPreference(playbackPreference, next);
        }}>
          {(Object.keys(playbackSpeeds) as (keyof typeof playbackSpeeds)[]).map((name) => <option key={name} value={name}>{running && name !== 'Real time' ? `${matchRates[name]}× real time` : name}</option>)}
        </select></label>
        <MatchAudio frames={frames} shown={quiet ? undefined : frames[cursor.position]} visibleCount={visibleCount} watching={watching}
          minute={time.total} atBreak={atBreak} finished={time.finished} home={displayed.home} away={displayed.away} grouped={quiet}
          neutral={match.neutralVenue} grade={match.presentation?.grade} sound={sound} onSound={onSound} />
        {!over && <nav className="coaching-hint" aria-label="Coaching controls">{watching
          ? <span role={calling || urged ? 'status' : undefined}>{calling ? 'Timeout at the end of this minute.' : urged ? `They are on a ${run!.points}–0 run. A timeout would settle your team.` : 'Pause to make substitutions or change tactics.'}</span>
          : <><a href="#live-lineup" aria-label="lineup"><UsersRound aria-hidden="true" /> Lineup</a>
            <a href="#live-tactics" aria-label="tactics"><SlidersHorizontal aria-hidden="true" /> Tactics</a></>}</nav>}
      </div>
    </div>
    {stopped && <TimeoutDesk caller={match[theirs ? rival : live.sides].team.name} mine={!theirs} left={left[live.sides] - 1} talk={talk} suggested={suggested}
      onTalk={setSaid} onCancel={() => { setAsked(false); setSaid(undefined); }} />}
    {waiting && <MatchView dimension={dimension} onDimension={next => view[1](next, true)}
      coverage={coverage} onCoverage={changeCoverage} speed={speed} quiet={quiet} minutes={regulation} />}
    <LiveCourt match={match} live={live} onFive={onFive} visibleCount={visibleCount} paused={playback === 'paused'}
      frames={frames} timed={timed} told={told} position={cursor.position} previous={cursor.previous} inFlight={inFlight}
      coverage={coverage} onCoverage={changeCoverage} view={view} clock={playClock} starters={starters}
      locked={watching || animating || over} quiet={quiet}
      duration={movementTime(frames[cursor.position], coverage, speed, shownClock?.seconds)} pause={() => setPlayback('paused')} />
    {time.total === 0 ? <TipOff match={match} live={live} /> :
      <LeadTrack home={match.home.team} away={match.away.team}
        points={margins(live.periods.slice(0,-1).map((period,i) => ({ ...period, label: periodName(i) })),
          { ...displayed, label: periodName(time.index) })} />}
    {atBreak && !time.finished && <p className="interval-read">
      <strong>Coach’s read · </strong>{intervalRead(displayed.home, displayed.away, live.sides === 'home')}
    </p>}
    {match.neutralVenue && <p className="muted">Neutral court · Neither club has home advantage.</p>}
    {atBreak && !time.finished && <p className="broadcast-break" role="status" ref={intervalBanner} key={time.index}>
      <strong>{periodName(time.index)} complete</strong> · Set the lineup and tactics for {periodName(time.index + 1)}.
    </p>}
    <div className="live-game-evidence">
      <section className="broadcast-feed" aria-label="Play by play">
        <div className="broadcast-feed-header">
          <h2><ListOrdered aria-hidden="true" /> Play by play</h2>
          <label><input type="checkbox" checked={highlights} onChange={(e) => setHighlights(e.target.checked)} /> Key plays only</label>
          <label>Period <select aria-label="Period" value={periodView} onChange={(e) => setPeriodView(Number(e.target.value))}>
            <option value={-1}>Current period</option>
            {live.periods.map((_, i) => <option key={i} value={i}>{periodName(i)}</option>)}
          </select></label>
        </div>
        {feed.length ? <ol className="live-feed" tabIndex={0}>{feed.map(({ line, index }, position) => {
          const stamp = /^(\S+ · \d+:\d{2}|\S+ ends) · (.+)$/.exec(line);
          // Archived play-by-play is saved as text. Match the engine's two scoring descriptions.
          const points = /\) (?:scores ([23])\b|makes ([1-3])\/\d+ free throws\.)/.exec(line);
          return <li key={index} ref={index === visibleCount - 1 ? newestPlay : undefined}>
            <div className="broadcast-event-time">{position === 0 && <small>Latest</small>}{stamp?.[1]}</div>
            <span>{points && <b className="feed-points" aria-hidden="true">+{points[1] ?? points[2]}</b>}{stamp ? stamp[2] : line}</span>
          </li>;
        })}</ol>
          : <p className="muted">{time.total === 0 && !animating ? "Waiting for tip-off." : highlights ? "No key plays in this period yet." : "No plays in this period yet."}</p>}
      </section>
      <LivePeriodScores live={live} totals={time} displayed={displayed} home={match.home.team} away={match.away.team} />
    </div>
    <div className="result-grid">
      <fieldset className="panel" disabled={watching || over}>
        <legend id="live-lineup" tabIndex={-1}>Lineup for the next minute</legend>
        <p className="muted">{live.manualFive ? 'Manual five' : 'Automatic rotation'} · Match only</p>
        {five.map((id, i) => {
          const player = candidates.find(candidate => candidate.id === id);
          return <label key={i} className="live-five-slot">
            {player && <PlayerPortrait player={player} team={match[live.sides].team} kitSide={match.kits?.[live.sides] ?? live.sides} compact decorative />}
            <span className="live-slot-caption"><strong>{player?.position}</strong> Slot {i + 1}</span>
            <select aria-label={`Slot ${i + 1}`} value={id} onChange={event => onFive(five.map((other, index) => index === i ? event.target.value : other))}>
              {candidates.filter(p => p.id === id || !five.includes(p.id)).map(p =>
                <option key={p.id} value={p.id} disabled={Boolean(limits && p.id !== id && setLiveFive(match, live, five.map((other, index) => i === index ? p.id : other)) === live)}>
                  {p.name} · {p.position}{p.id !== id ? ' · Bench' : ''}
                  {live.personalFouls && !animating ? ` · ${playerFoulCount(live.personalFouls, live.sides, p.id)} PF` : ''}
                  {p.injury ? ' · Injured' : ''}
                  {strain && !animating && courtRatingLoss(p, strain[p.id] ?? 0) >= .05 ? ` · −${courtRatingLoss(p, strain[p.id] ?? 0).toFixed(1)} rating from fatigue` : ''}
                </option>)}
            </select>
          </label>;
        })}
        {strain && <p className="muted" aria-label="Court fatigue">Fatigue temporarily lowers ratings. Rest on the bench or during breaks.</p>}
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
      <fieldset className="panel" disabled={watching || over}>
        <legend id="live-tactics" tabIndex={-1}>Tactics for the next minute</legend>
        {live.adjustment && <p className="muted" role="status" aria-label="Plan familiarity">
          {adjustment.attack || adjustment.defence
            ? `Adjusting: ${[adjustment.attack ? `offence ${adjustment.attack} min` : '', adjustment.defence ? `defence ${adjustment.defence} min` : ''].filter(Boolean).join(' · ')}. Execution takes a temporary hit.`
            : 'Settled plan. Unfamiliar changes take time to bed in; the opening plan and your coach’s preferred set play are familiar.'}
        </p>}
        {book && <label>Timeouts <select aria-label="Timeouts" value={book.staff ? 'staff' : 'manager'} onChange={(e) => { setAsked(false); onTimeouts(e.target.value === 'staff'); }}>
          <option value="manager">I call them</option><option value="staff">My staff call them</option></select></label>}
        <label>Pace <select aria-label="Pace" value={live.tactics.pace} onChange={(e) => onTactics({ ...live.tactics, pace: e.target.value as TacticalSettings['pace'] })}>
          {tacticOptions.pace.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Offence <select aria-label="Offence" value={live.tactics.offensiveFocus} onChange={(e) => onTactics({ ...live.tactics, offensiveFocus: e.target.value as TacticalSettings['offensiveFocus'] })}>
          {tacticOptions.offensiveFocus.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Defence <select aria-label="Defence" value={live.tactics.defensiveStyle} onChange={(e) => onTactics({ ...live.tactics, defensiveStyle: e.target.value as TacticalSettings['defensiveStyle'] })}>
          {tacticOptions.defensiveStyle.map((x) => <option key={x}>{x}</option>)}</select></label>
        {match.playbookEnabled && <label className="live-set-play">Set play <select aria-label="Set play" value={play ?? ''} onChange={(event) => {
          const setPlay = playbookCall(event.target.value);
          const next = { ...live.tactics };
          if (setPlay) next.setPlay = setPlay;
          else delete next.setPlay;
          onTactics(next);
        }}>
          <option value="">No set play</option>
          {setPlays.map((name) => <option key={name}>{name}</option>)}
        </select><span className="muted">{play ? playNotes[play].fit : coach ? `${coach.name} favours ${coach.preferredPlay}.` : 'Use your standard offence.'}</span></label>}
        {match.playbookEnabled && play && !watching && !over && <p className="muted" role="status" aria-label="Set-play lineup fit">
          {pair ? `Pair on court next minute: ${pair.handler.name} → ${pair.receiver.name}.`
            : `No matching pair in this five. Look for ${playNotes[play].fit}.`}
        </p>}
        <label>Rebounding <select aria-label="Rebounding" value={live.tactics.reboundingFocus} onChange={(e) => onTactics({ ...live.tactics, reboundingFocus: e.target.value as TacticalSettings['reboundingFocus'] })}>
          {tacticOptions.reboundingFocus.map((x) => <option key={x}>{x}</option>)}</select></label>
      </fieldset>
    </div>
    {(teamFouls || live.personalFouls) && <details className="broadcast-stats"><summary>Fouls and bonus</summary>
      {teamFouls && !animating && <div className="tactics-summary-row" aria-label="Team fouls and bonus">
        <span>{time.index >= 4 && !live.rules ? 'Q4 + overtime' : college && time.index >= 2 ? 'H2 + overtime' : periodName(time.index)} team fouls</span>
        {(['home', 'away'] as const).map((side) => {
          const count = nabl ? (live.nablPenalty?.counts[side] ?? 0) : teamFouls[side][foulBucket];
          const inBonus = nabl ? count >= (time.index < 4 ? 4 : 3) || (time.remaining <= 2 && (live.nablPenalty?.late[side] ?? 0) >= 1) : college ? collegeBonus(count, null).attempts > 0 : count >= teamFoulLimit;
          return <span key={side}>{match[side].team.name}: {count}{inBonus ? ' · Opponent in bonus' : ''}</span>;
        })}
      </div>}
      {live.personalFouls && !animating && <div className="tactics-summary-row" role="group" aria-label="Personal fouls">
        {personalCounts.length ? personalCounts.map(({ player, team, count }) =>
          <span key={player.id}>{player.name} ({team}): {count} PF{count === foulOutAt(live) ? ' · Fouled out'
            : count === foulOutAt(live) - 1 ? ' · One from fouling out' : ''}</span>) : <span>No personal fouls yet</span>}
      </div>}
      {animating && <p className="muted">Foul totals update after this minute.</p>}
    </details>}
    <button className="secondary-action" onClick={exportSave}>Export Save</button>
  </article>;
}
