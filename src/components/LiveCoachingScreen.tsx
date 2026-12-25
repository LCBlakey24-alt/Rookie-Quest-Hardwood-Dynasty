import { captureCameras, historicalCameraCapture } from '../game/broadcastEquipment';
import { LiveCourt } from './LiveCourt';
import { MatchView } from './MatchView';
import { chooseDimension, openingDimension, savedLite, saveLite, type CourtView } from './courtDimension';
import { realTime } from './realTime';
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
import { ArrowRight, ListOrdered, Pause, Play, SkipForward, SlidersHorizontal, UsersRound } from 'lucide-react';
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
import { activeWorkload, liveMinutesPlayed, eligibleLivePlayers, foulOutAt, livePeriodLabel, liveStrainForNextMinute, liveTime, previewLiveAdjustment, revealedScore, selectLiveFive, setLiveFive, type TimeoutControl, type LiveCoaching } from '../game/liveCoaching';
import { courtRatingLoss } from '../game/matchWorkload';
import type { MatchAtBreak } from '../game/simulateGame';
import { setPlays, tacticOptions, type TacticalSettings } from '../game/tactics';
import { PlayFrequency } from './PlayFrequency';
import { ScoringPriority } from './ScoringPriority';
import { OffensiveRotation } from './OffensiveRotation';
import { livePlayPair, playbookCall, playNotes, usesPlayPair } from '../game/playbook';
import '../styles/match-first.css';
import { availableTimeouts } from '../game/liveTimeouts';
import { TimeoutDesk } from './TimeoutDesk';
import { IntervalTeamTalk } from './IntervalTeamTalk';
import type { IntervalTone } from '../game/intervalTalks';
import { revealedBoxScore } from '../game/liveBoxScore';
import { MatchLiveNumbers } from './MatchLiveNumbers';
import { BroadcastInstantReplay } from './BroadcastInstantReplay';
import { broadcastMoment, broadcastReplayPreference, type BroadcastMoment } from '../game/broadcastReplay';

