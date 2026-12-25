import { pageWindow } from '../singleScreen';
import { ViewportPages } from './ViewportPages';
import { freeAgentDirectoryRows,freeAgentEvidence,type FreeAgentFilters } from '../game/freeAgentDirectory';
import { defaultNegotiatedTerms } from '../game/contractNegotiation';
import { PlayerNameLink } from './WorldPlayerDirectory';
import { useCurrency } from './useCurrency';
import { transferAgent } from '../game/transferAgents';
import { recruitmentRules } from '../data/recruitmentRules';
import type { LeagueKey } from '../data/competitions';
import { useMemo, useState, type ReactNode } from 'react';
import { RecruitmentCompare, type RecruitmentControls } from './RecruitmentCompare';
import { shortlistIds, SHORTLIST_LIMIT } from '../game/recruitment';
import { PublicRecruitmentStats } from './PublicRecruitmentStats';
import { publicRecruitmentIndex, type PublicRecruitmentGames } from '../game/publicRecruitment';
import type { Position, Team } from '../types/basketball';
import type { FreeAgentEntry, MarketDecision, SeasonResultArchive } from '../types/careerSave';

type FreeAgentsScreenProps = {
  children?: ReactNode;
  viewportCapacity?: number;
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

export function FreeAgentsScreen({ children, viewportCapacity=0, market, initialQuery, league, team, history, publicGames, matchInProgress, nextSeason, decisions, recruitment, activeNegotiationId, onOpenOffers, approvedWageLimit }: FreeAgentsScreenProps) {
  const paged=viewportCapacity>0;
  const [section,setSection]=useState<'Available players'|'Filters'|'League rules'|'Academy'|'Compare reports'|'Market decisions'>('Available players');
  const [page,setPage]=useState(0);
  const [decisionPage,setDecisionPage]=useState(0);
  const { compact: formatMoney } = useCurrency();
  const [query, setQuery] = useState(initialQuery ?? '');
  const [position, setPosition] = useState<Position | 'All'>('All');
  const [shortlistedOnly, setShortlistedOnly] = useState(false);
  const [affordableOnly,setAffordableOnly]=useState(false);
  const shortlist = shortlistIds(recruitment.history);
  const [minAge,setMinAge]=useState('');
  const [maxAge,setMaxAge]=useState('');
  const [style,setStyle]=useState('');
  const [sort,setSort]=useState<FreeAgentFilters['sort']>('name');
  const clock=recruitment.clock??{season:nextSeason?nextSeason-1:publicGames?.season??1,day:0,clubGamesPlayed:0};
  const styles=[...new Set(market.flatMap(({player})=>{
    const known=freeAgentEvidence(recruitment.history,team.id,player.id,clock).style;
    return known?[known]:[];
  }))].sort();
  const availableFreeAgents=freeAgentDirectoryRows({market,team,history:recruitment.history,clock,approvedWageLimit,
    offseason:Boolean(nextSeason),filters:{query,position,shortlistedOnly,affordableOnly,style,sort,
      minAge:minAge===''?undefined:Number(minAge),maxAge:maxAge===''?undefined:Number(maxAge)}});
  const rowCount=viewportCapacity===2?1:2;
  const range=pageWindow(availableFreeAgents.length,page,rowCount);
  const recent=pageWindow(decisions.length,decisionPage,viewportCapacity);
  const resetPage=()=>setPage(0);
  const publicStats = useMemo(() => publicRecruitmentIndex(history, new Set(market.map(({ player }) => player.id)), publicGames),
    [history, market, publicGames]);
  const openRosterSpots = Math.max(0, 14 - team.roster.length);

  return (
    <section className="roster-screen free-agent-screen" data-recruitment-paged={paged||undefined}>
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Free Agents</p>
          <h3>Available players</h3>
          <p className="muted">{nextSeason ? `Deals start in Season ${nextSeason}. Approval uses your projected roster and wages.` : 'Review public box scores, shortlist players and request scout reports.'}</p>
        </div>
        <div className="action-row"><span className="chip">{market.length} available · {openRosterSpots} squad spots</span>
          <button type="button" className="secondary-action" onClick={() => onOpenOffers()}>Open Contract Offers</button></div>
      </div>

      {paged&&<nav className="viewport-sections" aria-label="Free agent sections">{(['Available players','Filters',...(league?['League rules']:[]),...(children?['Academy']:[]),'Compare reports','Market decisions'] as typeof section[]).map(value=>
        <button className="option-button" key={value} type="button" aria-pressed={section===value} onClick={()=>setSection(value)}>{value}</button>)}</nav>}
      {(!paged||section==='League rules')&&league && <details className="panel"><summary>How players enter this league</summary>
        <p>{recruitmentRules[league].pathway}</p>
        <p className="muted">{recruitmentRules[league].inGame}</p>
      </details>}
      {(!paged||section==='Academy')&&children}
      {(!paged||section==='Compare reports')&&<RecruitmentCompare market={market} recruitment={recruitment} publicStats={publicStats} />}
      {(!paged||section==='Market decisions')&&(paged||decisions.length>0) && <article className="panel" aria-label="Recent market decisions">
        <h3>Recent market decisions</h3>
        <ul>
          {(paged?[...decisions].reverse().slice(recent.start,recent.end):[...decisions].reverse()).map((decision, index) => <li key={`${decision.playerId}-${index}`}>
            {decision.playerName} signed with {decision.teamName} · Season {decision.season} · {formatMoney(decision.annualWage)}/year · {decision.minutes} planned min
          </li>)}
        </ul>{!decisions.length&&<p>No market decisions recorded yet.</p>}{paged&&<ViewportPages label="Decisions" total={decisions.length} page={recent.page} size={viewportCapacity} onPage={setDecisionPage}/>}
      </article>}
      {(!paged||section==='Available players'||section==='Filters')&&<article className="panel result-detail-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Market</p>
            <h3>Free agent pool</h3>
          </div>
          <span className="chip">{sort==='scouted'?'Most scouted first':sort==='age'?'Youngest first':'Sorted by name'}</span>
        </div>

        <div className="option-row recruitment-market-search">
          <label>Search free agents <input type="search" value={query} placeholder="Name, position or former club" onChange={event=>{setQuery(event.target.value);resetPage()}} /></label>
          <label>Position <select value={position} onChange={event=>{setPosition(event.target.value as Position | 'All');resetPage()}}>
            {['All', 'PG', 'SG', 'SF', 'PF', 'C'].map((value) => <option key={value}>{value}</option>)}
          </select></label>
          {(!paged||section==='Filters')&&<>
          <label>Minimum age <select value={minAge} onChange={e=>{setMinAge(e.target.value);resetPage()}}>
            <option value="">Any age</option>{Array.from({length:30},(_,i)=>i+16).map(age=><option key={age}>{age}</option>)}</select></label>
          <label>Maximum age <select value={maxAge} onChange={e=>{setMaxAge(e.target.value);resetPage()}}>
            <option value="">Any age</option>{Array.from({length:30},(_,i)=>i+16).map(age=><option key={age}>{age}</option>)}</select></label>
          <label>Scouted playing style <select value={style} onChange={e=>{setStyle(e.target.value);resetPage()}}>
            <option value="">Any style</option><option value="unknown">Unknown / not assessed</option>{styles.map(value=><option key={value}>{value}</option>)}</select></label>
          <label>Sort free agents <select value={sort} onChange={e=>{setSort(e.target.value as FreeAgentFilters['sort']);resetPage()}}>
            <option value="name">Name A–Z</option><option value="scouted">Most scouted to least</option><option value="age">Youngest first</option></select></label>
          <label><input type="checkbox" checked={shortlistedOnly} onChange={event=>{setShortlistedOnly(event.target.checked);resetPage()}} /> Shortlisted only</label>
          <label><input type="checkbox" checked={affordableOnly} onChange={e=>{setAffordableOnly(e.target.checked);resetPage()}}/> Can afford and register (opening terms)</label>
          <button type="button" className="option-button" onClick={()=>{setQuery('');setPosition('All');setMinAge('');setMaxAge('');setStyle('');setAffordableOnly(false);setShortlistedOnly(false);setSort('name');resetPage()}}>Clear filters</button>
          </>}
          {paged&&<button type="button" className="option-button" onClick={()=>setSection(section==='Filters'?'Available players':'Filters')}>{section==='Filters'?'Show filtered players':'More filters'}</button>}
          <small role="status">{availableFreeAgents.length} shown</small>
        </div>
        {matchInProgress && <p className="muted">Finish the match before making a contract offer.</p>}

        {(!paged||section!=='Filters')&&<><div className="box-score-list full-box-score-list">
          {(paged?availableFreeAgents.slice(range.start,range.end):availableFreeAgents).map(({entry,knowledge}) => {
            const {player, departure}=entry;
            const opening=defaultNegotiatedTerms(entry,team);
            const shortlisted = shortlist.includes(player.id);
            return <div className="box-score-row" key={player.id}>
              <div className="free-agent-info">
                <PlayerNameLink id={player.id} name={player.name}/>
                <span>Age {player.age} · {player.position} · Unsigned · Agent {transferAgent(player).name}</span>
                <span>{knowledge.style??'Unknown playing style'} · {knowledge.coverage}/{knowledge.total} current attributes scouted</span>
                <span>Indicative opening terms: {formatMoney(opening.annualWage)}/year · {opening.yearsRemaining} yr · {opening.promisedMinutes} min/game (negotiable)</span>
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
        </div>{paged&&<ViewportPages label="Free agents" total={availableFreeAgents.length} page={range.page} size={rowCount} onPage={setPage}/>}</>}
      </article>}
    </section>
  );
}
