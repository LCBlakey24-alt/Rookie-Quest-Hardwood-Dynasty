import { Hand } from 'lucide-react';
import { timeoutTalks, type TimeoutTalk } from '../game/timeouts';

const talks = Object.keys(timeoutTalks) as TimeoutTalk[];

/** What the manager can do while the game is stopped. Going back to play is the main button's job, in the bar above. */
export function TimeoutDesk({ caller, mine, left, talk, suggested, onTalk, onCancel }: {
  caller: string; mine: boolean; left: number; talk: TimeoutTalk; suggested: TimeoutTalk;
  onTalk: (talk: TimeoutTalk) => void; onCancel: () => void;
}) {
  return <section className="timeout-desk" aria-labelledby="timeout-title" data-mine={mine}>
    <div className="timeout-call" role="status">
      <h2 id="timeout-title"><Hand aria-hidden="true" /> Timeout · {caller}</h2>
      <p>{mine ? `${left ? `${left} left after this one.` : 'This is the last one you can use for now.'} Both sides rest.` : 'They want to stop your run or set up a play. Both sides rest.'} Lineup and tactics changes made now bed in straight away.</p>
    </div>
    {mine && <div className="timeout-talks" role="group" aria-label="What to tell your team">
      {talks.map(key => <button key={key} type="button" aria-pressed={talk === key} onClick={() => onTalk(key)}>
        <strong>{timeoutTalks[key].label}{suggested === key && <em>Staff pick</em>}</strong><span>{timeoutTalks[key].effect}</span>
      </button>)}
    </div>}
    {mine && <button type="button" className="secondary-action timeout-cancel" onClick={onCancel}>Keep the timeout</button>}
  </section>;
}
