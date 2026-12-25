import { leaguePrestige } from '../game/leaguePrestige';
import { PlayerNameLink } from './WorldPlayerDirectory';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Clock3, MessageSquareQuote, ShieldCheck } from 'lucide-react';
import { competitions, leagueGroups, type LeagueKey } from '../data/competitions';
import { clubThemeProperties } from '../game/clubTheme';
import { recruitmentKnowledge } from '../game/regionalScouting';
import { publicRecruitmentIndex, type PublicRecruitmentGames } from '../game/publicRecruitment';
import { PublicRecruitmentStats } from './PublicRecruitmentStats';
import { shortlistIds, SHORTLIST_LIMIT } from '../game/recruitment';
import { getPlayerContract, publicRegisteredContract } from '../game/contracts';
import { timeLeft } from '../game/transferWindow';
import { playerRetiresThisOffseason } from '../game/careerPipeline';
import { buyerBlock, member, validTerms } from '../game/transferRegistry';
import { rivalCoreRoster } from '../game/rivalRollover';
import { transferAgent, transferAsk, transferDemand, type TransferKind } from '../game/transferAgents';
import { approachBlock, targetBlock, type TransferAction, type TransferDesk } from '../game/transferMarket';
import type { Player, Team } from '../types/basketball';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { RivalBids } from './RivalBids';
import { WageInput } from './WageInput';
import { marketFocus } from './marketFocus';
import { useCurrency } from './useCurrency';
import './transfer-search.css';

type Props = { desk: TransferDesk; onAction: (action: TransferAction) => void; publicGames?: PublicRecruitmentGames };
type Shortlist = { onShortlist: (player: Player) => void };
type Offer = NonNullable<TransferDesk['offer']>;
type Target = { player: Player; club: Team; league: LeagueKey };
const pageSize = 7;
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const labels = { accepted: 'Agreed in principle', declined: 'Declined', counter: 'Counteroffer', outbid: 'Outbid' };
const defaultFilters = { query: '', league: '', position: '', budget: false, sort: 'Name' };

