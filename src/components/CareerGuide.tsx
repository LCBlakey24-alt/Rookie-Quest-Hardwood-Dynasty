import { useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { chapterForScreen, topicsForLeague, walkthrough, type GuideScreen } from '../game/careerGuide';
import './career-guide.css';

type GuideProps = { screen: string; isNabl: boolean; hasAplCup?:boolean; offered: boolean; onDismiss: () => void; onNavigate?: (screen: GuideScreen) => void };
export function CareerGuide({ screen, isNabl, hasAplCup, offered, onDismiss, onNavigate }: GuideProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'walkthrough' | 'help'>('help');
  const [step, setStep] = useState(0);
  const [topicIndex, setTopicIndex] = useState(0);
  const topics = topicsForLeague(isNabl,hasAplCup);
  const current = mode === 'walkthrough' ? walkthrough[step] : (topics[topicIndex] ?? topics[0]);
  const close = () => dialog.current?.close();
  function open(button: HTMLButtonElement) {
    setMode(offered ? 'walkthrough' : 'help');
    setStep(0);
    setTopicIndex(Math.max(0, chapterForScreen(screen, topics)));
    button.focus({ preventScroll: true });
    dialog.current?.showModal();
  }
  function dismiss() { onDismiss(); close(); }
  return <>
    <button type="button" className="career-guide-trigger" aria-label={offered ? 'Start tutorial' : 'Tutorial and help'}
      aria-haspopup="dialog" title={offered ? 'Start the optional tutorial' : 'Tutorial and help'} onClick={e => open(e.currentTarget)}>
      <BookOpen size={17} aria-hidden="true"/><span>{offered ? 'Tutorial' : 'Help'}</span>
    </button>
    <dialog ref={dialog} className="career-guide-dialog" aria-labelledby="career-guide-title">
      <header className="career-guide-heading">
        <h2 id="career-guide-title">Tutorial &amp; help</h2><button type="button" onClick={close}>Close</button>
      </header>
      <nav className="career-guide-modes" aria-label="Guide type">
        <button type="button" aria-pressed={mode === 'walkthrough'} onClick={() => { setMode('walkthrough'); setStep(0); }}>Walkthrough</button>
        <button type="button" aria-pressed={mode === 'help'} onClick={() => { setMode('help'); setTopicIndex(Math.max(0, chapterForScreen(screen, topics))); }}>Help topics</button>
      </nav>
      {mode === 'help' && <label className="career-guide-topic">Topic
        <select aria-label="Help topic" value={topicIndex} onChange={e => setTopicIndex(Number(e.target.value))}>
          {topics.map((topic, index) => <option key={topic.title} value={index}>{topic.title}</option>)}
        </select>
      </label>}
      <article className="career-guide-article" aria-live="polite">
        {mode === 'walkthrough' && <small>Step {step + 1} of {walkthrough.length}</small>}
        <h3>{current.title}</h3>
        <p>{current.description}</p>
        <p><strong>Try this:</strong> {current.next}</p>
      </article>
      <footer className="career-guide-actions">
        {mode === 'walkthrough' ? <>
          <button type="button" onClick={dismiss}>Skip tutorial</button>
          <button type="button" disabled={step === 0} onClick={() => setStep(i => Math.max(0, i - 1))}>Back</button>
          {step + 1 === walkthrough.length ? <button type="button" className="guide-primary" onClick={dismiss}>Finish tutorial</button>
            : <button type="button" className="guide-primary" onClick={() => setStep(i => Math.min(walkthrough.length - 1, i + 1))}>Next</button>}
        </> : <>
          <button type="button" onClick={() => { setMode('walkthrough'); setStep(0); }}>Start walkthrough</button>
          {current.screen && current.screen !== screen && onNavigate && <button type="button" className="guide-primary"
            onClick={() => { close(); onNavigate(current.screen!); }}>Open {current.screen}</button>}
        </>}
      </footer>
    </dialog>
  </>;
}
