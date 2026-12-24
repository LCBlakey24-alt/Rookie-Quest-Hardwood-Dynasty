import { PlayerNameLink } from './WorldPlayerDirectory';
import { PlayerPortrait } from './PlayerPortrait';
import { transferMoves } from '../game/transferBook';
import { useCurrency } from './useCurrency';
import { playerRetiresThisOffseason } from '../game/careerPipeline';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { currentRenewal, renewalPreview, type RenewalAction } from '../game/renewalTalks';
import { transferRequested } from '../game/dressingRoom';
import { RenewalTalks } from './RenewalTalks';
import { ContractsPlanner } from './ContractsPlanner';
import { SeasonStatLine } from './SeasonStatLine';
import { aggregateSeasonPlayers } from '../game/seasonPlayerStats';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { CareerHistory, SeasonResultArchive } from '../types/careerSave';
import { canReleasePlayer, createRenewedContract, getContractRiskLabel, getExpiringPlayers, getPlayerContract, getReleaseSaving, getTeamAnnualWages } from '../game/contracts';
import type { Player, Team } from '../types/basketball';

type ContractsScreenProps = {
  team: Team;
  season: number;
  history: CareerHistory;
  onOpenMarket: () => void;
  leagueResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  previousSeason?: SeasonResultArchive;
  matchInProgress: boolean;
  onReleasePlayer: (playerId: string) => void;
  onRenewContract: (action: RenewalAction) => void;
  onTransfer?: (playerId: string) => void;
  onTalk?: (playerId: string) => void;
};