export function TransferSearch({ desk, onAction, targetId, onShortlist, publicGames }: Props & Shortlist & { targetId?: string }) {
  const { world, context: { history, team }, offer, fund, wageRoom } = desk;
  const { compact } = useCurrency();
  const recruitment = useRef<HTMLDivElement>(null);
  const [filters, setFilters] = useState(defaultFilters);
  const [kind, setKind] = useState<TransferKind>(offer?.kind ?? 'permanent');
  const [selection, select] = useState(targetId ?? '');
  const change = (patch: Partial<typeof filters>) => {
    setFilters({ ...filters, ...patch });
    select('');
  };

  // Search public registrations and ask prices only. Hidden ability and agent consent never rank targets.
  const pool = useMemo(() => offer ? [] : world.flatMap(({ club, base, league }) => {
    if (club.id === team.id) return [];
    const index = fold([club.name, club.city, club.nation, league].join(' '));
    return rivalCoreRoster(history, base).flatMap(player => {
      const deal=publicRegisteredContract(player,club);
      if(!deal)return [];
      const {annualWage:wage,yearsRemaining}=deal;
      if (kind === 'loan' && (yearsRemaining < 2 || playerRetiresThisOffseason(player))) return [];
      return [{ club, league, player, wage, fee: transferAsk(player, club, kind), search: fold(player.name) + ' ' + index }];
    });
  }), [history, kind, offer, team.id, world]);

  const terms = fold(filters.query).split(/\s+/);
  const affordable = (row: typeof pool[number]) => row.fee <= fund && row.wage <= wageRoom;
  const results = pool.filter(row => (!filters.league || filters.league === row.league)
    && (!filters.position || filters.position === row.player.position)
    && (!filters.budget || affordable(row)) && terms.every(word => row.search.includes(word)))
    .sort((a, b) => Number(affordable(b)) - Number(affordable(a))
      || (filters.sort === 'Lowest wage' ? a.wage - b.wage : filters.sort === 'Lowest fee' ? a.fee - b.fee
        : filters.sort === 'Youngest' ? a.player.age - b.player.age : 0)
      || a.player.name.localeCompare(b.player.name, 'en') || a.player.id.localeCompare(b.player.id));

  if (offer) {
    const entry = member(desk, offer.clubId);
    const player = entry?.club.roster.find(p => p.id === offer.playerId);
    return <section className="transfer-search" aria-label="Current negotiation">
      {entry && player ? <div className="ts-layout">
        <BidSummary player={player} desk={desk} offer={offer} onAction={onAction} key={'terms-' + offer.id} />
        <Approach publicGames={publicGames} onShortlist={onShortlist} key={offer.id} desk={desk} onAction={onAction} kind={offer.kind}
          target={{ club: entry.club, league: entry.league, player }} />
      </div> : <div className="ts-empty">
        <p>This registration has changed. Close the offer to return to the market.</p>
        <button type="button" className="secondary-action" disabled={desk.context.busy}
          onClick={() => onAction({ type: 'withdraw', id: offer.id, serial: desk.serial })}>Withdraw offer</button>
      </div>}
      <RivalBids desk={desk} onShortlist={onShortlist}/>
    </section>;
  }

  const selectedIndex = Math.max(0, results.findIndex(row => row.player.id === selection));
  const target = results[selectedIndex];
  const first = Math.floor(selectedIndex / pageSize) * pageSize;
  const visible = results.slice(first, first + pageSize);
  return <section className="transfer-search" aria-label="Player search">
    <RivalBids desk={desk} onShortlist={onShortlist} onApproach={(id, name, league) => {
      setKind('permanent');
      setFilters({ ...defaultFilters, query: name, league });
      select(id);
      requestAnimationFrame(() => {
        const profile = recruitment.current?.querySelector('.ts-profile');
        profile?.querySelector<HTMLButtonElement>('.ts-actions button')?.focus({ preventScroll: true });
        profile?.scrollIntoView({ block: 'nearest' });
      });
    }}/>
    <div className="ts-filters">
      <label>Search players and clubs
        <input type="search" value={filters.query} placeholder="Name, club or country" onChange={e => change({ query: e.target.value })}/>
      </label>
      <label>League
        <select aria-label="League" value={filters.league} onChange={e => change({ league: e.target.value })}>
          <option value="">All leagues</option>
          {leagueGroups.map(({ zone, keys }) => <optgroup label={zone} key={zone}>
            {keys.map(key => <option key={key} value={key}>{key} · {competitions[key].region}</option>)}
          </optgroup>)}
        </select>
      </label>
      <label>Position
        <select aria-label="Position" value={filters.position} onChange={e => change({ position: e.target.value })}>
          <option value="">Any</option>
          {['PG', 'SG', 'SF', 'PF', 'C'].map(p => <option key={p}>{p}</option>)}
        </select>
      </label>
      <label>Deal type
        <select aria-label="Deal type" value={kind} onChange={e => { select(target?.player.id ?? ''); setKind(e.target.value as TransferKind); }}>
          <option value="permanent">Permanent</option>
          <option value="loan">Loan</option>
        </select>
      </label>
      <label className="ts-budget"><input type="checkbox" checked={filters.budget}
        onChange={e => change({ budget: e.target.checked })}/> Within budget</label>
    </div>
    {!target ? <div className="ts-empty">
      <p role="status">No {kind === 'loan' ? 'loan ' : ''}targets match these filters.</p>
      <button className="secondary-action" type="button" onClick={() => change(defaultFilters)}>Clear filters</button>
    </div> : <div className="ts-layout" ref={recruitment}>
      <aside className="ts-list" aria-label="Search results">
        <div className="ts-list-head">
          <span role="status">{first + 1}–{first + visible.length} of {results.length}</span>
          <select aria-label="Sort players" value={filters.sort} onChange={e => change({ sort: e.target.value })}>
            {['Name', 'Youngest', 'Lowest wage', 'Lowest fee'].map(sort => <option key={sort}>{sort}</option>)}
          </select>
        </div>
        <div className="ts-players">
          {visible.map(row => <button key={row.player.id} type="button" aria-pressed={target === row}
            onClick={() => select(row.player.id)} aria-label={'View ' + row.player.name + ' at ' + row.club.name}>
            <TeamLogo club={row.club} teamName={row.club.name} teamId={row.club.id} size={36} decorative />
            <span><strong>{row.player.name}</strong><small>{row.player.position} · {row.club.name}</small></span>
            <span className="ts-price">{compact(row.fee)}<small>{row.league}</small></span>
          </button>)}
        </div>
        <select className="ts-pick" aria-label="Choose target" value={target.player.id} onChange={e => select(e.target.value)}>
          {visible.map(({ player, club }) => <option key={player.id} value={player.id}>{player.name} · {player.position} · {club.name}</option>)}
        </select>
        <div className="ts-pages">
          <button type="button" aria-label="Previous players" className="secondary-action" disabled={!first}
            onClick={() => select(results[first - pageSize].player.id)}><ChevronLeft size={19} /></button>
          <span>Within budget first</span>
          <button type="button" aria-label="Next players" className="secondary-action" disabled={first + pageSize >= results.length}
            onClick={() => select(results[first + pageSize].player.id)}><ChevronRight size={19} /></button>
        </div>
      </aside>
      <Approach publicGames={publicGames} onShortlist={onShortlist} key={target.player.id + kind} target={target} desk={desk} onAction={onAction} kind={kind} />
    </div>}
  </section>;
}

