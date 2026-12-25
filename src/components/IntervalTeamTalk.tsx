import { useLayoutEffect, useRef, useState } from 'react';
import { livePeriodLabel, liveTime, type LiveCoaching } from '../game/liveCoaching';
import { describeIntervalTalk, intervalEvidence, talkOptions, type IntervalTone } from '../game/intervalTalks';
import type { MatchAtBreak } from '../game/simulateGame';
import './interval-team-talk.css';

export function IntervalTeamTalk({ match, live, onChoose }: {
  match: MatchAtBreak; live: LiveCoaching; onChoose: (period: number, tone: IntervalTone) => void;
}) {
  const time = liveTime(live);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const box = live.periods[time.index];
  const home = live.sides === 'home';
  const evidence = intervalEvidence(home ? time.home : time.away, home ? time.away : time.home,
    home ? box.homeBoxScore : box.awayBoxScore, home ? box.awayBoxScore : box.homeBoxScore);
  const talk = live.intervalTalks?.find(row => row.afterPeriod === time.index);
  useLayoutEffect(() => { if (talk && dialog.current?.open) close.current?.focus(); }, [talk]);
  const [tone, setTone] = useState<IntervalTone>(evidence.recommended);
  const squad = match[live.sides].team;
  return <>
    <button type="button" className="secondary-action interval-talk-trigger" ref={trigger}
      onClick={() => {dialog.current?.showModal(); (talk ? close.current : confirm.current)?.focus();}}>
      {talk ? 'Team talk result' : 'Team talk'}
    </button>
    <dialog ref={dialog} className="interval-talk-dialog" aria-labelledby="interval-talk-heading"
      onClose={() => trigger.current?.focus({preventScroll:true})}>
      <header><h2 id="interval-talk-heading">Team talk · after {livePeriodLabel(time.index,live.rules)}</h2>
        <p>{squad.name} · {evidence.margin === 0 ? 'Level' : evidence.margin > 0 ? `Leading by ${evidence.margin}` : `Trailing by ${-evidence.margin}`}
          {' · Last period turnovers: '}{evidence.ownTurnovers}–{evidence.opponentTurnovers}</p></header>
      <div className="interval-talk-content">
        {talk ? <section aria-live="polite">
          <h3>{talkOptions[talk.tone].label}</h3>
          <p>{describeIntervalTalk(talk)}. {talk.tone !== 'skip' && 'Individual match confidence fades during the next period; lasting feedback settles after the final whistle.'}</p>
          {talk.reactions.length > 0 && <ul className="interval-talk-reactions">
            {talk.reactions.map(r => <li key={r.playerId}><span>{squad.roster.find(p => p.id === r.playerId)?.name}</span><strong data-reaction={Math.sign(r.morale)}>{r.morale > 0 ? 'Encouraged' : r.morale < 0 ? 'Unsettled' : 'Neutral'}</strong></li>)}
          </ul>}
        </section> : <section>
          <p><strong>Suggested approach:</strong> {talkOptions[evidence.recommended].label}. Players react differently based on their personality, performance and relationship with you.</p>
          <label className="interval-talk-field">Choose your approach
            <select value={tone} onChange={e => setTone(e.target.value as IntervalTone)}>
              {(Object.keys(talkOptions) as IntervalTone[]).map(key => <option key={key} value={key}>{talkOptions[key].label}</option>)}
            </select>
          </label>
          <p className="interval-talk-quote">“{talkOptions[tone].line}”</p>
        </section>}
      </div>
      <footer>
        {!talk && <button type="button" className="primary-action" ref={confirm} onClick={() => onChoose(time.index,tone)}>
          {tone === 'skip' ? 'Confirm skip' : 'Deliver talk'}
        </button>}
        <button type="button" className="secondary-action" ref={close} onClick={() => dialog.current?.close()}>
          {talk ? 'Back to match' : 'Not now'}
        </button>
      </footer>
    </dialog>
  </>;
}
