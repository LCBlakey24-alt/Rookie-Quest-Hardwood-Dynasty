import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { naturalClock, type NaturalClock } from '../game/courtClock';
import { metre } from '../game/courtStage';
import { callText, type Code } from '../game/officialSignals';
import { dutyNames, officialsAt, planCrew, type CrewPlan, type Fixture, type Moment, type Official } from '../game/officials';

const place = ({ x, z }: Official) => `translate(${(x / metre + 500).toFixed(1)}px,${(z / metre + 273).toFixed(1)}px)`;
/** The three shirts seen from above: [the colour, the black parts as x and width]. */
const shirts: Record<Code, [string, [number, number][]]> = {
  world: ['#aeb3b8', [[-15, 6], [9, 6]]], college: ['#f6f6f3', [[-15, 4], [-8, 3.6], [-1.8, 3.6], [4.4, 3.6], [11, 4]]], pro: ['#d3d6d9', []],
};

const Words = ({ words, across, down }: { words: string; across: number; down: number }) => <g className="court-crew-call" transform={`translate(${across},${down})`}>
  <rect x={-words.length * 4.3 - 9} y="-13" width={words.length * 8.6 + 18} height="25" rx="4" fill="#0a121b" opacity=".9" />
  <text y="5" textAnchor="middle" fontFamily="Barlow Condensed, sans-serif" fontWeight="750" fontSize="19" fill="#fff">{words}</text>
</g>;

/** The three referees on the flat court, walking the same paths and making the same calls as in the hall. */
export function CourtCrew({ fixture, moment, progress, pending, paused, quiet, duration, clock, iteration }: {
  fixture: Fixture; moment: Moment; progress: () => number; pending: boolean; paused: boolean; quiet: boolean; duration: number; clock?: NaturalClock; iteration?: number;
}) {
  const layer = useRef<SVGGElement>(null), active = useRef<Animation[]>([]), uid = useId();
  const { frames, position, previous, move, follows } = moment, frame = frames[position];
  // One plan for each play. The recording growing behind it changes nothing in a play already under way.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const plan = useMemo(() => planCrew(fixture, moment), [fixture, frame?.action, previous, move.scene, move.from, follows?.action, iteration]);
  const pace = plan.seconds ? duration / plan.seconds : 1000, rest = Math.min(6, frame?.beat?.whistle || .9);
  // Each call, and how far its words move off the marker to stay on the court.
  const [calls, setCalls] = useState<[words: string, across: number, down: number][]>([]);
  const settled = officialsAt(plan, pending || quiet ? plan.seconds : plan.seconds + rest), natural = naturalClock(move.from, move.scene);
  const walked = useRef<CrewPlan>(undefined);
  useLayoutEffect(() => {
    const group = layer.current;
    if (pending) walked.current = plan;
    // The wait is only walked by people who were just seen playing, not on a court that opens onto a finished play.
    if (!group || quiet || !group.animate || !plan.seconds || walked.current !== plan) return;
    const [from, seconds] = pending ? [0, plan.seconds] : [plan.seconds, rest];
    const steps = Math.min(140, Math.max(12, Math.ceil(seconds * 6))), stops = Array.from({ length: steps + 1 }, (_, i) => i / steps * seconds), crews = stops.map(s => officialsAt(plan, from + s));
    const offset = (s: number, i: number) => !pending ? i / steps : i === steps ? 1 : i ? Math.min(1, Math.max(0, natural.of(s))) : 0;
    const animations = crews[0].map((_, who) => group.children[who].animate(stops.map((s, i) => ({ offset: offset(s, i), transform: place(crews[i][who]) })),
      pending ? { duration, easing: clock?.easing ?? 'linear', fill: 'backwards' } : { duration: rest * pace }));
    active.current = animations;
    // Someone may arrive on this court in the middle of a play.
    const share = pending ? progress() : 0, now = share < 1 ? share : 0;
    for (const one of animations) one.currentTime = (clock ? clock.at(now) / clock.seconds : now) * duration;
    return () => { animations.forEach(one => one.cancel()); active.current = []; };
    // The plan already changes with every new play and every restart. Speed is dealt with below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, pending, quiet]);
  useLayoutEffect(() => {
    for (const one of active.current) {
      const share = one.effect?.getComputedTiming().progress;
      if (share == null || one.playState === 'finished') continue;
      const long = pending ? duration : rest * pace;
      one.effect?.updateTiming({ duration: long, easing: pending ? clock?.easing ?? 'linear' : 'linear' });
      one.currentTime = (pending && clock ? clock.at(share) / clock.seconds : share) * long;
    }
    // Only a change of speed, never the end of a play, which the effect above has just dealt with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration, clock]);
  useLayoutEffect(() => {
    for (const one of active.current) { if (paused) one.pause(); else if (one.playState === 'paused') one.play(); }
  }, [paused, plan, pending, quiet]);
  useEffect(() => {
    let last = performance.now(), after = 0;
    const read = () => {
      const now = performance.now();
      if (!pending && !paused) after += (now - last) / pace;
      last = now;
      const next = officialsAt(plan, pending ? natural.at(progress()) : plan.seconds + after).map(({ signal, x, z }): [string, number, number] => {
        const words = (signal && callText(signal.call)) ?? '', over = Math.abs(x / metre) + words.length * 4.3 + 9 - 535;
        return [words, over > 0 ? -Math.sign(x) * Math.ceil(over / 10) * 10 : 0, z < -5 ? 36 : -34];
      });
      setCalls(shown => shown.join('|') === next.join('|') ? shown : next);
    };
    if (quiet) return;
    read();
    const timer = paused ? 0 : window.setInterval(read, 90);
    return () => window.clearInterval(timer);
  }, [plan, pending, paused, quiet, pace, progress, natural]);
  const { code } = plan.crew, [cloth, black] = shirts[code];
  return <>
    <defs><clipPath id={uid + 'disc'}><circle r="13.5" /></clipPath></defs>
    <g ref={layer} className="court-crew" data-code={code}>
      {settled.map((official, who) => <g key={who} data-official={official.duty} style={{ transform: place(official) }}>
        <title>{official.title} · {dutyNames[official.duty]}</title>
        <ellipse cy="7" rx="15" ry="11" fill="#211506" opacity=".34" />
        <circle r="15" fill="#0c0f13" />
        <circle r="13.5" fill={cloth} />
        <g clipPath={`url(#${uid}disc)`}>{black.map(([x, width]) => <rect key={x} x={x} y="-15" width={width} height="30" fill="#15181c" />)}</g>
        <circle r="5.5" fill="#15181c" />
        {!quiet && calls[who]?.[0] && <Words words={calls[who][0]} across={calls[who][1]} down={calls[who][2]} />}
      </g>)}
    </g>
  </>;
}