function BidSummary({ desk, offer, player, onAction }: Props & { offer: Offer; player: Player }) {
  const { exact } = useCurrency();
  const { rival, counter } = offer;
  const [conceding, setConceding] = useState(false);
  const competitor = rival && member(desk, rival.clubId)?.club;
  const summary = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  function showConcession(open: boolean) {
    marketFocus(actions.current, open ? '[data-controller-back]' : '[data-concede]');
    setConceding(open);
  }
  useEffect(() => {
    summary.current?.focus({ preventScroll: true });
    summary.current?.scrollIntoView({ block: 'nearest' });
  }, [offer.id]);
  return <aside className="ts-bids" aria-label="Offer comparison">
    <div role="status" ref={summary} tabIndex={-1}>
      <b>{player.name} · {offer.kind === 'loan' ? 'Loan' : 'Permanent'}</b>
      <h4 className={offer.status === 'accepted' ? 'positive' : 'warning'}>{labels[offer.status]}</h4>
      <p>{offer.reason}</p>
      <small><Clock3 size={15}/> {timeLeft(desk.context, offer.expires)}</small>
    </div>
    <div><b>Your offer</b><p>{exact(offer.fee)} · {offer.minutes} min/game</p></div>
    {counter && <div><b>Requested terms</b><p>{exact(counter.fee)} · {counter.minutes} min/game</p></div>}
    {rival && <div className="ts-challenge">
      <small>Competing offer</small>
      <b><TeamLogo club={competitor} teamId={rival.clubId} teamName={rival.clubName} size={30} decorative/>{rival.clubName}</b>
      <p>{exact(rival.fee)} · {rival.minutes} min/game</p>
      <p>They can sign the player at expiry, even if you withdraw.</p>
    </div>}
    <div className="ts-actions" ref={actions} data-controller-step={conceding || undefined}>
      <button type="button" className="secondary-action" disabled={desk.context.busy}
        onClick={() => onAction({ type: 'withdraw', id: offer.id, serial: desk.serial })}>Withdraw offer</button>
      {rival && offer.kind === 'permanent' && (conceding ? <>
        <p>Let {rival.clubName} sign the player now?</p>
        <button type="button" className="secondary-action" disabled={!desk.open}
          onClick={() => onAction({ type: 'concede', id: offer.id, serial: desk.serial })}>Confirm concession</button>
        <button type="button" className="secondary-action" data-controller-back onClick={() => showConcession(false)}>Cancel</button>
      </> : <button type="button" className="secondary-action" data-concede disabled={!desk.open}
        onClick={() => showConcession(true)}>Concede to {rival.clubName}</button>)}
    </div>
  </aside>;
}