export function ContractsScreen({ team, season, history, onOpenMarket, leagueResults, playoffResults, previousSeason, onReleasePlayer, onRenewContract, matchInProgress, onTalk, onTransfer }: ContractsScreenProps) {
  const { compact: formatMoney } = useCurrency();
  const [league, playoffs] = useMemo(() => [leagueResults, playoffResults].map((results) =>
    new Map(aggregateSeasonPlayers(results, team.id).map((row) => [row.playerId, row]))),
    [leagueResults, playoffResults, team.id]);
  const previous = previousSeason?.managedClubPlayers;
  const [draftId, setDraftId] = useState<string>();
  const [signedId, setSignedId] = useState<string>();
  const talk = currentRenewal(team, history, season);
  const signed = team.roster.find(p => p.id === signedId && p.nextSeasonContract);
  function act(action: RenewalAction) {
    if (action.kind === 'confirm' || action.kind === 'quick') setSignedId(action.playerId);
    setDraftId(undefined);
    onRenewContract(action);
  }
  const annualWages = getTeamAnnualWages(team);
  const expiringPlayers = getExpiringPlayers(team);
  const negotiating = expiringPlayers.find(p => p.id === (talk?.playerId ?? draftId));
  const highRiskPlayers = team.roster.filter((player) => getContractRiskLabel(player, team) === 'High risk');
  const bargainPlayers = team.roster.filter((player) => getContractRiskLabel(player, team) === 'Bargain');
  const highestPaid = [...team.roster].sort((a, b) => getPlayerContract(b, team).annualWage - getPlayerContract(a, team).annualWage)[0];
  const bestValue = [...team.roster].sort((a, b) => getValueScore(b, team) - getValueScore(a, team))[0];
  const sortedRoster = [...team.roster].sort((a, b) => getContractPriorityScore(b, team) - getContractPriorityScore(a, team));

  return (
    <section className="roster-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Contracts</p>
          <h3>{team.name} wage structure</h3>
          <p className="muted">Compare wages and renewal offers with what each player produced on court.</p>
        </div>
        <span className="chip">{formatMoney(annualWages)} annual wages</span>
      </div>

      <ContractsPlanner key={season} team={team} history={history} season={season} onOpenMarket={onOpenMarket} />

      {team.loanedOut?.length ? <article className="panel" aria-label="Returning loans">
        <h3>Returning from loan</h3>
        <p className="muted">The borrowing club covers this season’s wage. These players count towards your next payroll.</p>
        {team.loanedOut.map(p => {
          const move = transferMoves(history, season).find(m => m.playerId === p.id && m.season === season);
          return <p key={p.id}><strong>{p.name}</strong> · {move?.toName ?? 'On loan'} · {formatMoney(getPlayerContract(p, team).annualWage)} per year</p>;
        })}
      </article> : null}

      {negotiating ? <RenewalTalks key={`${negotiating.id}-${talk?.round ?? 0}`} player={negotiating}
        team={team} history={history} season={season} talk={talk} busy={matchInProgress}
        onClose={() => setDraftId(undefined)} onAction={act} onTalk={onTalk} />
        : signed?.nextSeasonContract && <p className="renewal-signed" role="status">
          {signed.name} signed for Season {season + 1} · {formatMoney(signed.nextSeasonContract.annualWage)}/year
          {signed.nextSeasonContract.promisedMinutes && ` · ${signed.nextSeasonContract.promisedMinutes} min/game promised`}
        </p>}

      <section className="roster-summary-grid">
        <SummaryCard label="Annual Wages" value={formatMoney(annualWages)} helper="Current squad commitment" />
        <SummaryCard label="High Risk" value={highRiskPlayers.length.toString()} helper="Key expiring contracts" />
        <SummaryCard label="Expiring Deals" value={expiringPlayers.length.toString()} helper="Players with 1 year left" />
        <SummaryCard label="Bargains" value={bargainPlayers.length.toString()} helper={bestValue ? `Best value: ${bestValue.name}` : 'No clear bargains'} />
      </section>

      <section className="result-grid">
        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Contract Risk</p>
              <h3>Priority decisions</h3>
            </div>
            <span className="chip">Sorted by urgency</span>
          </div>

          <div className="assistant-notes">
            {createContractNotes(team, formatMoney).map((note) => (
              <div className="assistant-note" key={note.title}>
                <strong>{note.title}</strong>
                <span>{note.body}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel result-detail-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Wage Structure</p>
              <h3>Top earners and value</h3>
            </div>
            <span className="chip">Finance view</span>
          </div>

          <div className="assistant-notes">
            <div className="assistant-note">
              <strong>Highest paid</strong>
              <span>{highestPaid.name} earns {formatMoney(getPlayerContract(highestPaid, team).annualWage)} per year.</span>
            </div>
            <div className="assistant-note">
              <strong>Best value</strong>
              <span>{bestValue.name} offers the best current balance of OVR, upside and wage.</span>
            </div>
          </div>
        </article>
      </section>

      <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Squad Contracts</p>
            <h3>Priority wage table</h3>
          </div>
          <span className="chip">Renewals · risks · bargains</span>
        </div>

        <p className="muted">Ordered by renewal urgency, wage risk, release value, annual wage and squad importance.</p>

        <div className="box-score-list full-box-score-list">
          {sortedRoster.map((player) => (
            <ContractRow key={player.id} player={player} team={team} history={history} season={season}
              matchInProgress={matchInProgress} onReleasePlayer={onReleasePlayer} onRenewContract={act}
              onTransfer={onTransfer} onTalk={onTalk} activeId={negotiating?.id} onNegotiate={() => setDraftId(player.id)}>
              <details>
                <summary>{player.name} season performance</summary>
                <p><strong>Season {season} league:</strong> <SeasonStatLine row={league.get(player.id)} /></p>
                <p><strong>Season {season} playoffs:</strong> <SeasonStatLine row={playoffs.get(player.id)} /></p>
                {previous && (
                  <>
                    <p><strong>Season {previousSeason?.seasonNumber} league:</strong> <SeasonStatLine row={previous.league.find((row) => row.teamId === team.id && row.playerId === player.id)} /></p>
                    <p><strong>Season {previousSeason?.seasonNumber} playoffs:</strong> <SeasonStatLine row={previous.playoffs.find((row) => row.teamId === team.id && row.playerId === player.id)} /></p>
                  </>
                )}
              </details>
            </ContractRow>
          ))}
        </div>
      </article>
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

type ContractRowProps = Pick<ContractsScreenProps, 'team' | 'history' | 'season' | 'matchInProgress' |
  'onReleasePlayer' | 'onRenewContract' | 'onTalk' | 'onTransfer'> & {
    player: Player; children: ReactNode; activeId?: string; onNegotiate: () => void;
  };
function ContractRow({ onReleasePlayer, onRenewContract, player, team, children, matchInProgress,
  onTransfer, onTalk, activeId, onNegotiate, history, season }: ContractRowProps) {
  const { compact: formatMoney } = useCurrency();
  const contract = getPlayerContract(player, team);
  const renewedContract = createRenewedContract(player, team);
  const releaseApproval = canReleasePlayer(team, player.id);
  const risk = getContractRiskLabel(player, team);
  const retiring = playerRetiresThisOffseason(player);
  const requested = transferRequested(history, team, season, player.id);
  const canRenew = !player.loan && !retiring && !requested && !player.nextSeasonContract && contract.yearsRemaining <= 1;
  const standard = canRenew && renewalPreview(team, history, season, player);

  return (
    <div className="box-score-row contract-row">
      <PlayerPortrait player={player} team={team} compact decorative />
      <div className="contract-row-info">
        <strong><PlayerNameLink id={player.id} name={player.name}/></strong>
        <span>{player.position} · {player.role} · {player.overall} OVR · {player.potential} POT · {getContractTag(player, team)}</span>
        {retiring && <span>Retiring at the end of this season.</span>}
        {!retiring && player.nextSeasonContract && <span>Agreed for next season: {formatMoney(player.nextSeasonContract.annualWage)} / {player.nextSeasonContract.yearsRemaining} {player.nextSeasonContract.yearsRemaining === 1 ? 'year' : 'years'}</span>}
        {contract.promisedMinutes !== undefined && <span>Promised role: {contract.promisedMinutes} min/game</span>}
        {player.nextSeasonContract?.promisedMinutes !== undefined && <span>Next season: {player.nextSeasonContract.promisedMinutes} min/game promised</span>}
        {canRenew && <span>Renewal offer for next season: {formatMoney(renewedContract.annualWage)} / {renewedContract.yearsRemaining} year{renewedContract.yearsRemaining === 1 ? '' : 's'}</span>}
        {standard && standard.reason && <span>{standard.reason}</span>}
        {requested && <span>Transfer requested · Renewals on hold</span>}
        {canRenew && activeId && <span>{activeId === player.id ? 'Renewal talks open above' : 'Finish the open talks to negotiate.'}</span>}
        {children}
        {player.loan ? <span>Borrowed from {player.loan.parentName} until season end. You cover the full wage.</span> : <span>Release saving: {formatMoney(getReleaseSaving(player, team))} · {matchInProgress ? 'Finish the match before releasing players' : releaseApproval.reason}</span>}
      </div>
      <StatBlock label="WAGE" value={formatMoney(contract.annualWage)} />
      <StatBlock label={player.loan ? "LOAN" : "YRS"} value={player.loan ? "Season end" : contract.yearsRemaining === 0 && player.nextSeasonContract ? 'Next year' : contract.yearsRemaining.toString()} />
      <div className="stat-block contract-risk" data-risk={risk}><strong>{risk}</strong><span>RISK</span></div>
      <div className="contract-row-actions">
        {canRenew && <>
          <button className="option-button active" disabled={matchInProgress || !!activeId || !standard || !!standard.reason}
            onClick={() => onRenewContract({ kind: 'quick', playerId: player.id })}>Renew</button>
          <button className="option-button" disabled={matchInProgress || !!activeId} onClick={onNegotiate}>Negotiate</button>
        </>}
        {requested && onTalk && <button className="option-button active" onClick={() => onTalk(player.id)}>Talk to player</button>}
        {onTransfer && !player.loan && !player.nextSeasonContract && <button className="option-button"
          onClick={() => onTransfer(player.id)}>Review offers</button>}
        {!player.loan && <button className="option-button" disabled={!releaseApproval.approved || matchInProgress} onClick={() => onReleasePlayer(player.id)}>
          Release
        </button>}
      </div>
    </div>
  );
}

function StatBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-block">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function createContractNotes(team: Team, formatMoney: (value: number) => string) {
  const expiringPlayers = getExpiringPlayers(team);
  const renewalNeeded = expiringPlayers.filter((player) => getPlayerContract(player, team).status === 'Renewal Needed');
  const expensivePlayers = team.roster.filter((player) => getContractRiskLabel(player, team) === 'Expensive');
  const bargains = team.roster.filter((player) => getContractRiskLabel(player, team) === 'Bargain');
  const releasable = team.roster.filter((player) => canReleasePlayer(team, player.id).approved).sort((a, b) => getReleaseSaving(b, team) - getReleaseSaving(a, team));
  const notes = [];

  if (renewalNeeded.length > 0) {
    notes.push({
      title: 'Renewal priority',
      body: `${renewalNeeded[0].name} is entering the final year and should be reviewed before bigger clubs circle.`,
    });
  }

  if (expensivePlayers.length > 0) {
    notes.push({
      title: 'Wage efficiency concern',
      body: `${expensivePlayers[0].name} is flagged as expensive compared with squad value. Monitor performance before extending.`,
    });
  }

  if (releasable.length > 0) {
    notes.push({
      title: 'Potential wage trimming',
      body: `${releasable[0].name} could be released to save ${formatMoney(getReleaseSaving(releasable[0], team))}.`,
    });
  }

  if (bargains.length > 0) {
    notes.push({
      title: 'Value contract',
      body: `${bargains[0].name} looks like strong value. Long-term retention could protect squad value.`,
    });
  }

  if (expiringPlayers.length === 0) {
    notes.push({
      title: 'Contract stability',
      body: 'The squad has no urgent expiring deals. Recruitment planning can take priority.',
    });
  }

  return notes;
}

function getContractPriorityScore(player: Player, team: Team) {
  const contract = getPlayerContract(player, team);
  const risk = getContractRiskLabel(player, team);
  const releaseApproval = canReleasePlayer(team, player.id);
  const riskScore = risk === 'High risk' ? 120 : risk === 'Expiring' ? 90 : risk === 'Expensive' ? 65 : risk === 'Bargain' ? 45 : 20;
  const renewalScore = contract.yearsRemaining <= 1 ? 70 : 0;
  const releaseScore = releaseApproval.approved ? getReleaseSaving(player, team) / 5000 : 0;

  return riskScore + renewalScore + releaseScore + contract.annualWage / 7000 + player.overall;
}

function getContractTag(player: Player, team: Team) {
  const risk = getContractRiskLabel(player, team);
  if (risk === 'On loan') return 'Season loan';
  if (risk === 'High risk') return 'Priority renewal';
  if (risk === 'Expiring') return 'Expiring deal';
  if (risk === 'Expensive') return 'Wage concern';
  if (risk === 'Bargain') return 'Value deal';
  return 'Stable deal';
}

function getValueScore(player: Player, team: Team) {
  const contract = getPlayerContract(player, team);
  const upside = Math.max(0, player.potential - player.overall);
  return player.overall * 1.5 + upside * 2 - contract.annualWage / 12000;
}
