import { ownerFinanceLetters, ownerLetterBody } from '../game/ownerFinance';
import { transferFinances, transferMoves } from '../game/transferBook';
import { useCurrency } from './useCurrency';
import type { ReactNode } from 'react';
import { activeClubBudget } from '../game/clubBudgets';
import { replacementWageLimit } from '../game/freeAgentMarket';
import { getSigningWageLimit } from '../game/freeAgents';
import { getPayrollReleaseOptions, getTeamAnnualWages } from '../game/contracts';
import type { CareerState } from '../game/careerState';
import type { Standing, Team } from '../types/basketball';
import type { BoardEmployment } from '../game/boardEmployment';
import { BoardEmploymentPanel } from './BoardEmploymentPanel';
import { reputationReason } from '../game/clubReputation';
import { CareerStatusPanel } from './CareerStatusPanel';
import { Meter } from './Figures';

type BoardFinanceScreenProps = {
  boardConfidence: number;
  employment?: BoardEmployment;
  onReviewContracts?: () => void;
  onReviewTrades?: () => void;
  onTransfers?: () => void;
  tradeWindow: 'open' | 'busy' | 'closed';
  careerState?: CareerState;
  selectedTeam: Team;
  standings: Standing[];
  userStanding: Standing | undefined;
  matchday?: ReactNode;
  children?: ReactNode;
};

type FinanceSnapshot = {
  balance: number;
  wageBudget: number;
  currentWages: number;
  projectedRevenue: number;
  projectedCosts: number;
};

