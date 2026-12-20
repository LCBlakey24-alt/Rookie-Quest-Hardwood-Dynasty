import { useEffect, useRef, useState } from 'react';
import { getPlayerContract } from '../game/contracts';
import { offerTermsLabel } from '../game/contractNegotiation';
import { playerPersonality, transferRequested } from '../game/dressingRoom';
import { contractMinutes, type ContractTerms } from '../game/freeAgents';
import { transferAgent } from '../game/transferAgents';
import { openingTerms, renewalDecision, renewalPreview, type RenewalAction, type RenewalTalk } from '../game/renewalTalks';
import { seasonPayroll } from '../game/seasonPayroll';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { PlayerPortrait } from './PlayerPortrait';
import { WageInput } from './WageInput';
import { useCurrency } from './useCurrency';
import './renewal-talks.css';

type Props = {
  team: Team; history: CareerHistory; season: number; player: Player; talk?: RenewalTalk; busy: boolean;
  onAction: (action: RenewalAction) => void; onClose: () => void; onTalk?: (id: string) => void;
};

const preference = {
  minutes: 'I’m looking for regular minutes. A bigger role would make it easier to agree on pay.',
  loyalty: 'I want to stay at a club where I can trust the manager. That matters when we talk money.',
  security: 'The longer I know I’m here, the more flexible I can be on salary.',
  winning: 'I want to compete for titles. I’d prefer a shorter deal so I can keep my options open.',
};

export function RenewalTalks({ team, history, season, player, talk, busy, onAction, onClose, onTalk }: Props) {
  const { exact } = useCurrency();
  const box = useRef<HTMLElement>(null);
  const [editing, setEditing] = useState(!talk || talk.reply === 'declined');
  const [terms, setTerms] = useState(talk?.terms ?? openingTerms(player, team));
  const playerId = player.id;
  const round = talk?.round ?? 0;
  const personality = playerPersonality(player);
  const requested = transferRequested(history, team, season, playerId);
  const agreed = talk?.counter ?? talk?.terms;
  const preview = editing ? renewalPreview(team, history, season, player, terms)
    : talk && renewalDecision(team, history, season, player, talk);
  const draftDisplaced = preview && seasonPayroll(team, history, season).draftPlayers > preview.payroll.draftPlayers;
  const salary = editing ? terms : agreed!;
  useEffect(() => {
    const card = box.current;
    card?.scrollIntoView({ block: 'center' });
    card?.focus({ preventScroll: true });
  }, [editing]);

  return <section ref={box} tabIndex={-1} className="renewal-talks" aria-label={`Renewal talks with ${player.name}`}>
    <header>
      <PlayerPortrait player={player} team={team} decorative />
      <div>
        <p className="eyebrow">Renewal talks · Season {season + 1}</p>
        <h3>{player.name}</h3>
        <p>{player.position} · {personality.name} · Currently {exact(getPlayerContract(player, team).annualWage)}/year</p>
        <p>Agent · {transferAgent(player).name}</p>
      </div>
    </header>
    {requested ? <p role="status">This player has asked to leave. Resolve their request before agreeing a new deal.</p> : <>
      <p className="renewal-voice">“{preference[personality.priority]}”</p>
      {talk && <div className="renewal-reply" role="status">
        <strong>{talk.reply === 'declined' ? 'Declined' : talk.reply === 'counter' ? 'Counteroffer' : 'Accepted in principle'}</strong>
        <p>Your offer · {offerTermsLabel(talk.terms, exact)}</p>
        {talk.counter && <p>Player’s terms · {offerTermsLabel(talk.counter, exact)}</p>}
        {talk.reply === 'declined' && <p>That’s too low for me. Can you improve the package?</p>}
      </div>}
      {editing && <fieldset disabled={busy}>
        <legend>{talk ? 'Revised terms' : 'Your offer'}</legend>
        <div className="renewal-fields">
          <WageInput label="Annual salary" minimum={1000} maximum={1000000} step={1000}
            value={terms.annualWage} onChange={annualWage => setTerms({ ...terms, annualWage })} />
          <label>Contract length
            <select value={terms.yearsRemaining} onChange={event => setTerms({
              ...terms, yearsRemaining: Number(event.target.value) as ContractTerms['yearsRemaining'],
            })}>
              <option value={1}>1 year</option><option value={2}>2 years</option><option value={3}>3 years</option>
            </select>
          </label>
          <label>Playing-time promise
            <select value={terms.promisedMinutes} onChange={event => setTerms({
              ...terms, promisedMinutes: Number(event.target.value) as ContractTerms['promisedMinutes'],
            })}>
              {contractMinutes.map(minutes => <option value={minutes} key={minutes}>{minutes} min/game</option>)}
            </select>
          </label>
        </div>
        <p>Missing the promised minutes can hurt morale. You still control the rotation.</p>
      </fieldset>}
      {preview ? <div className="renewal-numbers">
        <div>Total deal<strong>{exact(salary.annualWage * salary.yearsRemaining)}</strong></div>
        <div>Projected payroll<strong>{exact(preview.payroll.wages)}</strong></div>
        <div>{preview.payroll.room < 0 ? 'Over budget' : 'Budget left'}<strong>{exact(Math.abs(preview.payroll.room))}</strong></div>
      </div> : <p role="status">Use annual wages from {exact(1000)} to {exact(1000000)} in steps of {exact(1000)}.</p>}
      {draftDisplaced && <p>This extension would leave one more draft pick unsigned. You keep their rights.</p>}
      {preview?.reason && <p role="status" className="renewal-blocked">{preview.reason}</p>}
    </>}
    <div className="renewal-actions">
      {requested ? onTalk && <button type="button" className="secondary-action" onClick={() => onTalk(playerId)}>Talk to player</button>
        : editing ? <>
          <button type="button" className="primary-action" disabled={busy || !preview || !!preview.reason}
            onClick={() => onAction({ kind: 'offer', playerId, round, terms })}>Send renewal offer</button>
          {talk?.counter && <button type="button" className="secondary-action" onClick={() => setEditing(false)}>Review counteroffer</button>}
        </> : <>
          <button type="button" className="primary-action" disabled={busy || !preview || !!preview.reason}
            onClick={() => onAction({ kind: 'confirm', playerId, round })}>{talk?.counter ? 'Sign counteroffer' : 'Sign renewal'}</button>
          {talk?.counter && <button type="button" className="secondary-action" disabled={busy} onClick={() => setEditing(true)}>Revise offer</button>}
        </>}
      <button type="button" className="secondary-action" disabled={busy && !!talk}
        onClick={() => talk ? onAction({ kind: 'withdraw', round, playerId }) : onClose()}>{talk ? 'Withdraw offer' : 'Cancel talks'}</button>
    </div>
  </section>;
}