function Approach({ desk, target, kind, onAction, onShortlist, publicGames }: Props & Shortlist & { target: Target; kind: TransferKind }) {
  const { club, player, league } = target;
  const { offer, context, serial } = desk;
  const { exact } = useCurrency();
  const { annualWage, yearsRemaining } = getPlayerContract(player, club);
  const agent = transferAgent(player);
  const shortlist = shortlistIds(context.history);
  const saved = shortlist.includes(player.id);
  const full = !saved && shortlist.length >= SHORTLIST_LIMIT;
  const loan = kind === 'loan';
  const destination=member(desk,context.team.id);
  const demand = transferDemand(player, club, context.team, kind,false,destination?{from:league,to:destination.league}:undefined);
  const [fee, setFee] = useState(offer?.fee ?? demand.fee);
  const [minutes, setMinutes] = useState(offer?.minutes ?? demand.minutes);
  const accepted = offer?.status === 'accepted';
  const counter = offer?.counter;
  const rival = offer?.rival ?? desk.races.find(r => r.playerId === player.id)?.rival;
  const medical = offer?.medical;
  const current = medical && medical.day === context.clock.day && medical.game === context.clock.clubGamesPlayed;
  const buyer = member(desk, context.team.id);
  const reason = accepted ? approachBlock(desk, offer) : targetBlock(desk, club.id, player, kind)
    ?? (!validTerms({ fee, minutes }) ? 'Enter a fee between ' + exact(1000) + ' and ' + exact(1000000) + ' in steps of ' + exact(1000) + '.'
      : fee > desk.fund ? 'The fee exceeds the transfer budget by ' + exact(fee - desk.fund) + '.'
      : annualWage > desk.wageRoom ? 'Free up ' + exact(annualWage - desk.wageRoom) + ' in annual wages before bidding.'
      : buyer ? buyerBlock(desk, buyer, player, annualWage, kind, { fee, minutes }) : 'This club is no longer registered.');

  const stats = publicRecruitmentIndex(context.history.resultArchive, new Set([player.id]), publicGames)[player.id] ?? [];
  const knowledge = recruitmentKnowledge(player, club, context.team.id, context.history, context.clock, stats, league);
  return <article className="ts-profile" aria-label={'Approach ' + player.name}>
    <div className="ts-hero" style={clubThemeProperties(club)}>
      <div className="ts-photo"><PlayerPortrait player={player} team={club} cutout /></div>
      <div>
        <small>{player.position} · Age {player.age} · {knowledge.role ?? 'Role not yet scouted'}</small>
        <h3 className="club-identity-title"><PlayerNameLink id={player.id} name={player.name}/></h3>
        <p><TeamLogo teamName={club.name} teamId={club.id} club={club} size={31} decorative /> {club.name} · {league}</p>
      </div>
    </div>
    <dl>
      <div><dt>Asking fee</dt><dd>{exact(demand.fee)}</dd></div>
      <div><dt>Annual wage</dt><dd>{exact(annualWage)}</dd></div>
      <div><dt>{loan ? 'Loan ends' : 'Contract left'}</dt><dd>{loan ? 'Season end' : yearsRemaining + (yearsRemaining === 1 ? ' year' : ' years')}</dd></div>
    </dl>
    <section className="ts-knowledge" aria-label="Player knowledge">
      <strong>{knowledge.level === 'unknown' ? 'Not scouted' : knowledge.level === 'star' ? 'Widely known player' : knowledge.level === 'known' ? 'Public profile' : knowledge.level === 'registered' ? 'Registered player' : 'Scouted player'}</strong>
      {knowledge.overall ? <p>Estimated overall {knowledge.overall.low}–{knowledge.overall.high}{knowledge.author ? ` · ${knowledge.author}` : ` · ${knowledge.publicSource ?? 'public estimate'}`}</p> : <p>Overall, potential and detailed attributes unknown. Scouting is needed to establish ability.</p>}
      {(knowledge.level !== 'unknown' || stats.length>0) && <PublicRecruitmentStats name={player.name} lines={stats}/>}
      {knowledge.reports.slice(0,6).map((report,index) => <p key={report.focus+index}>{report.focus} · {report.author}: {report.bands.map(b=>`${b.skill} ${b.low}–${b.high}`).join(' · ')}</p>)}
      <small>Registration and career context are broad estimates, not measured ability. Individual skills and potential require scouting. Public box scores use actual recorded games.</small>
    </section>
    <div className="ts-deal">
      <div className="ts-agent">
        <div className="ts-rep">
          <b><MessageSquareQuote size={18} /> Agent · {agent.name}</b>
          <button className="secondary-action" type="button" aria-pressed={saved} disabled={full}
            aria-label={(saved ? 'Remove from shortlist ' : 'Shortlist ') + player.name} onClick={() => onShortlist(player)}>
            {saved ? <BookmarkCheck size={16}/> : <Bookmark size={16}/>}
            {saved ? 'Shortlisted' : full ? 'Shortlist full' : 'Shortlist player'}
          </button>
        </div>
        <p>“{agent.brief}”</p>
        {destination&&<p>League reputation: {leaguePrestige[league]}/100 → {leaguePrestige[destination.league]}/100. {leaguePrestige[league]>leaguePrestige[destination.league]?'A lower-league move may require a more important role; a higher transfer fee pays the selling club, not the player.':'Players also consider role, club reputation and ambitions.'}</p>}
      </div>
      {loan && <p>You cover the full wage. The player returns to {club.name} at the season change.</p>}
      {accepted ? <>
        <div className="ts-clearance" role="status" tabIndex={-1}>
          <b><ShieldCheck size={19} />{current ? medical.cleared ? 'Medical passed' : 'Medical failed' : medical ? 'Medical expired' : 'Medical required'}</b>
          <p>{current ? medical.by : 'Clearance is valid for the current day only.'}</p>
          {current && !medical.cleared && <p>Check again on another day before the deadline, or withdraw your offer.</p>}
        </div>
        {reason && <p className="warning">{reason}</p>}
        <div className="ts-actions">
          {!current && <button className="primary-action" type="button" disabled={!desk.open || !!reason}
            onClick={() => onAction({ type: 'medical', id: offer.id, serial })}>Request medical</button>}
          <button type="button" className={current ? 'primary-action' : 'secondary-action'}
            disabled={!desk.open || !!reason || !current || !medical.cleared}
            onClick={() => onAction({ type: 'sign', id: offer.id, serial })}>{loan ? 'Confirm loan' : 'Confirm transfer'}</button>
        </div>
      </> : <>
        <div className="ts-offer">
          <WageInput label={loan ? 'Loan fee' : 'Transfer fee'} minimum={1000} maximum={1000000} step={1000} value={fee} onChange={setFee}/>
          <label>Promised minutes
            <select aria-label="Promised minutes" value={minutes} onChange={e => setMinutes(Number(e.target.value))}>
              {Array.from({ length: 21 }, (_, i) => <option key={i} value={i + 8}>{i + 8} min/game</option>)}
            </select>
          </label>
        </div>
        {reason ? <p className="warning" role="status">{reason}</p> : <p>
          Remaining after signing · {exact(desk.fund - fee)} transfer fund · {exact(desk.wageRoom - annualWage)} wage room
        </p>}
        <div className="ts-actions">
          {counter && <button type="button" className="secondary-action"
            onClick={() => { setFee(counter.fee); setMinutes(counter.minutes); }}>Use counteroffer</button>}
          {(!offer || offer.status === 'outbid') && !loan && rival && <button type="button" className="secondary-action" onClick={() => {
            setFee(Math.min(1000000, Math.max(demand.fee, Math.ceil(rival.fee * 11 / 10000) * 1000)));
            setMinutes(Math.min(28, Math.max(demand.minutes, rival.minutes + 3)));
          }}>Improve on rival</button>}
          <button className="primary-action" type="button" disabled={!!reason || !desk.open}
            onClick={() => onAction({ type: 'offer', clubId: club.id, playerId: player.id, kind, fee, minutes, serial })}>
            {offer ? 'Update offer' : 'Send offer'}
          </button>
        </div>
      </>}
    </div>
  </article>;
}
