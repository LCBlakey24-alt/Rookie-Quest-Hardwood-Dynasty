import { useState } from 'react';
import { councilAdvice, councilDecisions, councilVotesNeeded, nablLotteryWeights, tallyCouncil, type CouncilAdvice } from '../game/nablCouncil';
import { governorFor, governorOffice } from '../game/nablGovernor';
import type { CareerHistory } from '../types/careerSave';

export function NablCouncilPanel({ history, season, complete, busy, clubNames, clubId, onOpenBriefing, onSubmit }: {
  history: CareerHistory; season: number; complete: boolean; busy: boolean;
  clubId: string; onOpenBriefing: () => void;
  clubNames: ReadonlyMap<string, string>; onSubmit: (advice: CouncilAdvice) => void;
}) {
  const [advice, setAdvice] = useState<CouncilAdvice>('No recommendation');
  const decisions = councilDecisions(history.nablCouncil);
  const current = decisions.find(row => row.season === season);
  const result = current && tallyCouncil(current);
  const governor=governorFor(clubId);
  const last=governorOffice(history,clubId).last;
  const mode = nablLotteryWeights(history, season);
  return <article className="panel" aria-label="Board of Governors meeting">
    <div className="panel-header"><div><p className="eyebrow">NABL · Season {season}</p><h3>Board of Governors meeting</h3></div>
      <span className="chip">{result ? result.passed ? 'Passed' : 'Rejected' : complete ? 'Advice open' : 'Agenda published'}</span></div>
    <p><strong>Motion:</strong> {mode === 'equal-weight-trial' ? 'Renew' : 'Trial'} equal lottery weights for next season.</p>
    <p>Current season: {mode === 'equal-weight-trial' ? 'equal base weights (1 each)' : 'weighted entries (1, 2 or 3)'}. Under the trial, all 16 lottery clubs have weight 1. Existing pick safeguards still apply.</p>
    <p className="muted">The GM advises their club’s governor, who can disagree. This fictional motion needs {councilVotesNeeded} of 30 votes. It cannot change this year’s draft.</p>
    {current && result ? <>
      <p role="status"><strong>{result.passed ? 'Motion passed' : 'Motion rejected'}, {result.yes} for, {result.no} against.</strong>
        {' '}Season {current.effectiveSeason} will use {result.passed ? 'equal lottery weights' : 'standard weighted entries'}.</p>
      <p>Your recommendation: {current.advice}. {governorFor(current.clubId).name} ({clubNames.get(current.clubId) ?? 'your club'}) voted {current.votes.find(v => v.clubId === current.clubId)?.support ? 'for' : 'against'}.</p>
      {current.briefingUsed && <p>Your earlier briefing supported this recommendation. Other governors voted independently.</p>}
      <details><summary>Vote by club</summary><ul>{current.votes.map(row => <li key={row.clubId}>{clubNames.get(row.clubId) ?? row.clubId}: {row.support ? 'For' : 'Against'}</li>)}</ul></details>
    </> : complete ? <>
      <p>Advising {governor.name}, your club’s governor.{last?.season===season&&last.brief ? ` Your briefing argued to ${last.brief.stance.toLowerCase()} the motion.` : ''}</p>
      <label>GM recommendation <select value={advice} onChange={event => setAdvice(event.target.value as CouncilAdvice)}>
        {councilAdvice.map(choice => <option key={choice}>{choice}</option>)}
      </select></label>{' '}
      <button className="primary-action" disabled={busy} onClick={() => onSubmit(advice)}>Send advice and hold vote</button>
      <p className="muted">If you skip the meeting, the board will vote without a recommendation when you advance.</p>
    </> : <><p>The vote opens after the Finals. You can brief {governor.name} beforehand.</p>
      <button className="secondary-action" onClick={onOpenBriefing}>Open governor briefing desk</button></>}
    {decisions.some(row => row.season < season) && <details><summary>Previous meetings</summary>
      <ul>{decisions.filter(row => row.season < season).map(row => {
        const previous = tallyCouncil(row);
        return <li key={row.season}>Season {row.season}: {previous.passed ? 'Passed' : 'Rejected'} · {previous.yes} for, {previous.no} against · applied to Season {row.effectiveSeason}</li>;
      })}</ul>
    </details>}
  </article>;
}
