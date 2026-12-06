import { useState } from 'react';
import { RecruitmentCompare, type RecruitmentControls } from './RecruitmentCompare';
import { filterRecruitmentMarket, shortlistIds, SHORTLIST_LIMIT } from '../game/recruitment';
import { SeasonStatLine } from './SeasonStatLine';
import { canSignFreeAgent, createFreeAgentContract, getFreeAgentFitLabel, getFreeAgentInterest } from '../game/freeAgents';
import { BENCH_OFFER_MINUTES, ROTATION_OFFER_MINUTES, type MarketChoice, type RivalBid } from '../game/rivalMarket';
import { formatMoney } from '../game/contracts';
import type { Position, Team } from '../types/basketball';
import type { FreeAgentEntry, MarketDecision, SeasonResultArchive } from '../types/careerSave';

type FreeAgentsScreenProps = {
  market: FreeAgentEntry[];
  activeNegotiationId?: string;
  onOpenOffers: () => void;
  recruitment: RecruitmentControls;
  team: Team;
  wageLimit: number;
  history: SeasonResultArchive[];
  bids: Record<string, RivalBid | undefined>;
  decisions: MarketDecision[];
  matchInProgress: boolean;
  nextSeason?: number;
  onSignFreeAgent: (playerId: string, choice?: MarketChoice) => void;
};

const offerRules = (entry: FreeAgentEntry, wageLimit: number) => ({
  lastWage: entry.departure?.annualWage, replacementWageLimit: wageLimit,
});
const exactWage = (value: number) => `£${value.toLocaleString('en-GB')}`;