export function BoardFinanceScreen({ boardConfidence, employment, onReviewContracts, onReviewTrades, onTransfers, tradeWindow, careerState, selectedTeam, standings, userStanding, matchday, children }: BoardFinanceScreenProps) {
  const leaguePosition = userStanding?.played ? standings.findIndex((standing) => standing.teamId === selectedTeam.id) + 1 : 0;
  const model = createFinanceSnapshot(selectedTeam, leaguePosition, standings.length);
  const season = careerState?.currentSeason ?? 1;
  const fees = transferFinances({ season, moves: careerState ? transferMoves(careerState.careerHistory, season) : [] }, selectedTeam);
  const history = careerState?.careerHistory;
  const moved = history?.lastReputation;
  const standingNote = moved?.clubId === selectedTeam.id && moved.season === season - 1 ? reputationReason(moved) : `Club reputation: ${selectedTeam.reputation}.`;
  const budget = history && activeClubBudget(selectedTeam, history);
  const signingLimit = history && budget ? getSigningWageLimit(selectedTeam, replacementWageLimit(history, selectedTeam)) : undefined;
  const { exact, compact: displayMoney, code } = useCurrency();
  const ownerReview = history && ownerFinanceLetters(history).filter(row => row.clubId === selectedTeam.id && row.season < season).at(-1);
  const finance = employment || signingLimit !== undefined ? { ...model, wageBudget: employment?.wageBudget ?? signingLimit ?? model.wageBudget } : model;
  const expectations = createBoardExpectations(selectedTeam, standings.length);
  const wageUsage = Math.round((finance.currentWages / finance.wageBudget) * 100);
  const wageStatus = finance.currentWages > finance.wageBudget ? 'Over budget'
    : finance.currentWages === finance.wageBudget ? 'At budget' : 'Under budget';
  const projectedProfit = finance.projectedRevenue - finance.projectedCosts + fees.received - fees.paid;
  const spendingRoom = Math.max(0, finance.wageBudget - finance.currentWages);
  const wageAction = employment && employment.wageReview?.status !== 'Cleared'
    ? getPayrollReleaseOptions(selectedTeam, employment.wageBudget) : undefined;

  return (
    <section className="roster-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Board & Finance</p>
          <h3>{selectedTeam.name} club office</h3>
          <p className="muted">Amounts in {code}. Change currency in Settings. Season forecasts are separate from actual matchday receipts.</p>
        </div>
        <span className="chip">{boardConfidence}% confidence</span>
      </div>

      <section className="roster-summary-grid">
        <SummaryCard label="Estimated Balance" value={displayMoney(finance.balance)} helper="This estimate is not spendable cash." />
        <SummaryCard label="Wage Status" value={wageStatus} helper={`${wageUsage}% used · ${displayMoney(spendingRoom)} room`} />
        <SummaryCard label="Transfer fund" value={displayMoney(fees.balance)} helper={tradeWindow === 'closed' ? 'Registration closed' : 'Remaining fee budget'} />
        <SummaryCard label="Projection" value={displayMoney(projectedProfit)} helper={projectedProfit >= 0 ? 'Projected profit' : 'Projected loss'} />
      </section>

      {ownerReview && <details className="panel" aria-label="Annual owner review">
        <summary>Annual owner review · Season {ownerReview.season}</summary>
        {ownerLetterBody(ownerReview, exact).split('\n').map(paragraph => <p key={paragraph}>{paragraph}</p>)}
      </details>}
      <div className="office-columns">
      {employment && <BoardEmploymentPanel board={employment} clubName={selectedTeam.name} reputation={standingNote} />}
      {budget && signingLimit !== undefined && <article className="panel" aria-label="Player payroll budget">
        <div className="panel-header"><div><p className="eyebrow">Recruitment</p><h3>Player payroll budget</h3></div>
          <span className="chip">{exact(Math.max(0, signingLimit - finance.currentWages))} available per year</span></div>
        <Meter value={finance.currentWages} max={signingLimit} tone={finance.currentWages > signingLimit ? 'poor' : undefined} />
        <ul>
          <li>Annual player budget: {exact(signingLimit)}</li>
          <li>Already committed: {exact(finance.currentWages)} / yr</li>
          {employment && <li>Separate board wage target: {exact(employment.wageBudget)} / yr</li>}
        </ul>
        <details><summary>How the budget is set</summary>
          <ul>
            <li>League and club base: {exact(budget.base)} / yr</li>
            <li>League backing: {exact(budget.leagueBacking)} ({budget.growth}%)</li>
            <li>Last season’s club performance award: {exact(budget.performanceBonus)}</li>
            {budget.matchdayAllowance > 0 && <li>Matchday surplus reinvested: {exact(budget.matchdayAllowance)} / yr</li>}
          </ul>
          <p className="muted">Finish in the top quarter to earn a one-season award. League backing grows if at least 30% of regular-season games finish within eight points.</p>
        </details>
      </article>}
      <article className="panel" aria-label="Transfer finances">
        <div className="panel-header">
          <div><p className="eyebrow">Season {season}</p><h3>Transfer fund</h3></div>
          <span className="chip">{exact(fees.balance)} remaining</span>
        </div>
        <Meter value={fees.balance} max={fees.allocation + fees.received} />
        <p>Allocation {exact(fees.allocation)} · Fees received {exact(fees.received)} · Fees paid {exact(fees.paid)}</p>
        <p className="muted">Sales and loan fees go back into the fund. The receiving club covers the full wage.
          Unspent fees expire when the new season begins.</p>
        {onTransfers && <button type="button" className="secondary-action" onClick={onTransfers}>Open transfer market</button>}
      </article>
      </div>
      {employment?.wageReview && !employment.outOfWork && <article className="panel" aria-label="Board wage action">
        <h3>Board wage action</h3>
        <p>{employment.wageReview.status === 'Cleared' ? 'Payroll recovery cleared.'
          : employment.wageReview.status === 'Missed' ? `Deadline missed · league game ${employment.wageReview.deadline}.`
          : employment.wageReview.status === 'Deferred' ? 'Wage deadline deferred to next season. The savings target has not been waived.'
          : `Deadline: end of league game ${employment.wageReview.deadline} · ${employment.wageReview.deadline - employment.played} league games left.`}</p>
        {wageAction && wageAction.needed > 0 && <>
          <p>Free up <strong>{exact(wageAction.needed)}</strong> a year in current player wages to get within the board ceiling.</p>
          {wageAction.releases.length > 0 ? <>
            <p>Maximum release savings without signing replacements: {exact(wageAction.maxSavings)} a year.</p>
            <p className="muted">Up to {Math.min(wageAction.releases.length, wageAction.rosterPlaces)} of the {wageAction.releases.length} eligible contracts can be released without signing replacements.</p>
            <ul>{wageAction.releases.slice(0, 3).map(player => <li key={player.id}>{player.name} · release saves {exact(player.saving)} a year</li>)}</ul>
          </> : <p>No player can be released under the current roster and contract rules.</p>}
          {wageAction.shortfall > 0 && <p>{exact(wageAction.shortfall)} a year would still need to come from other moves. {tradeWindow === 'open'
            ? 'A lower-wage trade could help if both clubs agree.'
            : tradeWindow === 'busy' ? 'Trades are unavailable during a match.' : 'The trade window is closed.'}</p>}
          <p className="muted">{employment.wageReview.status === 'Deferred'
            ? 'The board can still act on poor results, but this deferred wage warning cannot cost you the job this season.'
            : 'Missing the deadline lowers confidence. A serious unresolved overage can cost you the job at season close.'}</p>
          <div className="action-row">
            {onReviewContracts && wageAction.releases.length > 0 && <button className="secondary-action" onClick={onReviewContracts}>Review contracts</button>}
            {onReviewTrades && wageAction.shortfall > 0 && tradeWindow === 'open' && <button className="secondary-action" onClick={onReviewTrades}>Open Trade Centre</button>}
          </div>
        </>}
      </article>}

      {Boolean(careerState?.careerHistory.boardReviews?.length) && <details className="panel">
        <summary>Past board reviews</summary>
        <ul>{careerState?.careerHistory.boardReviews?.slice(-6).reverse().map(record => (
          <li key={record.season}>Season {record.season} · {record.clubName} · {record.review} · {record.wins} wins against a target of {record.targetWins}</li>
        ))}</ul>
      </details>}

      <section className="result-grid">
        {!employment && <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Board Expectations</p>
              <h3>Season objectives</h3>
            </div>
            <span className="chip">{selectedTeam.reputation} REP</span>
          </div>

          <div className="assistant-notes">
            {expectations.map((expectation) => (
              <div className="assistant-note" key={expectation.title}>
                <strong>{expectation.title}</strong>
                <span>{expectation.body}</span>
              </div>
            ))}
          </div>
        </article>}

        {!employment && <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Recruitment Room</p>
              <h3>Wage position</h3>
            </div>
            <span className={wageUsage >= 95 ? 'chip warning' : 'chip'}>{wageStatus}</span>
          </div>

          <div className="assistant-notes">
            <div className="assistant-note">
              <strong>Wage room</strong>
              <span>{finance.currentWages > finance.wageBudget
                ? `${displayMoney(finance.currentWages - finance.wageBudget)} above the modelled annual wage budget.`
                : finance.currentWages === finance.wageBudget ? 'Current contracts exactly match the modelled annual wage budget.'
                : `${displayMoney(spendingRoom)} below the modelled annual wage budget.`}</span>
            </div>
          </div>
        </article>}
      </section>

      <section className="result-grid">
        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Finance Breakdown</p>
              <h3>Projected season</h3>
            </div>
            <span className="chip">Estimate</span>
          </div>

          <div className="box-score-list full-box-score-list">
            <FinanceRow label="Projected Revenue" value={displayMoney(finance.projectedRevenue)} helper="Estimated from reputation, table position and past titles" />
            <FinanceRow label="Projected Costs" value={displayMoney(finance.projectedCosts)} helper="Contract wages plus modelled costs based on squad size" />
            <FinanceRow label="Net transfer income" value={exact(fees.received - fees.paid)} helper="Confirmed fees included in the season projection" />
            <FinanceRow label="Wage Budget" value={exact(finance.wageBudget)} helper={employment ? 'Fixed by the board at the start of the season' : budget ? 'Approved limit for annual squad wages' : 'Modelled budget based on club reputation'} />
            <FinanceRow label="Current Contract Wages" value={exact(finance.currentWages)} helper="Calculated from player contracts" />
          </div>
        </article>

        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Club Status</p>
              <h3>Current position</h3>
            </div>
            <span className="chip">{leaguePosition ? getOrdinalPosition(leaguePosition) : 'Unranked'}</span>
          </div>

          <div className="box-score-list full-box-score-list">
            <FinanceRow label="Board Confidence" value={`${boardConfidence}%`} helper="Current career rating" />
            <FinanceRow label="League Record" value={userStanding ? `${userStanding.wins}–${userStanding.losses}` : '—'} helper="Wins–losses in the league table" />
          </div>
        </article>
      </section>

      {matchday}
      {children}
      <details><summary>Career record</summary><CareerStatusPanel careerState={careerState} /></details>
    </section>
  );
}

