import { useEffect, useLayoutEffect, useRef } from 'react';
import { CourtView, type MatchLook } from '../court3d/view';
import { hangs, served, stageAt, talking, type Stage, type StagePlan } from '../game/courtStage';
import type { CourtCamera } from '../game/courtBroadcast';
import { directorTake, type Take } from '../game/courtDirector';
import type { Scene, Side } from '../game/courtMotion';
import type { NaturalClock } from '../game/courtClock';
import { hallClock } from '../game/hallClock';
import { callText } from '../game/officialSignals';
import { attackOf, shooter } from '../game/courtMotion';
import { crewFor, officialsAt, planCrew, type CrewPlan, type Moment, type Official } from '../game/officials';

type Props = {
  match: Omit<MatchLook, 'floor'>; floor: () => SVGSVGElement | null; label: string;
  from: Scene; to: Scene; cut: boolean;
  /** The same play as the referees need to know it. */
  moment: Moment;
  /** Changes for each new play and each restart of one. */
  play: string; pending: boolean; paused: boolean; quiet: boolean; duration: number;
  /** How far the flat court's own animation has run, so both courts always show the same moment. */
  progress: () => number;
  camera: CourtCamera; follow: boolean; /** This is a second look at something that has happened. */ replay: boolean; colours: Record<Side, { body: string; trim: string }>;
  /** How a play in real time spends its seconds. Without it the play runs evenly. */
  clock?: NaturalClock;
  /** The names, the score so far and, when no clock runs, the minute. */
  board: Parameters<CourtView['scoreline']>[0] & { minute?: string }; focus?: { key: string; name: string; side: Side };
  nameOf: (id: string, side: Side) => string; subSide?: Side; onSelect?: (id: string, side: Side) => void;
  onReady: () => void;
  /** The picture could not be drawn, or this computer cannot keep up with it. */
  onFail: (why: 'error' | 'slow') => void;
};

/** How loudly each end of the hall is celebrating. Nothing stirs until the ball is through the net or the stop is made. */
function cheer(plan: StagePlan, t: number, after: number): [number, number] {
  const stop = plan.kind === 'block' || plan.kind === 'steal';
  const { attack } = plan.scene;
  if (!attack || (!plan.scored && !stop)) return [0, 0];
  const gone = plan.clock.at(t) - (stop ? plan.when.settled : plan.when.arrival) + after;
  const level = gone <= 0 ? 0 : Math.min(1, gone / .3) * Math.max(0, 1 - Math.max(0, gone - 1.8) / 1.6) * (stop ? .7 : 1);
  return (attack === 'home') !== stop ? [level, 0] : [0, level];
}