export function LiveCoachingScreen({ match, live, onTick, onFive, onTactics, onWorkload, onTeamTalk, onTimeout, exportSave, onFinal, reducedMotion, sound, onSound }: {
  match: MatchAtBreak; live: LiveCoaching; onTick: () => void; onFive: (five: string[] | null) => void;
  onFinal: () => void; reducedMotion: boolean;
  sound: SoundPreferences; onSound: (value: SoundPreferences) => void;
  onTimeout: (action: TimeoutControl, revealed: boolean) => void;
  onTeamTalk: (period: number, tone: IntervalTone) => void;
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
  const [focusMatch,setFocusMatch] = useState(false);
  const [chart,setChart] = useState(false);
  const [boxOnly,setBoxOnly] = useState(false);
  const [overlay,setOverlay] = useState<'none'|'commentary'|'stats'|'lineup'|'tactics'|'energy'|'view'>('none');
  const focusToggle = useRef<HTMLButtonElement>(null);
  const matchArticle = useRef<HTMLElement>(null);
  const tabs = useRef<HTMLElement>(null);
  function closeOverlay() {
    setOverlay('none');
    tabs.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true});
  }
  function chooseOverlay(next: typeof overlay) {if(boxOnly&&next==='stats'){setOverlay('none');return;} setOverlay(old=>old===next?'none':next);}
  function toggleFocus() {setFocusMatch(value=>!value);setOverlay('none');}
  useEffect(()=>{
    if(!focusMatch)return;
    const exit = (event:KeyboardEvent)=>{
      if(event.key!=='Escape'||document.querySelector('dialog[open]'))return;
      if(overlay!=='none'){event.preventDefault();closeOverlay()}
      else {event.preventDefault();setFocusMatch(false);focusToggle.current?.focus({preventScroll:true})}
    };
    window.addEventListener('keydown',exit);
    return()=>window.removeEventListener('keydown',exit);
  },[focusMatch,overlay]);
  useLayoutEffect(()=>{
    if(!focusMatch || !matchArticle.current)return;
    // The full-court surface covers the club office. Keep the covered page out
    // of keyboard/controller navigation without unmounting it or the match.
    const changed:HTMLElement[]=[];
    for(let node:HTMLElement|null=matchArticle.current;node?.parentElement && node.parentElement!==document.body;node=node.parentElement){
      for(const peer of Array.from(node.parentElement.children))if(peer!==node&&peer instanceof HTMLElement&&!peer.inert){peer.inert=true;changed.push(peer);}
    }
    return()=>changed.forEach(peer=>{peer.inert=false});
  },[focusMatch]);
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
  const [lite,setLite] = useState(savedLite);
  const quality = { lite, setLite: (next:boolean)=>{saveLite(next);setLite(next);} };
  const view: CourtView = [dimension, (next, chosen) => { if (chosen) chooseDimension(next); setDimension(next); }, quality];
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
  const adjustment = previewLiveAdjustment(match, live);
  const play = playbookCall(live.tactics.setPlay);
  const coach = match[live.sides].preparation?.playCoach;
  const five = selectLiveFive(match, live, live.sides);
  const pair = play ? livePlayPair(play, match[live.sides].team.roster, five, live.tactics, match[live.sides].rolePreferenceVersion===1) : undefined;
  const candidates = eligibleLivePlayers(match, live);
  const limits = activeWorkload(match, live, live.sides);
  const minutes = limits ? liveMinutesPlayed(live, live.sides) : null;
  const energyMinutes = useMemo(()=>liveMinutesPlayed(live,live.sides),[live]);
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
  const timeoutActive = live.timeouts?.active === true;
  const timeoutQueued = live.timeouts?.queued;
  const timeoutsLeft = live.timeouts ? availableTimeouts(time,live.timeouts.grants) : 0;
  const justReturned = useRef(false);
  useLayoutEffect(()=>{
    if (timeoutQueued && !animating) onTimeout('boundary',true);
  },[timeoutQueued,animating,time.total,onTimeout]);
  useLayoutEffect(()=>{
    if(timeoutActive){setPlayback('paused');setOverlay('none');justReturned.current=true}
    else if(justReturned.current){justReturned.current=false;desk.current?.querySelector<HTMLButtonElement>('[data-controller-primary]')?.focus({preventScroll:true})}
  },[timeoutActive]);
  const [autoReplay,setAutoReplay] = useState(()=>readLocalPreference(broadcastReplayPreference)==='true');
  const [instant,setInstant] = useState<BroadcastMoment|null>(null);
  const [seenMinute,setSeenMinute] = useState(time.total);
  const [lastReplay,setLastReplay] = useState<number|null>(null);
  // Only select a freshly revealed whole minute while watching continuously.
  // A restored save, paused interval, coaching overlay or chart never interrupts.
  const newMinute = !animating && time.total > seenMinute;
  const eligible = newMinute && autoReplay && !quiet && !chart && !boxOnly && overlay === 'none' && playback === 'playing' && !warning && !timeoutActive && !timeoutQueued;
  const offered = eligible ? broadcastMoment(frames,live.feed.length-length,live.feed.length,time.total,lastReplay,live.rules) : null;
  useLayoutEffect(()=>{
    if (!newMinute) return;
    setSeenMinute(time.total);
    if (offered) {setInstant(offered);setLastReplay(time.total);}
  },[newMinute,time.total,offered]);
  const replaying = !!instant || !!offered;
  const watching = !timeoutActive && !replaying && (playback === 'playing' || (playback === 'minute' && animating));

  const displayed = batch && animating ? revealedScore(batch, revealed) : time;
  const atBreak = warning && !animating;
  let periodTitle = periodName(time.index);
  if (atBreak) {
    periodTitle = time.index + 1 === regulationPeriods(live.rules) / 2 ? 'Half-time' : `End of ${periodTitle}`;
    if (time.finished) periodTitle = 'Full time';
  }
  const clock = displayMatchClock(time.remaining, revealed, length);
  const visibleCount = live.feed.length - hidden;
  const summary=useMemo(()=>revealedBoxScore({home:match.home.team,away:match.away.team},frames,live.court,visibleCount,time.total-Number(animating),time.total,displayed),[match,frames,live.court,visibleCount,time.total,animating,displayed]);
  const boxPanel=<MatchLiveNumbers match={match} live={live} animating={animating} frames={frames} visibleCount={visibleCount} score={displayed} />;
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
    if(timeoutActive)return;
    setPlayback(time.remaining === 1 ? 'minute' : mode);
    setCursor({ ...cursor, minute: time.total + 1, count: 0, inFlight: false });
    onTick();
  }
  const starters = live.starters.home.length ? live.starters : { home: selectLiveFive(match, live, 'home'), away: selectLiveFive(match, live, 'away') };
  // A play keeps its own length while it is shown, so whoever is still moving after it, such as a referee, keeps the same pace.
  const shownClock = (running || speed === 'Real time') && timed[cursor.position]
    ? realTime(transition(timed, cursor.position, cursor.previous, starters, regulationPeriods(live.rules) / 2)) : undefined;
  const playClock = inFlight ? shownClock : undefined;
  const beat = animating ? nextCourtBeat(cursor, timed, live.feed.length - length, length, coverage, speed, live.rules, playClock?.seconds) : null;
  // The last play shown, or the one on the floor now, says what the clock reads.
  const shownBeat = running && !quiet && time.total ? timed[cursor.position]?.beat : undefined;
  const step = [time.total, revealed, inFlight, quiet].join('/');
  const gone = usePlayClock(step, watching && (animating || time.remaining > 0), beat?.duration ?? (quiet ? timing.grouped : shownBeat ? rest(timed[cursor.position], undefined, false, coverage, speed) : timing.gap), () => {
    if (beat) setCursor(beat.next);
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
    if(timeoutActive)return;
    setPeriodView(-1);
    if (atBreak || !time.total) advance('playing');
    else setPlayback(warning ? 'minute' : 'playing');
  }
  return <article ref={matchArticle} className="panel live-coaching" aria-labelledby="live-game-title" data-reduced-motion={quiet} data-focus-match={focusMatch} data-match-overlay={overlay}>
    <MatchVenueHeader title="Match night" grade={match.presentation?.grade} home={match.home.team} neutral={match.neutralVenue} rules={live.rules} />
    <div ref={desk} className="broadcast-desk">
      <MatchScoreboard label="Live score" home={{ team: match.home.team, score: displayed.home }}
        away={{ team: match.away.team, score: displayed.away }}
        animateScores={!quiet}>
        <h1 id="live-game-title">{periodTitle}</h1>
        {shownBeat && !atBreak && !timeoutActive ? <RunningClock beat={shownBeat} moving={inFlight} ticking={watching} gone={gone} /> : <strong aria-label={`${clock} on the game clock`}>{clock}</strong>}
        <span className="broadcast-state" data-playing={watching}>{timeoutActive ? 'Charged timeout' : time.finished && atBreak ? 'Final score' : replaying ? 'Replay' : watching ? 'Playing' : atBreak ? 'Interval' : 'Paused'}</span>

      </MatchScoreboard>
      <div className="match-stat-summary" aria-label="Live team statistics">{(['home','away'] as const).map(side=>{const rows=summary?.[side];return <span key={side}><b>{match[side].team.shortName}</b> {rows?`${rows.reduce((n,r)=>n+r.fg[0],0)}/${rows.reduce((n,r)=>n+r.fg[1],0)} FG · ${rows.reduce((n,r)=>n+r.rebounds,0)} REB · ${rows.reduce((n,r)=>n+r.assists,0)} AST`:'Stats unavailable'}</span>})}</div>
      <div className="live-clock-controls">
        <button type="button" className="secondary-action" aria-pressed={chart} onClick={()=>{setBoxOnly(false);setChart(old=>!old)}}>{chart?'Return to match view':'Shot chart'}</button>
        {!focusMatch && <><button type="button" className="secondary-action" onClick={()=>{setFocusMatch(true);setOverlay(boxOnly?'none':'stats')}}>Box Score</button><button type="button" className="secondary-action" onClick={()=>{setFocusMatch(true);setOverlay('view')}}>Match view</button></>}
        <button ref={focusToggle} type="button" className="secondary-action match-focus-toggle" aria-pressed={focusMatch} onClick={toggleFocus}>{focusMatch?'Exit full court':'Full court'}</button>
        <div className="option-row">
          {time.finished && !animating ? <button className="primary-action" data-controller-primary onClick={onFinal}><ArrowRight aria-hidden="true" /> View Results</button>
            : <button className="primary-action" data-controller-primary="press" disabled={timeoutActive} onClick={watching ? () => setPlayback('paused') : start}>
              {watching ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {watching ? 'Pause and Coach' : atBreak ? `Start ${periodName(time.index + 1)}` : time.total ? 'Resume Play' : 'Tip Off'}
            </button>}
          {!(atBreak && time.finished) && <button className="secondary-action" disabled={watching||timeoutActive}
            onClick={() => animating ? setPlayback('minute') : advance()}>
            <SkipForward aria-hidden="true" /> {animating && !watching ? 'Finish this minute' : atBreak ? 'Advance to next period' : 'Play Next Minute'}
          </button>}
        </div>
        {live.timeouts && !atBreak && !time.finished && time.total>0 && <button type="button" className="secondary-action match-timeout-button"
          disabled={timeoutActive || (!timeoutQueued && (!timeoutsLeft || !time.remaining))} onClick={()=>onTimeout(timeoutQueued?'cancel':'request',!animating)}>
          {timeoutQueued ? 'Cancel timeout request' : `Request timeout · ${timeoutsLeft} left`}
        </button>}
        {timeoutQueued && <span role="status" className="match-timeout-status">Waiting for a legal stoppage at a minute boundary</span>}
        {!live.timeouts && !time.total && <small className="muted">Charged timeouts currently available only in new BSBL matches.</small>}
        {timeoutActive && <TimeoutDesk key={live.timeouts?.grants.length} match={match} live={live}
          onTactics={onTactics} onFive={onFive} exportSave={exportSave} onEnd={()=>onTimeout('end',true)} />}
        {atBreak && !time.finished && <IntervalTeamTalk key={time.index} match={match} live={live} onChoose={onTeamTalk} />}
        <label title="Automatically replay occasional major recorded plays">
          <input type="checkbox" checked={autoReplay} disabled={quiet} onChange={e=>{setAutoReplay(e.target.checked);writeLocalPreference(broadcastReplayPreference,String(e.target.checked));}}/> Broadcast replays
        </label>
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
        {!(time.finished && !animating) && <nav className="coaching-hint" aria-label="Coaching controls">{watching
          ? <span>Pause for substitutions. Tactics can change while playing.</span>
          : <a href="#live-lineup" aria-label="lineup" onClick={e=>{if(focusMatch){e.preventDefault();chooseOverlay('lineup')}}}><UsersRound aria-hidden="true" /> Lineup</a>}
          <a href="#live-tactics" aria-label="tactics" onClick={e=>{if(focusMatch){e.preventDefault();chooseOverlay('tactics')}}}><SlidersHorizontal aria-hidden="true" /> Tactics</a></nav>}
      </div>
    </div>
    {focusMatch && <nav className="match-overlay-tabs" ref={tabs} aria-label="Match panels">
      {([['none','Watch'],['view','View'],['commentary','Commentary'],['stats','Box Score'],['energy','Energy'],['lineup','Lineup'],['tactics','Tactics']] as const).map(([value,label])=><button type="button" key={value} aria-pressed={overlay===value} onClick={()=>chooseOverlay(value)}>{label}</button>)}
    </nav>}
    {focusMatch && overlay!=='none' && <button type="button" className="match-overlay-close" onClick={closeOverlay}>Close panel</button>}
    {(waiting || (focusMatch && overlay==='view')) && <MatchView dimension={dimension} quality={quality} chart={chart} boxOnly={boxOnly} onBoxOnly={()=>{setChart(false);setBoxOnly(true);setOverlay('none')}} onDimension={next => {setChart(false);setBoxOnly(false);view[1](next, true)}}
      coverage={coverage} onCoverage={changeCoverage} speed={speed} quiet={quiet} minutes={regulation} />}
    {boxOnly?<section className="court-panel box-only-panel" aria-label="Box Score Only">{boxPanel}</section>:<LiveCourt chart={chart} onCourt={()=>setChart(false)} match={match} live={live} onFive={onFive} visibleCount={visibleCount} paused={replaying || playback === 'paused'}
      frames={frames} timed={timed} told={told} position={cursor.position} previous={cursor.previous} inFlight={inFlight}
      coverage={coverage} onCoverage={changeCoverage} view={view} clock={playClock} starters={starters}
      locked={replaying || watching || animating || time.finished} quiet={quiet}
      duration={movementTime(frames[cursor.position], coverage, speed, shownClock?.seconds)} pause={() => setPlayback('paused')} />}
    {instant && <BroadcastInstantReplay key={instant.index} moment={instant} dimension={dimension} lite={lite}
      game={{home:match.home.team,away:match.away.team,kits:match.kits,neutral:match.neutralVenue,
        grade:match.presentation?.grade,fittings:match.presentation?.fittings,cameraCapture:match.neutralVenue?captureCameras():historicalCameraCapture(match.presentation?.grade,match.presentation?.fittings?.cameras,match.presentation?.cameraCapture),rules:live.rules,
        frames:frames.filter(frame=>frame.index<=instant.index),lines:told.slice(0,instant.index+1)}}
      close={()=>setInstant(null)}/>}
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
      {overlay==='stats' && !boxOnly && boxPanel}
    </div>
    {focusMatch && overlay==='energy' && <section className="match-energy-panel" aria-label="Player energy">
      <h2>Player energy and workload</h2>
      {animating?<p>Energy and minutes update after the current minute is shown.</p>:<>
      <p>Current completed minute · Fatigue rating penalty reflects the match engine. {strain?'Lower penalty is better.':'On-court fatigue is not enabled in this match.'}</p>
      {match[live.sides].team.roster.map(p=><div className="match-energy-row" key={p.id}><strong>{p.name}</strong><span>{five.includes(p.id)?'On court':'Bench / reserve'} · {energyMinutes.get(p.id)??0} min</span><span>{strain?(courtRatingLoss(p,strain[p.id]??0)>=.05?`−${courtRatingLoss(p,strain[p.id]??0).toFixed(1)} rating`:'No rating penalty'):'—'}</span></div>)}</>}
    </section>}
    <div className="result-grid">
      <fieldset className="panel" disabled={watching || time.finished}>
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
      <fieldset className="panel" disabled={time.finished}>
        <legend id="live-tactics" tabIndex={-1}>Tactics for the next minute</legend>
        {watching && <p role="status">Changes take effect at the next simulated minute; plays already underway remain unchanged.</p>}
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
        {match.playbookEnabled && <ScoringPriority brief tactics={live.tactics} roster={match[live.sides].team.roster} onChange={onTactics}/>}
        {match.playbookEnabled && <OffensiveRotation brief value={live.tactics.offensiveRotation} onChange={offensiveRotation=>onTactics({...live.tactics,offensiveRotation})}/>}
        {match.playbookEnabled && <PlayFrequency value={live.tactics.setPlayFrequency} disabled={!play} onChange={setPlayFrequency=>onTactics({...live.tactics,setPlayFrequency})}/>}
        {match.playbookEnabled && play && usesPlayPair(play) && !time.finished && <p className="muted" role="status" aria-label="Set-play lineup fit">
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