export function FreeAgentsScreen({ market, team, wageLimit, history, matchInProgress, nextSeason, onSignFreeAgent, bids, decisions, recruitment, activeNegotiationId, onOpenOffers }: FreeAgentsScreenProps) {
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState<Position | 'All'>('All');
  const [shortlistedOnly, setShortlistedOnly] = useState(false);
  const [signableOnly, setSignableOnly] = useState(false);
  const shortlist = shortlistIds(recruitment.history);
  const offseason = Boolean(nextSeason);
  const availableFreeAgents = filterRecruitmentMarket(market, query, position)
    .filter((entry) => (!shortlistedOnly || shortlist.includes(entry.player.id))
      && (!signableOnly || (!matchInProgress && canSignFreeAgent(entry.player, team, offseason, offerRules(entry, wageLimit)).approved)))
    .sort((a, b) => getMarketScore(b, team, offseason, wageLimit) - getMarketScore(a, team, offseason, wageLimit));
  const bestOverall = [...market].sort((a, b) => b.player.overall - a.player.overall)[0]?.player;
  const bestProspect = [...market].sort((a, b) => b.player.potential - a.player.potential)[0]?.player;
  const approvedCount = matchInProgress ? 0 : market.filter((entry) => canSignFreeAgent(entry.player, team, offseason, offerRules(entry, wageLimit)).approved).length;
  const interestedCount = market.filter(({ player }) => getFreeAgentInterest(player, team) !== 'Unlikely').length;
  const openRosterSpots = Math.max(0, 14 - team.roster.length);

  return (
    <section className="roster-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Free Agents</p>
          <h3>Available players</h3>
          <p className="muted">{nextSeason ? `Deals start in Season ${nextSeason}. Approval uses your projected roster and wages.` : 'Scout unsigned players, compare fit and add depth to your squad.'}</p>
        </div>
        <div className="action-row"><span className="chip">{market.length} available · {approvedCount} approved</span>
          <button type="button" className="secondary-action" onClick={onOpenOffers}>Open Contract Offers</button></div>
      </div>

      <section className="roster-summary-grid">
        <SummaryCard label="Best Overall" value={bestOverall?.name ?? 'None'} helper={bestOverall ? `${bestOverall.overall} OVR · ${bestOverall.position}` : 'Market empty'} />
        <SummaryCard label="Best Prospect" value={bestProspect?.name ?? 'None'} helper={bestProspect ? `${bestProspect.potential} POT · Age ${bestProspect.age}` : 'Market empty'} />
        <SummaryCard label="Interested" value={interestedCount.toString()} helper="Open or better interest" />
        <SummaryCard label="Roster Space" value={openRosterSpots.toString()} helper="Suggested max squad: 14" />
      </section>

      <RecruitmentCompare market={market} team={team} recruitment={recruitment} />
      {decisions.length > 0 && <article className="panel" aria-label="Recent market decisions">
        <h3>Recent market decisions</h3>
        <ul>
          {[...decisions].reverse().map((decision, index) => <li key={`${decision.playerId}-${index}`}>
            {decision.playerName} signed with {decision.teamName} · Season {decision.season} · {formatMoney(decision.annualWage)}/year · {decision.minutes} planned min · {decision.reason}
          </li>)}
        </ul>
      </article>}
      <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Market</p>
            <h3>Free agent pool</h3>
          </div>
          <span className="chip">Sorted by fit</span>
        </div>

        <div className="option-row recruitment-market-search">
          <label>Search free agents <input type="search" value={query} placeholder="Name, role or former club" onChange={(event) => setQuery(event.target.value)} /></label>
          <label>Position <select value={position} onChange={(event) => setPosition(event.target.value as Position | 'All')}>
            {['All', 'PG', 'SG', 'SF', 'PF', 'C'].map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label><input type="checkbox" checked={shortlistedOnly} onChange={(event) => setShortlistedOnly(event.target.checked)} /> Shortlisted only</label>
          <label><input type="checkbox" checked={signableOnly} onChange={(event) => setSignableOnly(event.target.checked)} /> Approved only</label>
          <small role="status">{availableFreeAgents.length} shown</small>
        </div>
        <div className="assistant-notes" style={{ marginBottom: '1rem' }}>
          <div className="assistant-note">
            <strong>Market sorting</strong>
            <span>Players are ranked by board approval, interest, team fit, OVR and potential upside.</span>
            {Object.values(bids).some(Boolean) && <span>Offers are decided straight away. Unanswered rival offers close when the next fixture starts.</span>}
            {matchInProgress && <span>Finish the match before signing players.</span>}
          </div>
        </div>

        <div className="box-score-list full-box-score-list">
          {availableFreeAgents.map((entry) => (
            <FreeAgentRow key={entry.player.id} entry={entry} team={team} offseason={offseason} wageLimit={wageLimit}
              history={history} matchInProgress={matchInProgress || activeNegotiationId === entry.player.id} onSignFreeAgent={onSignFreeAgent} bid={bids[entry.player.id]}
              shortlisted={shortlist.includes(entry.player.id)} shortlistFull={shortlist.length >= SHORTLIST_LIMIT}
              onShortlist={() => recruitment.onShortlist(entry.player.id)} />
          ))}
          {availableFreeAgents.length === 0 && (
            <div className="box-score-row">
              <div>
                <strong>{market.length ? 'No players match these filters' : 'Market empty'}</strong>
                <span>{market.length ? 'Change the search or filters to see more players.' : 'No current free agents.'}</span>
              </div>
            </div>
          )}
        </div>
      </article>
    </section>
  );
}

function FreeAgentRow({ entry, team, offseason, wageLimit, history, matchInProgress, onSignFreeAgent, bid, shortlisted, shortlistFull, onShortlist }:
  Omit<FreeAgentsScreenProps, 'market' | 'nextSeason' | 'bids' | 'decisions' | 'recruitment' | 'onOpenOffers' | 'activeNegotiationId'> & {
    entry: FreeAgentEntry; offseason: boolean; bid?: RivalBid; shortlisted: boolean; shortlistFull: boolean; onShortlist: () => void;
  }) {
  const { player, departure } = entry;
  const rules = offerRules(entry, wageLimit);
  const contract = createFreeAgentContract(player, team, rules.lastWage);
  const approval = canSignFreeAgent(player, team, offseason, rules);
  const canSign = approval.approved && !matchInProgress;
  const previousSeasons = history.flatMap((season) => {
    const league = season.managedClubPlayers?.league.find((row) => row.playerId === player.id);
    const playoffs = season.managedClubPlayers?.playoffs.find((row) => row.playerId === player.id);
    return league || playoffs ? [{ seasonNumber: season.seasonNumber, league, playoffs }] : [];
  }).reverse();
  const interest = getFreeAgentInterest(player, team);
  const fit = getFreeAgentFitLabel(player, team);

  return (
    <div className="box-score-row">
      <div>
        <strong>{player.name}</strong>
        <span>{player.age} · {player.position} · {player.archetype} · {fit}</span>
        <button type="button" className="option-button" disabled={!shortlisted && shortlistFull} aria-pressed={shortlisted}
          aria-label={`${shortlisted ? 'Remove from shortlist' : 'Shortlist'} ${player.name}`} onClick={onShortlist}>
          {shortlisted ? 'Shortlisted' : 'Shortlist'}
        </button>
        {departure && <span>{departure.kind === 'Expired' ? 'Contract expired at' : 'Released by'} {departure.club}</span>}
        <span>{approval.reason} · Projected wages: {exactWage(approval.projectedWages)} · Signing limit: {exactWage(approval.wageLimit)}</span>
        {bid && <p><strong>Rival offer: {bid.club.name}</strong> {formatMoney(bid.annualWage)}/year · {bid.minutes} planned min</p>}
        {previousSeasons.length > 0 && <details>
          <summary>{player.name} past performance</summary>
          {previousSeasons.map(({ seasonNumber, league, playoffs }) => (
            <div key={seasonNumber}>
              {league && <p><strong>Season {seasonNumber} league:</strong> <SeasonStatLine row={league} /></p>}
              {playoffs && <p><strong>Season {seasonNumber} playoffs:</strong> <SeasonStatLine row={playoffs} /></p>}
            </div>
          ))}
        </details>}
      </div>
      <StatBlock label="OVR" value={player.overall.toString()} />
      <StatBlock label="POT" value={player.potential.toString()} />
      {entry.intakeSeason && <StatBlock label="INTAKE" value={`Season ${entry.intakeSeason}`} />}
      <StatBlock label="WAGE" value={formatMoney(contract.annualWage)} />
      <StatBlock label="INT" value={interest} />
      {bid ? <div className="action-row">
        <button type="button" className="option-button" disabled={!canSign} aria-label={`Offer bench minutes to ${player.name}`} onClick={() => onSignFreeAgent(player.id, BENCH_OFFER_MINUTES)}>Offer {BENCH_OFFER_MINUTES} min</button>
        <button type="button" className="option-button active" disabled={!canSign} aria-label={`Offer rotation minutes to ${player.name}`} onClick={() => onSignFreeAgent(player.id, ROTATION_OFFER_MINUTES)}>Offer {ROTATION_OFFER_MINUTES} min</button>
        <button type="button" className="option-button" disabled={matchInProgress} aria-label={`Pass on ${player.name}`} onClick={() => onSignFreeAgent(player.id, 'Pass')}>Pass</button>
      </div> : <button className={canSign ? 'option-button active' : 'option-button'} disabled={!canSign}
        aria-label={canSign ? `Sign ${player.name}` : `Signing blocked: ${player.name}`} onClick={() => onSignFreeAgent(player.id)}>
        {canSign ? 'Sign' : 'Blocked'}
      </button>}
    </div>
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

function StatBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-block">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function getMarketScore(entry: FreeAgentEntry, team: Team, offseason: boolean, wageLimit: number) {
  const { player } = entry;
  const approval = canSignFreeAgent(player, team, offseason, offerRules(entry, wageLimit));
  const interest = getFreeAgentInterest(player, team);
  const fit = getFreeAgentFitLabel(player, team);
  const approvalScore = approval.approved ? 100 : -100;
  const interestScore = interest === 'Very Interested' ? 40 : interest === 'Interested' ? 25 : interest === 'Open' ? 10 : -40;
  const fitScore = fit === 'Fills need' ? 24 : fit === 'Ready rotation' ? 18 : fit === 'Upside punt' ? 14 : fit === 'Veteran cover' ? 8 : 4;
  const upsideScore = Math.max(0, player.potential - player.overall) * 1.5;

  return approvalScore + interestScore + fitScore + player.overall + upsideScore;
}
