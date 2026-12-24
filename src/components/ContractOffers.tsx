import { useCurrency } from './useCurrency';
import { EmptyPlayerCard, PlayerCard } from './Figures';
import { PlayerPortrait } from './PlayerPortrait';
import { WageInput } from './WageInput';
import { useState } from 'react';
import { contractMinutes, type ContractTerms } from '../game/freeAgents';
import { transferAgent } from '../game/transferAgents';
import { contractNegotiationOpen, contractOfferPreview, contractTargets, defaultNegotiatedTerms, offerTermsLabel,
  visibleContractReply, type NegotiationContext } from '../game/contractNegotiation';

const blankTerms: ContractTerms = { annualWage: 0, yearsRemaining: 1, promisedMinutes: 18 };
const roles = { 8: 'Bench depth', 18: 'Rotation', 28: 'Starter minutes' } as const;

export function ContractOffers({ context, onSubmit, onConfirm, onWithdraw, initialPlayerId }: {
  context: NegotiationContext; onSubmit: (id: string, terms: ContractTerms) => void;
  onConfirm: () => void; onWithdraw: () => void; initialPlayerId?: string;
}) {
  const { history, clock, offseason, blocked } = context;
  const { exact } = useCurrency();
  const describeTerms = (terms: ContractTerms) => offerTermsLabel(terms, exact);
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

  const entry = selection && market.find(({ player }) => player.id === selection.id);
  const chosen = entry?.player;
  const baseline = entry && defaultNegotiatedTerms(entry, context.team);
  const openingPreview = entry && baseline && contractOfferPreview(context, entry.player.id, baseline);
  const demand = baseline && openingPreview && { ...baseline, annualWage: Math.max(baseline.annualWage, openingPreview.required) };

  return <section className="trade-centre" aria-label="Contract Offers">
    <div className="screen-heading"><div>
    <p className="eyebrow">Recruitment · Free agents</p>
    <h3>Contract Offers</h3>
    <p className="muted">{offseason ? `Negotiate now for Season ${clock.season + 1}. Replies arrive immediately in the offseason.`
      : 'Free agents reply after the next simulated day. A player can still sign elsewhere if you advance through a fixture.'}</p>
    </div><span className="chip">{market.length} available</span></div>
    {blocked && <p role="status">Offers are paused. Finish the current game or advance to the next preparation day.</p>}
    {current && (active || current.closed === 'signed') && <article className="panel" aria-label="Negotiation status">
      <h4>{current.playerName}</h4>
      <p className="muted">Agent · {transferAgent({ id: current.playerId }).name}</p>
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
    <div className="offer-board">
    <fieldset className="panel trade-form" disabled={lock}>
      <legend>Make an offer</legend>
      <div className="option-row">
        <label>Free agent <select value={selection?.id ?? ''} onChange={(event) => choosePlayer(event.target.value)}>
          <option value="">Choose a free agent</option>
          {market.map(({ player }) => <option key={player.id} value={player.id}>{player.name} · {player.position}</option>)}
        </select></label>
      </div>
      {!selection && <EmptyPlayerCard>Choose a player from the list to set a wage, a length and a promise of minutes.</EmptyPlayerCard>}
      {selection && <>
        {chosen && <PlayerCard player={chosen} facts={[['Agent', transferAgent({ id: chosen.id }).name]]} />}
        {chosen && demand && openingPreview && <article className="panel" aria-label="Agent opening demands">
          <strong>Agent · {transferAgent(chosen).name}</strong>
          <p>{transferAgent(chosen).brief}</p>
          <p>Opening request: {describeTerms(demand)} · {roles[demand.promisedMinutes]}</p>
          <p className="muted">Negotiable package. Wage, term, minutes and club reputation affect acceptance.</p>
          {openingPreview.ambition.refusal && <p className="warning">{openingPreview.ambition.refusal}</p>}
          {openingPreview.ambition.warning && <p>{openingPreview.ambition.warning}</p>}
          {openingPreview.rival && <p>Competing interest from {openingPreview.rival.club.name}.</p>}
          <button type="button" className="secondary-action" disabled={demand.annualWage > 1000000}
            onClick={() => patch(demand)}>Use agent opening terms</button>
        </article>}
        <div className="option-row contract-term-inputs">
          <WageInput key={selection.id} label="Annual salary" minimum={1000} maximum={1000000} step={1000}
            value={selection.terms.annualWage} onChange={annualWage => patch({ annualWage })} />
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
      <button className="primary-action" type="button" disabled={!preview?.offered.approved} onClick={() => selection && onSubmit(selection.id, selection.terms)}>Send contract offer</button>
    </fieldset>
    <article className="panel offer-market" aria-label="Available free agents">
      <div className="panel-header"><h3>Available now</h3><span className="muted">A to Z</span></div>
      {market.length ? <ul className="person-list">{market.map(({ player }) => <li key={player.id}>
        <button type="button" aria-pressed={selection?.id === player.id} disabled={lock} onClick={() => choosePlayer(player.id)}>
          <PlayerPortrait player={player} compact decorative />
          <span><strong>{player.name}</strong><small>{player.position} · Age {player.age}</small></span>
        </button>
      </li>)}</ul> : <p className="muted">Nobody is available right now.</p>}
    </article>
    </div>
  </section>;
}
