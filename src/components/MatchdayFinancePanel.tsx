import { useState } from 'react';
import { useCurrency } from './useCurrency';
import { gateAmounts, gateReinvestment, gateReinvestmentLimit, gateTotals, gateWageAllowance, matchdayVenue, parkingFee, readGateLedger,
  standardTicketPrice, minTicketPrice, maxTicketPrice, isTicketPrice, type GateReceipt, type TicketPrice } from '../game/matchdayFinance';
import type { CareerHistory } from '../types/careerSave';
import type { Team } from '../types/basketball';

export function MatchdayFinancePanel({ history, season, team, options, forecast, currentPrice, locked, onPrice }: {
  history: CareerHistory; season: number; team: Team; options: GateReceipt[]; currentPrice: TicketPrice;
  forecast: (price: TicketPrice) => GateReceipt | undefined; locked: boolean; onPrice: (fixtureId: string, price: TicketPrice) => void;
}) {
  const { exact: money } = useCurrency();
  const clubId = team.id;
  const ledger = (readGateLedger(history) ?? []).filter(row => row.clubId === clubId);
  const thisSeason = ledger.filter(row => row.season === season);
  const lastSeason = ledger.filter(row => row.season === season - 1);
  const { income, parking, costs, net } = gateTotals(thisSeason);
  const newBudget = history.clubBudgetVersion === 1;
  return <article className="panel" aria-label="Matchday finances">
    <div className="panel-header"><div><p className="eyebrow">Regular-season home games</p><h3>Matchday finances</h3></div>
      <span className="chip">{money(net)} net this season</span>
    </div>
    <p>{thisSeason.length} home {thisSeason.length === 1 ? 'game' : 'games'} recorded · {money(income)} ticket sales · {money(parking)} club parking income · {money(costs)} venue and event costs</p>
    {newBudget && <details>
      <summary>Projected wage bonus next season: {money(gateReinvestment(net))}</summary>
      <p className="muted">The board adds 15% of any matchday surplus to next season’s wage allowance, up to {money(gateReinvestmentLimit)}. This season’s bonus: {money(gateWageAllowance(history, clubId))}.</p>
    </details>}
    {!newBudget && <p className="muted">Matchday income doesn’t affect wages in this career.</p>}
    {options[0] ? <>
      <h4>Next home game: {options[0].opponent}</h4>
      <p>{options[0].seats.toLocaleString('en-GB')} seats · Current price: <strong>{money(currentPrice)}</strong></p>
      <p className="muted">Capacity limits the crowd. Extra seats alone do not create demand.</p>
      <p>{matchdayVenue(team)} · {gateAmounts(options[0]).parkingSpaces.toLocaleString('en-GB')} parking spaces at {money(parkingFee)} · Club keeps {options[0].parkingShare}% of parking sales</p>
      <CustomGatePrice key={options[0].fixtureId + ':' + currentPrice} currentPrice={currentPrice} forecast={forecast} locked={locked} onPrice={onPrice} />
      <ul className="gm-price-options" aria-label="Ticket price options">
        {options.map(gate => <li className="gm-price-option" data-selected={gate.price === currentPrice || undefined} key={gate.price}>
          <strong>{money(gate.price)} per ticket</strong>
          <span>Expected attendance: {gate.attendance.toLocaleString('en-GB')}{gate.interestedFans !== undefined && gate.interestedFans > gate.seats ? ', demand ' + gate.interestedFans.toLocaleString('en-GB') : ''} · Estimated net: {money(gateAmounts(gate).net)}</span>
          <button className="secondary-action" disabled={locked || gate.price === currentPrice}
            onClick={() => onPrice(gate.fixtureId, gate.price)}>
            {gate.price === currentPrice ? `${money(gate.price)} selected` : `Set ${money(gate.price)} tickets`}
          </button>
        </li>)}
      </ul>
      <p className="muted">This price applies to this game only. Unpriced games use {money(standardTicketPrice)}. The price locks at tip-off.</p>
    </> : <p>No regular-season home games left to price.</p>}
    {thisSeason.length > 0 && <details><summary>Recent matchday receipts</summary>
      <ol className="assistant-notes" aria-label="Matchday receipts">
        {thisSeason.slice(-5).reverse().map(gate => <li className="assistant-note" key={gate.fixtureId}>
          <strong>vs {gate.opponent}</strong>
          <span>{gate.attendance.toLocaleString('en-GB')} paid · {money(gate.price)} each · {money(gateAmounts(gate).income)} ticket sales · {money(gateAmounts(gate).parking)} club parking · {money(gate.costs)} costs · {money(gateAmounts(gate).net)} net</span>
        </li>)}
      </ol>
    </details>}
    {lastSeason.length > 0 && <p className="muted">Last season: {money(gateTotals(lastSeason).net)} net across {lastSeason.length} home games.</p>}
  </article>;
}

function CustomGatePrice({currentPrice,forecast,locked,onPrice}: {
  currentPrice: TicketPrice; forecast: (price:TicketPrice)=>GateReceipt|undefined; locked:boolean; onPrice:(fixtureId:string,price:TicketPrice)=>void;
}) {
  const {exact:money,convert,fromInput,code} = useCurrency();
  const [input,setInput] = useState<string|null>(null);
  const price = fromInput(Number(input ?? convert(currentPrice)));
  const gate = isTicketPrice(price) && input !== '' ? forecast(price) : undefined;
  const standard = forecast(standardTicketPrice);
  return <section aria-label="Custom ticket price">
    <label>Ticket price ({code}) <input type="number" step="any" min={convert(minTicketPrice)} max={convert(maxTicketPrice)}
      value={input ?? convert(currentPrice)} onChange={event=>setInput(event.target.value)} disabled={locked}/></label>
    <button type="button" className="secondary-action" disabled={locked || !gate || price === currentPrice}
      onClick={()=>{if(gate) onPrice(gate.fixtureId,gate.price);}}>Set custom price</button>
    {gate && standard ? <p role="status">Projected {gate.attendance.toLocaleString('en-GB')} of {gate.seats.toLocaleString('en-GB')} seats ·
      Estimated net {money(gateAmounts(gate).net)}. {gate.attendance < standard.attendance ? 'Fan affordability: fewer supporters expected than at the standard price.' : gate.attendance > standard.attendance ? 'Fan affordability: more supporters expected than at the standard price.' : 'Expected crowd matches the standard-price forecast.'}</p>
      : <p className="muted">Choose {money(minTicketPrice)} to {money(maxTicketPrice)} in whole game-pound equivalents.</p>}
    <p className="muted">Forecast uses club and opponent reputation, league prestige and recent club form. Future results can change demand.</p>
  </section>;
}
