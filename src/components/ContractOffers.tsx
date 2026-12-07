import { budgetMoney } from '../game/clubBudgets';
import { isBSBLRules } from '../game/competitionRules';
import { useState } from 'react';
import { contractMinutes, type ContractTerms } from '../game/freeAgents';
import { contractNegotiationOpen, contractOfferPreview, contractTargets, offerTermsLabel,
  visibleContractReply, type NegotiationContext } from '../game/contractNegotiation';

const blankTerms: ContractTerms = { annualWage: 0, yearsRemaining: 1, promisedMinutes: 18 };
const roles = { 8: 'Bench depth', 18: 'Rotation', 28: 'Starter minutes' } as const;

export function ContractOffers({ context, onSubmit, onConfirm, onWithdraw, initialPlayerId }: {
  context: NegotiationContext; onSubmit: (id: string, terms: ContractTerms) => void;
  onConfirm: () => void; onWithdraw: () => void; initialPlayerId?: string;
}) {
  const { history, clock, offseason, blocked } = context;
  const prototypeUnits = history.clubBudgetVersion === 1 && !isBSBLRules(history.competitionRulesId);
  const exact = (value: number) => budgetMoney(value, prototypeUnits);
  const describeTerms = (terms: ContractTerms) => prototypeUnits
    ? `${exact(terms.annualWage)}/year · ${terms.yearsRemaining} year${terms.yearsRemaining === 1 ? '' : 's'} · ${terms.promisedMinutes} min/game`
    : offerTermsLabel(terms);
  const market = [...contractTargets(context)].sort((a, b) => a.player.name.localeCompare(b.player.name, 'en-GB') || a.player.id.localeCompare(b.player.id));
  const [selection, setSelection] = useState<{ id: string; terms: ContractTerms } | undefined>(() =>
    initialPlayerId && market.some(({ player }) => player.id === initialPlayerId) ? { id: initialPlayerId, terms: blankTerms } : undefined);
  const current = history.contractOffer;
  const active = current && current.offseason === offseason && contractNegotiationOpen(current, clock, market) ? current : undefined;
  const waiting = active && !visibleContractReply(active, clock);
  const accepted = Boolean(active && !waiting && active.reply.kind === 'accept');
  const confirmation = accepted && active ? contractOfferPreview(context, active.playerId, active.terms) : null;
  const preview = selection ? contractOfferPreview(context, selection.id, selection.terms) : null;
  const lock = !!blocked || !!waiting || accepted;
  function choosePlayer(id: string) {
    const entry = market.find(({ player }) => player.id === id);
    setSelection(entry ? { id, terms: blankTerms } : undefined);
  }
  function patch(terms: Partial<ContractTerms>) {
    setSelection((currentSelection) => currentSelection && { ...currentSelection, terms: { ...currentSelection.terms, ...terms } });
  }

  return <section className="panel trade-centre" aria-label="Contract Offers">
    <h3>Contract Offers</h3>
    <p className="muted">{offseason ? `Negotiate now for Season ${clock.season + 1}. Replies arrive immediately in the offseason.`
      : 'Free agents reply after the next simulated day. A player can still sign elsewhere if you advance through a fixture.'}</p>
    {blocked && <p role="status">Offers are unavailable until the club can advance its week or enters the offseason.</p>}
    {current && (active || current.closed === 'signed') && <article className="panel" aria-label="Negotiation status">
      <h4>{current.playerName}</h4>
      <p>{describeTerms(current.terms)} · {exact(current.terms.annualWage * current.terms.yearsRemaining)} total</p>
      {current.closed === 'signed' ? <p role="status">Signed · Starts Season {current.startsSeason}</p> :
        waiting ? <p role="status">Awaiting the player’s reply · Next simulated day</p> : <>
          <p role="status">{current.reply.kind === 'accept' ? 'Accepted in principle' : current.reply.kind === 'counter' ? 'Counteroffer' : 'Declined'}: {current.reply.reason}</p>
          {current.reply.kind === 'counter' && <p>Player’s terms: {describeTerms(current.reply.terms)}</p>}
        </>}
      {active && <div className="action-row">
        {accepted && <button className="primary-action" type="button"
          disabled={!confirmation?.offered.approved || active.terms.annualWage < confirmation.required} onClick={onConfirm}>Sign agreed contract</button>}
        {!waiting && active.reply.kind === 'counter' && <button className="secondary-action" type="button" onClick={() => {
          if (active.reply.kind === 'counter') setSelection({ id: active.playerId, terms: active.reply.terms });
        }}>Load counteroffer</button>}
        <button className="secondary-action" type="button" onClick={onWithdraw}>Withdraw offer</button>
      </div>}
      {accepted && confirmation && (!confirmation.offered.approved || active!.terms.annualWage < confirmation.required) && <p className="warning">
        {!confirmation.offered.approved ? confirmation.offered.reason : 'The player has better terms elsewhere. Withdraw and make a new offer.'}
      </p>}
    </article>}
    {current && !active && !current.closed && <p role="status">The previous offer has expired. No contract was signed.</p>}
    <fieldset className="trade-form" disabled={lock}>
      <legend>Make an offer</legend>
      <div className="option-row">
        <label>Free agent <select value={selection?.id ?? ''} onChange={(event) => choosePlayer(event.target.value)}>
          <option value="">Choose a free agent</option>
          {market.map(({ player }) => <option key={player.id} value={player.id}>{player.name} · {player.position}</option>)}
        </select></label>
      </div>
      {selection && <>
        <div className="option-row contract-term-inputs">
          <label>Annual salary ({prototypeUnits ? 'FU' : '£'}) <input type="number" min={1000} max={1000000} step={1000} value={selection.terms.annualWage || ''}
            onChange={(event) => patch({ annualWage: Number(event.target.value) })} /></label>
          <label>Contract length <select value={selection.terms.yearsRemaining}
            onChange={(event) => patch({ yearsRemaining: Number(event.target.value) as ContractTerms['yearsRemaining'] })}>
            <option value={1}>1 year</option><option value={2}>2 years</option><option value={3}>3 years</option>
          </select></label>
          <label>Playing-time promise <select value={selection.terms.promisedMinutes}
            onChange={(event) => patch({ promisedMinutes: Number(event.target.value) as ContractTerms['promisedMinutes'] })}>
            {contractMinutes.map((minutes) => <option key={minutes} value={minutes}>{roles[minutes]} · {minutes} min/game</option>)}
          </select></label>
        </div>
        <p className="muted">A promise sets the player’s morale expectations. It doesn’t lock your rotation.</p>
        {preview ? <>
          <p className="muted">Total: {exact(selection.terms.annualWage * selection.terms.yearsRemaining)} · Projected annual payroll: {exact(preview.offered.projectedWages)}
            {' '}of {exact(preview.offered.wageLimit)} · {preview.offered.reason}</p>

        </> : <p className="warning">Use whole {exact(1000)} increments and valid terms for an available player.</p>}
      </>}
      <button className="option-button" type="button" disabled={!preview?.offered.approved} onClick={() => selection && onSubmit(selection.id, selection.terms)}>Send contract offer</button>
    </fieldset>
  </section>;
}
