import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Lock, Trophy } from 'lucide-react';
import { playMenuSound } from '../audio/sound';
import { achievements } from '../game/achievements';
import { earnedAchievements, onAchievement, type Achievement } from '../game/achievementStore';
import '../styles/achievements.css';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
function earnedOn(value: string) {
  const at = Date.parse(value);
  return Number.isFinite(at) ? `Earned ${day.format(at)}` : 'Earned';
}

export function AchievementList({ heading: Heading = 'h2', id }: { heading?: 'h2' | 'h3'; id?: string }) {
  const earned = useSyncExternalStore(onAchievement, earnedAchievements);
  const count = achievements.filter(item => earned[item.id]).length;
  const inOrder = [...achievements].sort((a, b) => Number(!!earned[b.id]) - Number(!!earned[a.id]));
  return <>
    <Heading id={id} tabIndex={-1}>Achievements</Heading>
    <p className="achievement-count">{count} of {achievements.length} earned, across every career on this device.</p>
    <ul className="achievement-list">{inOrder.map(item => <li key={item.id} data-earned={!!earned[item.id]}>
      {earned[item.id] ? <Trophy size={20} aria-hidden="true"/> : <Lock size={20} aria-hidden="true"/>}
      <span><strong>{item.name}</strong><span>{item.goal}</span></span>
      <small>{earned[item.id] ? earnedOn(earned[item.id]) : 'Not yet'}</small>
    </li>)}</ul>
  </>;
}

/** A short note in the corner. It never takes focus, blocks a press or interrupts a dialog. */
export function AchievementNotice() {
  const [queue, setQueue] = useState<Achievement[][]>([]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => onAchievement(fresh => setQueue(waiting => [...waiting, fresh])), []);
  const shown = queue[0];
  useEffect(() => {
    if (!shown) return;
    // The top layer keeps the note above an open dialog.
    try { box.current?.showPopover?.(); } catch { /* It still shows, under any dialog. */ }
    playMenuSound('ui-award');
    const timer = setTimeout(() => setQueue(waiting => waiting.slice(1)), 6500);
    return () => clearTimeout(timer);
  }, [shown]);
  return <div className="achievement-live" aria-live="polite">{shown && <div ref={box} className="achievement-notice" popover="manual">
    <Trophy size={26} aria-hidden="true"/>
    <span><small>{shown.length > 1 ? `${shown.length} achievements earned` : 'Achievement earned'}</small>
      <strong>{shown.length > 3 ? `${shown.slice(0, 2).map(item => item.name).join(', ')} and ${shown.length - 2} more` : shown.map(item => item.name).join(', ')}</strong>
      {shown.length === 1 && <span>{shown[0].goal}</span>}</span>
  </div>}</div>;
}