export default function Court3D(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null), call = useRef<HTMLSpanElement>(null), caption = useRef<HTMLSpanElement>(null);
  const live = useRef(props);
  const sync = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    live.current = props;
    sync.current?.();
  });
  const { match } = props;
  useEffect(() => {
    const box = host.current!, canvas = document.createElement('canvas');
    let view: CourtView | undefined, raf = 0, over = false, dressed = false;
    let play = '', plan: StagePlan | undefined, stage: Stage | undefined, crew: CrewPlan | undefined, officials: Official[] | undefined, after = 0, time = 0, last = 0, framing = '';
    let slow = 0, frames = 0, again = false, complained = false;
    const fail = (why: 'error' | 'slow') => { if (!over) live.current.onFail(why); };
    const lost = (event: Event) => { event.preventDefault(); fail('error'); };
    canvas.addEventListener('webglcontextlost', lost);
    box.prepend(canvas);
    /** The player of the managed club nearest to the pointer, if it is close enough to mean them. */
    function under(event: MouseEvent) {
      const p = live.current;
      if (!view || !stage || !p.onSelect) return;
      const area = box.getBoundingClientRect();
      let best: string | undefined, reach = 34;
      for (const actor of stage.actors) if (actor.side === p.subSide) for (const height of [.35, .6, .85]) {
        const [x, y] = view.project([actor.x, actor.stature * height + actor.lift, actor.z]);
        const away = Math.hypot(area.left + x * area.width - event.clientX, area.top + y * area.height - event.clientY);
        if (away < reach) { reach = away; best = actor.id; }
      }
      return best;
    }
    const pick = (event: MouseEvent) => { const id = under(event); if (id) live.current.onSelect?.(id, live.current.subSide!); };
    const hover = (event: MouseEvent) => { canvas.style.cursor = under(event) ? 'pointer' : ''; };
    canvas.addEventListener('click', pick);
    canvas.addEventListener('pointermove', hover);

    /** What the television camera is on. Anyone who has stopped the match wants to see the whole court. */
    function onAir(p: Props, plan: StagePlan, t: number): Take | undefined {
      if (p.camera !== 'television') return;
      if (!moving()) return { view: 'wide' };
      const { frames, position, previous } = p.moment, action = frames[position]?.action, last = frames[previous]?.action, running = !!frames[position]?.beat;
      const taker = action && shooter(action);
      return directorTake({ timeout: plan.gathered === undefined ? undefined : { side: action!.side, gathered: plan.gathered }, running, replay: p.replay, position, kind: plan.kind, rim: !!plan.finish, gone: plan.clock.at(t), launch: plan.when.launch, seconds: plan.clock.seconds,
        after: p.pending ? undefined : after, shooter: plan.kind === 'freeThrows' && taker ? attackOf(action) + taker : undefined, star: p.focus?.key,
        basket: last?.kind === 'make' && previous === position - 1 ? { key: last.side + last.playerId, big: last.points === 3 || !!last.finish?.endsWith('Dunk') } : undefined });
    }

    function draw(dt: number) {
      const p = live.current;
      if (!view || !plan || !crew) return;
      const t = p.pending ? p.progress() : 1;
      stage = stageAt(plan, t, after);
      // The referees keep the pace the play ran at while everyone else waits for the next one.
      officials = officialsAt(crew, plan.clock.at(t) + after * Math.min(6, Math.max(.5, plan.clock.seconds * 1000 / p.duration)));
      const beat = p.moment.frames[p.moment.position]?.beat, share = (at: number) => p.clock ? p.clock.at(at) / p.clock.seconds : at;
      const { minute, ...board } = p.board;
      view.scoreline(board, [p.colours.home.body, p.colours.away.body],
        hallClock(p.quiet ? undefined : beat, crewFor(p.match.crew.rules).code, share(t), share(plan.clock.of(plan.when.arrival)), again, minute));
      const { focus } = p;
      const take = onAir(p, plan, t), seen = take?.key ? stage.actors.find(actor => actor.side + actor.id === take.key) : undefined;
      view.render(stage, { camera: p.camera, follow: p.follow, take: take?.key && !seen ? { view: 'wide' } : take }, time, dt, { name: p.nameOf, focus: focus?.key,
        ring: focus ? p.colours[focus.side].trim : '#fff', joy: p.quiet ? [0, 0] : cheer(plan, t, after), talk: p.quiet ? [0, 0] : talking(plan, t, after), crew: officials, hangs: hangs(plan) });
      // The name goes in a corner of a close shot, as it does on television, so the tag over the head steps aside.
      const star = focus && !seen && stage.actors.find(actor => actor.side + actor.id === focus.key), label = tag.current;
      if (caption.current) {
        caption.current.hidden = !seen;
        if (seen && caption.current.dataset.who !== take!.key) {
          caption.current.dataset.who = take!.key;
          caption.current.textContent = p.nameOf(seen.id, seen.side);
          caption.current.style.borderColor = p.colours[seen.side].body;
        }
      }
      if (label) {
        const [x, y] = star ? view.project([star.x, star.stature + star.lift + .3, star.z]) : [-1, -1];
        label.hidden = !star || x < 0 || x > 1 || y < .02 || y > 1;
        label.style.left = `${Math.min(.93, Math.max(.07, x)) * 100}%`;
        label.style.top = `${y * 100}%`;
      }
      // What a referee's hands are saying, for anyone who has not learned the signals.
      const caller = seen ? undefined : officials.find(one => one.signal && callText(one.signal.call)), words = call.current;
      if (words) {
        const [x, y] = caller ? view.project([caller.x, caller.stature + .62, caller.z]) : [-1, -1];
        words.hidden = !caller || x < .02 || x > .98 || y < .03 || y > 1;
        words.textContent = caller ? callText(caller.signal!.call)! : '';
        words.style.left = `${Math.min(.92, Math.max(.08, x)) * 100}%`;
        words.style.top = `${y * 100}%`;
      }
    }
    const moving = () => !live.current.paused && !live.current.quiet && !document.hidden;
    function tick(now: number) {
      raf = 0;
      if (over || !dressed) return;
      const dt = Math.min(.5, Math.max(0, (now - last) / 1000));
      last = now;
      time += dt;
      if (!live.current.pending) after += dt;
      draw(Math.min(.1, dt));
      // Judge the computer on steady running, not on the first frames or on a page that was in the background.
      if (++frames > 20 && dt < .5) {
        slow = slow * .95 + dt * .05;
        if (frames > 70 && slow > .027) {
          // Whoever chose 3D keeps it however slow it is, so the picture has to go on after the complaint.
          if (view!.lighten()) draw(0);
          else if (slow > .085 && !complained) { complained = true; fail('slow'); }
          frames = 0; slow = 0;
        }
      }
      if (moving()) raf = requestAnimationFrame(tick);
    }
    function update() {
      const p = live.current;
      if (!dressed || !view) return;
      if (play !== p.play) {
        const fresh = !play || p.cut || !p.pending || p.quiet;
        play = p.play;
        plan = view.plan(p.from, p.to, fresh ? undefined : stage);
        crew = planCrew(p.match.crew, p.moment, { ...plan.when, served: served(plan) }, fresh ? undefined : officials);
        after = 0;
        // After an offensive rebound the shot clock starts again from less.
        const [last, now] = [p.moment.previous, p.moment.position].map(i => p.moment.frames[i]?.action);
        again = last?.kind === 'rebound' && !!last.offensive && !!now && attackOf(last) === attackOf(now);
        if (fresh) view.cut();
      }
      const shot = p.camera + p.follow;
      if (framing !== shot) {
        if (!moving() || (framing && !framing.startsWith(p.camera))) view.cut();
        framing = shot;
      }
      if (moving()) { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
      else { view.cut(); draw(0); }
    }
    const resize = new ResizeObserver(() => {
      if (!view || !box.clientWidth) return;
      view.resize(box.clientWidth, box.clientHeight);
      if (dressed && !raf) { view.cut(); draw(0); }
    });
    const wake = () => update();
    async function open() {
      try {
        view = new CourtView(canvas);
        const floor = live.current.floor();
        if (!floor) throw Error('No floor');
        if (!await view.dress({ ...live.current.match, floor }) || over) return;
        view.resize(box.clientWidth, box.clientHeight);
        dressed = true;
        update();
        live.current.onReady();
      } catch (error) {
        console.warn('3D court unavailable', error);
        fail('error');
      }
    }
    sync.current = update;
    resize.observe(box);
    document.addEventListener('visibilitychange', wake);
    void open();
    return () => {
      over = true;
      sync.current = undefined;
      cancelAnimationFrame(raf);
      resize.disconnect();
      document.removeEventListener('visibilitychange', wake);
      canvas.removeEventListener('webglcontextlost', lost);
      view?.dispose();
      canvas.remove();
    };
    // A new hall is built only when the fixture itself changes. Everything else arrives through `live`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.home.id, match.away.id, match.kits.home, match.kits.away, match.neutral, match.grade, match.held, match.fittings]);

  return <div className="court-3d" ref={host} role="img" aria-label={props.label}>
    <span ref={tag} hidden aria-hidden="true" style={{ borderColor: props.focus && props.colours[props.focus.side].body }}>{props.focus?.name}</span>
    <span ref={call} hidden aria-hidden="true" className="court-call" />
    <span ref={caption} hidden aria-hidden="true" className="court-caption" />
  </div>;
}