function SummaryCard({ label, value, helper }: { label: string; value: string; helper: string }) {
  return (
    <article className="panel roster-summary-card">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      <span className="muted">{helper}</span>
    </article>
  );
}

function FinanceRow({ label, value, helper }: { label: string; value: string; helper: string }) {
  return (
    <div className="box-score-row gm-finance-row">
      <div>
        <strong>{label}</strong>
        <span>{helper}</span>
      </div>
      <strong className="gm-finance-value">{value}</strong>
    </div>
  );
}

function createFinanceSnapshot(team: Team, leaguePosition: number, totalTeams: number): FinanceSnapshot {
  const reputationFactor = team.reputation / 100;
  const titleBonus = Math.min(team.championships, 8) * 35000;
  const tableBonus = leaguePosition > 0 ? Math.max(0, totalTeams - leaguePosition + 1) * 18000 : 0;
  const balance = Math.round(650000 + team.reputation * 12500 + titleBonus);
  const wageBudget = Math.round(240000 + team.reputation * 3900);
  const currentWages = getTeamAnnualWages(team);
  const projectedRevenue = Math.round(420000 + reputationFactor * 720000 + tableBonus + titleBonus);
  const projectedCosts = Math.round(currentWages + 320000 + team.roster.length * 12500);
  return { balance, wageBudget, currentWages, projectedRevenue, projectedCosts };
}

function createBoardExpectations(team: Team, totalTeams: number) {
  const expectedRank = Math.min(totalTeams, team.reputation >= 78 ? 3 : team.reputation >= 70 ? 8 : Math.ceil(totalTeams / 2));
  return [
    {
      title: 'Estimated league target',
      body: expectedRank > 0 ? `Top ${expectedRank} of ${totalTeams}, based on club reputation. This estimate is not a playoff qualification rule.`
        : 'No league table available.',
    },
  ];
}

function getOrdinalPosition(position: number) {
  if (position <= 0) return '—';

  const suffix = position % 10 === 1 && position % 100 !== 11
    ? 'st'
    : position % 10 === 2 && position % 100 !== 12
      ? 'nd'
      : position % 10 === 3 && position % 100 !== 13
        ? 'rd'
        : 'th';

  return `${position}${suffix}`;
}
