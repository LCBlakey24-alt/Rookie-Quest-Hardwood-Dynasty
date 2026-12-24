import { canSubmitFreeAgentOffer } from '../game/freeAgents';
import { defaultNegotiatedTerms } from '../game/contractNegotiation';
import { PlayerNameLink } from './WorldPlayerDirectory';
import { useCurrency } from './useCurrency';
import { transferAgent } from '../game/transferAgents';
import { recruitmentRules } from '../data/recruitmentRules';
import type { LeagueKey } from '../data/competitions';
import { useMemo, useState, type ReactNode } from 'react';
import { RecruitmentCompare, type RecruitmentControls } from './RecruitmentCompare';
import { filterRecruitmentMarket, shortlistIds, SHORTLIST_LIMIT } from '../game/recruitment';
import { PublicRecruitmentStats } from './PublicRecruitmentStats';
import { publicRecruitmentIndex, type PublicRecruitmentGames } from '../game/publicRecruitment';
import type { Position, Team } from '../types/basketball';
import type { FreeAgentEntry, MarketDecision, SeasonResultArchive } from '../types/careerSave';

type FreeAgentsScreenProps = {
  children?: ReactNode;
  market: FreeAgentEntry[];
  initialQuery?: string;
  league?: LeagueKey;
  activeNegotiationId?: string;
  onOpenOffers: (playerId?: string) => void;
  recruitment: RecruitmentControls;
  team: Team;
  history: SeasonResultArchive[];
  publicGames?: PublicRecruitmentGames;
  decisions: MarketDecision[];
  matchInProgress: boolean;
  nextSeason?: number;
  approvedWageLimit?: number;
};

export function FreeAgentsScreen({ children, market, initialQuery, league, team, history, publicGames, matchInProgress, nextSeason, decisions, recruitment, activeNegotiationId, onOpenOffers, approvedWageLimit }: FreeAgentsScreenProps) {
  const { compact: formatMoney } = useCurrency();
  const [query, setQuery] = useState(initialQuery ?? '');
  const [position, setPosition] = useState<Position | 'All'>('All');
  const [shortlistedOnly, setShortlistedOnly] = useState(false);
  const [affordableOnly,setAffordableOnly]=useState(false);
  const shortlist = shortlistIds(recruitment.history);
  const availableFreeAgents = filterRecruitmentMarket(market, query, position)
    .filter((entry) => !shortlistedOnly || shortlist.includes(entry.player.id))
    .filter(entry=>!affordableOnly||canSubmitFreeAgentOffer(entry.player,team,Boolean(nextSeason),{lastWage:entry.departure?.annualWage,replacementWageLimit:approvedWageLimit,negotiatedTerms:defaultNegotiatedTerms(entry,team)}).approved)
    .sort((a, b) => a.player.name.localeCompare(b.player.name, 'en-GB') || a.player.id.localeCompare(b.player.id));
  const publicStats = useMemo(() => publicRecruitmentIndex(history, new Set(market.map(({ player }) => player.id)), publicGames),
    [history, market, publicGames]);
  const openRosterSpots = Math.max(0, 14 - team.roster.length);

  return (
    <section className="roster-screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Free Agents</p>
          <h3>Available players</h3>
          <p className="muted">{nextSeason ? `Deals start in Season ${nextSeason}. Approval uses your projected roster and wages.` : 'Review public box scores, shortlist players and request scout reports.'}</p>
        </div>
        <div className="action-row"><span className="chip">{market.length} available · {openRosterSpots} squad spots</span>
          <button type="button" className="secondary-action" onClick={() => onOpenOffers()}>Open Contract Offers</button></div>
      </div>

      {league && <details className="panel"><summary>How players enter this league</summary>
        <p>{recruitmentRules[league].pathway}</p>
        <p className="muted">{recruitmentRules[league].inGame}</p>
      </details>}
      {children}
      <RecruitmentCompare market={market} recruitment={recruitment} publicStats={publicStats} />
      {decisions.length > 0 && <article className="panel" aria-label="Recent market decisions">
        <h3>Recent market decisions</h3>
        <ul>
          {[...decisions].reverse().map((decision, index) => <li key={`${decision.playerId}-${index}`}>
            {decision.playerName} signed with {decision.teamName} · Season {decision.season} · {formatMoney(decision.annualWage)}/year · {decision.minutes} planned min
          </li>)}
        </ul>
      </article>}
      <article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Market</p>
            <h3>Free agent pool</h3>
          </div>
          <span className="chip">Sorted by name</span>
        </div>

        <div className="option-row recruitment-market-search">
          <label>Search free agents <input type="search" value={query} placeholder="Name, position or former club" onChange={(event) => setQuery(event.target.value)} /></label>
          <label>Position <select value={position} onChange={(event) => setPosition(event.target.value as Position | 'All')}>
            {['All', 'PG', 'SG', 'SF', 'PF', 'C'].map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label><input type="checkbox" checked={shortlistedOnly} onChange={(event) => setShortlistedOnly(event.target.checked)} /> Shortlisted only</label>
          <label><input type="checkbox" checked={affordableOnly} onChange={e=>setAffordableOnly(e.target.checked)}/> Can afford and register (opening terms)</label>
          <small role="status">{availableFreeAgents.length} shown</small>
        </div>
        {matchInProgress && <p className="muted">Finish the match before making a contract offer.</p>}

        <div className="box-score-list full-box-score-list">
          {availableFreeAgents.map(({ player, departure }) => {
            const shortlisted = shortlist.includes(player.id);
            return <div className="box-score-row" key={player.id}>
              <div className="free-agent-info">
                <PlayerNameLink id={player.id} name={player.name}/>
                <span>Age {player.age} · {player.position} · Unsigned · Agent {transferAgent(player).name}</span>
                {departure && <span>{departure.kind === 'Expired' ? 'Contract expired at' : 'Released by'} {departure.club}</span>}
                <PublicRecruitmentStats name={player.name} lines={publicStats[player.id] ?? []} />
              </div>
              <div className="action-row">
                <button type="button" className="option-button" disabled={!shortlisted && shortlist.length >= SHORTLIST_LIMIT} aria-pressed={shortlisted}
                  aria-label={`${shortlisted ? 'Remove from shortlist' : 'Shortlist'} ${player.name}`} onClick={() => recruitment.onShortlist(player.id)}>
                  {shortlisted ? 'Shortlisted' : 'Shortlist'}
                </button>
                <button type="button" className="option-button" disabled={matchInProgress}
                  aria-label={`${activeNegotiationId === player.id ? 'View offer for' : 'Negotiate with'} ${player.name}`} onClick={() => onOpenOffers(player.id)}>
                  {activeNegotiationId === player.id ? 'View offer' : 'Negotiate'}
                </button>
              </div>
            </div>;
          })}
          {availableFreeAgents.length === 0 && <p>{market.length ? 'No players match these filters.' : 'No current free agents.'}</p>}
        </div>
      </article>
    </section>
  );
}
