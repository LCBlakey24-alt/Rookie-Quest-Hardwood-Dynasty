import { WorldPlayerDirectory, PlayerNameLink } from './WorldPlayerDirectory';
import { DealLog } from './TransferLedger';
import { useEffect, useRef, useState } from 'react';
import { marketFocus } from './marketFocus';
import { Globe2, Bookmark, ArrowLeftRight, ArrowRight, CalendarDays, CheckCircle2, Clock3, Handshake, MessageSquareQuote, Search, ScrollText } from 'lucide-react';
import { competitions } from '../data/competitions';
import { RecruitmentCompare, type RecruitmentControls } from './RecruitmentCompare';
import { publicRecruitmentIndex, type PublicRecruitmentGames } from '../game/publicRecruitment';
import { shortlistIds } from '../game/recruitment';
import type { FreeAgentEntry } from '../types/careerSave';
import type { Player, Nation } from '../types/basketball';
import { getPlayerContract } from '../game/contracts';
import type { TradeContext } from '../game/clubTrades';
import { transferRequested } from '../game/dressingRoom';
import { nextMeeting, timeLeft, transferDeadline } from '../game/transferWindow';
import { preferenceReason, transferAgent, transferAsk, transferPreference, type TransferKind } from '../game/transferAgents';
import { core, member, type TransferMove } from '../game/transferRegistry';
import { bidBlock, callWait, counterFee, isImprovement, saleBlock, transferDesk, type ClubBid, type TransferAction, type TransferDesk } from '../game/transferMarket';
import { TeamLogo } from './TeamLogo';
import { PlayerPortrait } from './PlayerPortrait';
import { TransferSearch } from './TransferSearch';
import { useCurrency } from './useCurrency';
import { WageInput } from './WageInput';
import { RegionalScouting } from './RegionalScouting';
import { StaffDirectory } from './StaffDirectory';
import type { ScoutBrief } from '../game/regionalScoutBrief';
import type { ScoutingWeeks } from '../game/regionalScouting';
import type { StaffDepartment } from '../game/staffDepartment';
import './transfer-market.css';

type Props = {
  context: TradeContext; initialPlayer?: string; pageCapacity?:number;
  recruitmentFor: (entries: FreeAgentEntry[]) => RecruitmentControls;
  publicGames: PublicRecruitmentGames;
  regional?: { department?: StaffDepartment; today: number; onBook: (country: Nation, scoutId: string, weeks: ScoutingWeeks, brief?:ScoutBrief) => void };
  onAction: (action: TransferAction) => Pick<TradeContext, 'team' | 'history'> | null;
  onSwaps: () => void; onTactics: () => void; onStaff: () => void;
};
type Route = 'Recruit players' | 'Player directory' | 'All staff' | 'Scouting' | 'Shortlist' | 'Your players' | 'Loans & deals';
type MarketProps = { desk: TransferDesk; onAction: (action: TransferAction) => void };
const tabs = [['Recruit players', Search], ['Player directory', Globe2], ['All staff', Globe2], ['Scouting', Globe2], ['Shortlist', Bookmark], ['Your players', Handshake], ['Loans & deals', ScrollText]] as const;
const label = (kind: TransferKind) => kind === 'loan' ? 'Loan' : 'Transfer';
const games = (n: number) => n + (n === 1 ? ' game' : ' games');

export function TransferMarket({ context, onAction, initialPlayer, onSwaps, onTactics, onStaff, recruitmentFor, publicGames, regional, pageCapacity=0 }: Props) {
  const desk = transferDesk(context);
  const { team, clock, history } = context;
  const { exact } = useCurrency();
  const [tab, setTab] = useState<Route>(initialPlayer || (!desk.offer && desk.bids.length) ? 'Your players' : 'Recruit players');
  const [target, setTarget] = useState<string>();
  const [notice, setNotice] = useState<{ text: string; error?: boolean; move?: TransferMove }>();
  const feedback = useRef<HTMLDivElement>(null);
  const market = useRef<HTMLElement>(null);
  useEffect(() => {
    if (initialPlayer) marketFocus(market.current, '.market-bid [data-accept]:enabled');
  }, [initialPlayer]);
  const deadline = transferDeadline(history.competitionRulesId);
  const status = !context.round || context.round > deadline ? 'Window closed'
    : context.busy ? 'Game in progress' : 'Round ' + context.round + ' of ' + deadline;
  function send(action: TransferAction) {
    const result = onAction(action);
    const next = result?.history.transferMarket;
    if (!result || !next) {
      setNotice({ text: 'The deal can no longer go through on these terms. Check the registration and both clubs’ budgets.', error: true });
      marketFocus(market.current, '.market-notice');
      return;
    }
    let focusBid: number | undefined;
    const move = next.moves.length > desk.moves.length ? next.moves.at(-1) : undefined;
    if (move) {
      const destination = move.to === desk.clubId ? 'your squad' : move.toName;
      setNotice({ move, text: move.playerName + ' joins ' + destination + (move.kind === 'loan' ? ' on loan' : '')
        + ' for ' + exact(move.fee) + '. ' + (move.kind === 'loan' ? 'Returns to ' + move.fromName + ' at season end.' : 'Registration confirmed.') });
      setTab('Loans & deals');
    } else if (action.type === 'trade-block') {
      setNotice({ text: action.listed ? 'Player listed. Interested clubs can submit bids now and after games. You must approve every deal.'
        : 'Player removed from the list. Existing offers remain open until you decline them or they expire.' });
    } else if (action.type === 'invite') {
      const replies = next.bids.filter(b => b.kind === action.kind && b.playerId === action.playerId);
      const count = replies.length;
      focusBid = replies[0]?.id;
      setNotice({ text: count ? count + (count === 1 ? ' club submitted terms.' : ' clubs submitted terms.') + ' Compare the offers before accepting.'
        : 'No club made a firm offer. Try again after three games, or consider a different type of deal.' });
    } else if (action.type === 'negotiate') {
      const improved = next.bids.find(b => b.id > desk.serial);
      focusBid = improved?.id;
      setNotice({ text: improved ? improved.clubName + ' agreed to ' + exact(improved.fee) + ' and ' + improved.minutes + ' minutes per game. Review their final offer.'
        : 'The club walked away from your counteroffer. You keep the player.' });
    } else if (action.type === 'reject') setNotice({ text: 'Bid declined. The player stays with you.' });
    else if (action.type === 'withdraw') setNotice({ text: desk.offer?.rival
      ? 'You withdrew. The rival bid remains active until the deadline.' : 'Offer withdrawn. Your budget is unchanged.' });
    else {
      if (action.type === 'medical') marketFocus(market.current, '.ts-clearance');
      setNotice(undefined);
      return;
    }
    const target = focusBid ? '[data-bid="' + focusBid + '"] [data-accept]' : '.market-notice';
    if (!marketFocus(market.current, target)) requestAnimationFrame(() => feedback.current?.scrollIntoView({ block: 'nearest' }));
  }
  return <section ref={market} className="market-page" aria-label="Transfer market">
    <div className="screen-heading">
      <div><p className="eyebrow">Recruitment &nbsp; / &nbsp; Season {clock.season}</p><h2>Transfer market</h2></div>
      <dl className="market-numbers">
        <div><dt>Transfer fund</dt><dd>{exact(desk.fund)}</dd></div>
        <div><dt>Annual wage room</dt><dd>{exact(desk.wageRoom)}</dd></div>
        <div><dt>Deadline · Round {deadline}</dt><dd className={desk.open ? 'is-open' : ''}>{status}</dd></div>
      </dl>
    </div>
    <div className="market-tabs" role="group" aria-label="Transfer sections">
      {tabs.map(([name, Icon]) => <button key={name} type="button" aria-pressed={tab === name}
        onClick={() => { setTab(name); setNotice(undefined); setTarget(undefined); }}>
        <Icon size={17} aria-hidden="true"/>{name==='Player directory'?'All Players':name==='All staff'?'All Staff':name}
        {name === 'Shortlist' && !!shortlistIds(history).length && <span aria-hidden="true">{shortlistIds(history).length}</span>}
        {name === 'Your players' && desk.bids.length > 0 && <span aria-hidden="true">{desk.bids.length}</span>}
        {name === 'Recruit players' && desk.offer && <span aria-hidden="true">1</span>}
      </button>)}
      <button type="button" onClick={onSwaps}><ArrowLeftRight size={17}/>Domestic swaps</button>
    </div>
    {!desk.open && <p className="market-lock">{context.busy ? 'Finish the match to continue negotiations.'
      : 'The registration window has closed. You can still research players and review past deals.'}</p>}
    {notice && <div className={'market-notice' + (notice.error ? ' warning' : '')} ref={feedback} role="status" tabIndex={-1}>
      {!notice.error && <CheckCircle2 size={18}/>}<span>{notice.text}</span>
      {notice.move && (notice.move.from === team.id || notice.move.to === team.id) &&
        <button type="button" onClick={onTactics}>Review rotation <ArrowRight size={16}/></button>}
    </div>}
    {tab === 'Recruit players' && <TransferSearch publicGames={publicGames} desk={desk} onAction={send} targetId={target}
      onShortlist={player => recruitmentFor([{ player }]).onShortlist(player.id)}/>}
    {tab === 'Player directory' && <WorldPlayerDirectory/>}
    {tab === 'All staff' && <StaffDirectory pageCapacity={pageCapacity} team={team} department={regional?.department} history={history} season={clock.season} onRecruit={onStaff}/>}
    {tab === 'Scouting' && regional && <RegionalScouting team={team} history={history} world={desk.world}
      department={regional.department} season={clock.season} today={regional.today} busy={context.busy}
      onBook={regional.onBook} onPlayer={id=>{setTarget(id);setTab('Recruit players');}}/>}
    {tab === 'Shortlist' && <Scouting desk={desk} recruitmentFor={recruitmentFor} publicGames={publicGames}
      onView={id => { setTarget(id); setTab('Recruit players'); }}/>}
    {tab === 'Your players' && <YourPlayers desk={desk} onAction={send} initialPlayer={initialPlayer} clear={() => setNotice(undefined)}/>}
    {tab === 'Loans & deals' && <DealLog desk={desk} publicGames={publicGames}/>}
  </section>;
}

function Scouting({ desk, recruitmentFor, publicGames, onView }: Pick<Props, 'recruitmentFor' | 'publicGames'> & {
  desk: TransferDesk; onView: (id: string) => void;
}) {
  const ids = new Set(shortlistIds(desk.context.history));
  const { exact } = useCurrency();
  const targets = desk.world.flatMap(entry => entry.club.id === desk.clubId ? [] :
    core(desk, entry).filter(p => ids.has(p.id) && !p.loan && !p.nextSeasonContract).map(player => ({ entry, player })));
  // The roster stores opening fitness for most domestic opponents. Only the
  // scout receives the current injury ledger. The UI sees a fallible report.
  const pool = targets.map(({ player, entry }) => {
    const now = desk.context.currentInjury?.(entry.club.id, player.id);
    return { player: now === undefined ? player : { ...player, injury: now } };
  });
  const recruitment = recruitmentFor(pool);
  const publicStats = publicRecruitmentIndex(desk.context.history.resultArchive, ids, publicGames);
  return <div className="market-compare">
    <p>Compare contracted players here. Your shortlist is shared with Free Agents.</p>
    <RecruitmentCompare market={pool} recruitment={recruitment} publicStats={publicStats} targetInfo={id => {
      const { player, entry: { club, league } } = targets.find(t => t.player.id === id)!;
      const wage = getPlayerContract(player, club).annualWage;
      return <div className="market-scout-target">
        <PlayerPortrait player={player} team={club} compact decorative/>
        <div><b>{club.name} · {league}</b><p>{exact(transferAsk(player, club, 'permanent'))} fee · {exact(wage)} / year</p></div>
        <div className="ts-actions">
          <button type="button" className="secondary-action" onClick={() => onView(player.id)}
            disabled={!!desk.offer && desk.offer.playerId !== player.id}>View terms</button>
          <button type="button" className="secondary-action" aria-label={'Remove ' + player.name + ' from shortlist'}
            onClick={() => recruitment.onShortlist(player.id)}>Remove</button>
        </div>
      </div>;
    }}/>
    {desk.offer && <p>Finish or withdraw your current offer before approaching another player.</p>}
  </div>;
}

function YourPlayers({ desk, onAction, initialPlayer, clear }: MarketProps & { initialPlayer?: string; clear: () => void }) {
  const { team, history } = desk.context;
  const [selected, setSelected] = useState(initialPlayer);
  const pick = (id: string) => { setSelected(id); clear(); };
  const count = (p: Player) => desk.bids.filter(b => b.playerId === p.id).length;
  const request = (p: Player) => transferRequested(history, team, desk.season, p.id);
  const priority = (p: Player) => (request(p) ? 10 : 0) + (desk.tradeBlock?.includes(p.id) ? 5 : 0) + count(p);
  const players = [...team.roster].sort((a,b) => priority(b) - priority(a));
  const chosen = players.find(p => p.id === selected) ?? players[0];
  if (!chosen) return null;
  const description = (p: Player) => [p.position, request(p) ? 'Wants a move' : p.loan ? 'Borrowed' : p.role,
    desk.tradeBlock?.includes(p.id) ? 'Trade-listed' : '',
    count(p) ? count(p) + (count(p) === 1 ? ' offer' : ' offers') : ''].filter(Boolean).join(' · ');
  return <div className="market-players">
    <aside className="market-directory" aria-label="Players available for offers">
      <h3>Squad <span>{players.length} players</span></h3>
      {players.map(p => <button type="button" key={p.id} aria-pressed={p.id === chosen.id} aria-label={'Manage offers for ' + p.name}
        onClick={() => pick(p.id)}>
        <PlayerPortrait player={p} team={team} compact decorative/>
        <span><b>{p.name}</b><small data-active={count(p) > 0 || request(p) || undefined}>{description(p)}</small></span>
      </button>)}
    </aside>
    <label className="market-pick">Squad player
      <select value={chosen.id} onChange={e => pick(e.target.value)}>
        {players.map(p => <option value={p.id} key={p.id}>{p.name} · {description(p)}</option>)}
      </select>
    </label>
    <SellPlayer key={chosen.id} player={chosen} desk={desk} onAction={onAction} requested={request(chosen)} />
  </div>;
}

function SellPlayer({ desk, player, onAction, requested }: MarketProps & { player: Player; requested: boolean }) {
  const { exact } = useCurrency();
  const { team } = desk.context;
  const agent = transferAgent(player);
  const contract = getPlayerContract(player, team);
  const bids = desk.bids.filter(b => b.playerId === player.id);
  const ranked = bids.filter(b => !bidBlock(desk, b)).map(bid => {
    const {club,league}=member(desk,bid.clubId)!;
    return { ...bid, club, league:bid.leagueAware?league:undefined, score: transferPreference(player, club, bid.kind, bid.minutes,bid.leagueAware?league:undefined) };
  }).sort((a, b) => b.score - a.score);
  const preference = ranked.length > 1 ? preferenceReason(player, ranked[0], ranked[1]) : undefined;
  const highest = ranked.length > 1 ? Math.max(...ranked.map(b => b.fee)) : undefined;
  const price = (kind: TransferKind) => exact(transferAsk(player, team, kind, requested));
  const permanent = saleBlock(desk, player, 'permanent');
  const listed = !!desk.tradeBlock?.includes(player.id);
  const loan = saleBlock(desk, player, 'loan');
  return <div className="market-sell">
    <article className="ts-profile" aria-label={'Representation for ' + player.name}>
      <div className="ts-hero">
        <div className="ts-photo"><PlayerPortrait player={player} team={team} cutout /></div>
        <div>
          <small>{player.position} · Age {player.age} · {player.role}</small>
          <h3 className="club-identity-title">{player.name}</h3>
          <p>{requested ? 'Transfer requested' : player.loan ? 'On loan from ' + player.loan.parentName : team.name}</p>
        </div>
      </div>
      <dl>
        <div><dt>Annual wage</dt><dd>{exact(contract.annualWage)}</dd></div>
        <div><dt>Transfer value</dt><dd>{player.loan ? 'Borrowed' : price('permanent')}</dd></div>
        <div><dt>Loan fee</dt><dd>{loan && desk.open ? 'Ineligible' : price('loan')}</dd></div>
      </dl>
      <div className="ts-deal">
        <div className="ts-agent">
          <b><MessageSquareQuote size={18}/> Agent · {agent.name}</b>
          <p>“{agent.brief}”</p>
        </div>
        <div className="ts-actions">
          <button type="button" className="secondary-action" aria-pressed={listed}
            disabled={!desk.open || (!listed && !!permanent)}
            onClick={() => onAction({type:'trade-block', playerId:player.id, listed:!listed, serial:desk.serial})}>
            {listed ? 'Remove from transfer list' : 'Add to trade / transfer list'}
          </button>
          <p>{listed ? 'Listed for permanent offers. No player moves without your approval.' : 'List permanently available players to prioritise offers after games.'}</p>
          {(['permanent','loan'] as const).map(kind => {
            const wait = callWait(desk, player, kind);
            const title = kind === 'loan' ? 'Invite loan offers' : 'Invite transfer offers';
            return <button type="button" className="secondary-action" key={kind}
              disabled={!!saleBlock(desk, player, kind) || wait > 0}
              onClick={() => onAction({ type: 'invite', kind, playerId: player.id, serial: desk.serial })}>
              {wait ? label(kind) + ' enquiries in ' + games(wait) : title}
            </button>;
          })}
        </div>
        {desk.open && (permanent || loan) && <p>{permanent || loan}</p>}
      </div>
    </article>
    <section aria-label="Incoming bids" className="market-incoming">
      <h3>Incoming bids <span>{bids.length}</span></h3>
      {bids.length ? bids.map(bid => <BidCard key={bid.id} {...{ desk, bid, player, onAction }}
        preferred={preference && ranked.some(b => b.id === bid.id && Math.abs(b.score - ranked[0].score) < 1e-8)
          ? preference : undefined} highest={bid.fee === highest && ranked.some(b => b.id === bid.id)} />)
        : <p>Other clubs can approach you after games. Invite offers to ask for proposals now. You decide whether to accept a deal.</p>}
    </section>
  </div>;
}

function Counteroffer({ desk, bid, player, onAction, cancel }: MarketProps & { bid: ClubBid; player: Player; cancel: () => void }) {
  const { exact } = useCurrency();
  const [fee, setFee] = useState(counterFee(bid.fee));
  const [minutes, setMinutes] = useState(bid.minutes);
  const terms = { fee, minutes };
  const ready = isImprovement(bid, terms);
  const feeChange = fee > bid.fee ? '+' + exact(fee - bid.fee) : 'Same fee';
  const roleChange = minutes === bid.minutes ? 'Same minutes' : '+' + (minutes - bid.minutes) + ' min/game';
  return <div className="market-confirm" data-controller-step>
    <div className="market-revision">
      <strong><PlayerNameLink id={player.id} name={player.name}/></strong>
      <span aria-live="polite" aria-atomic="true">{ready ? feeChange + ' · ' + roleChange
        : fee === bid.fee && minutes === bid.minutes ? 'No change' : 'Check terms'}</span>
    </div>
    <div className="ts-offer">
      <WageInput label="Counter fee" value={fee} minimum={bid.fee} maximum={1000000} step={1000} onChange={setFee}/>
      <label>Requested minutes
        <select aria-label="Requested minutes" value={minutes} disabled={bid.minutes === 28}
          onChange={e => setMinutes(Number(e.target.value))}>
          {Array.from({ length: 29 - bid.minutes }, (_, i) =>
            <option key={i} value={i + bid.minutes}>{i + bid.minutes} min/game</option>)}
        </select>
      </label>
    </div>
    <p>{bid.minutes === 28 ? 'They already offer the maximum playing time. You can ask once for a higher fee.'
      : 'Ask once for a higher fee, more playing time or both.'} The club may walk away.</p>
    {!ready && <p role="status" className="warning">{fee === bid.fee
      ? 'Increase the fee or minutes before sending.'
      : 'Use at least ' + exact(bid.fee) + ' in steps of ' + exact(1000) + ', up to ' + exact(1000000) + '.'}</p>}
    <div className="ts-actions">
      <button type="button" className="primary-action" disabled={!ready}
        onClick={() => onAction({ type: 'negotiate', id: bid.id, serial: desk.serial, terms })}>Send counteroffer</button>
      <button type="button" className="secondary-action" data-controller-back onClick={cancel}>Cancel</button>
    </div>
  </div>;
}

function BidCard({ desk, bid, player, preferred, highest, onAction }: MarketProps & {
  bid: ClubBid; player: Player; preferred?: string; highest: boolean;
}) {
  const { exact } = useCurrency();
  const [confirm, setConfirm] = useState<'accept' | 'negotiate'>();
  const card = useRef<HTMLElement>(null);
  function respond(next?: 'accept' | 'negotiate') {
    const opener = confirm === 'accept' ? '[data-accept]' : '[data-negotiate]';
    // A second tap must never sell or lend the player.
    marketFocus(card.current, next === 'accept' ? '[data-controller-back]' : next === 'negotiate' ? 'input' : opener);
    setConfirm(next);
  }
  const entry = member(desk, bid.clubId);
  const meeting = nextMeeting(desk.context, bid.clubId);
  const blocked = bidBlock(desk, bid);
  const noun = bid.kind === 'loan' ? 'loan' : 'sale';
  const amount = counterFee(bid.fee);
  const act = (type: 'accept' | 'reject') => onAction({ type, id: bid.id, serial: desk.serial });
  return <article ref={card} className="market-bid" data-bid={bid.id} aria-label={label(bid.kind) + ' bid from ' + bid.clubName}>
    <div className="market-bid-header">
      <TeamLogo club={entry?.club} teamId={bid.clubId} teamName={bid.clubName} size={46} decorative />
      <div><small className="market-origin">
        {entry && entry.league + ' · ' + competitions[entry.league].region + ' · '}{label(bid.kind)}
        {bid.unsolicited === true ? ' · Club approach' : bid.unsolicited === false ? ' · Invited bid' : ''}
        {bid.revised && ' · Final offer'}
      </small><h4>{bid.clubName}</h4></div>
      <div className="market-amount"><b>{exact(bid.fee)}</b><small>{bid.minutes} min/game</small></div>
    </div>
    <div className="market-tags">
      {preferred && <b>Player’s choice · {preferred}</b>}{highest && <b>Highest fee</b>}
      <small><Clock3 size={14}/> {timeLeft(desk.context, bid.expires)}</small>
      {meeting && <small className="market-meeting" data-next={meeting.nextOpponent || undefined}>
        <CalendarDays size={14} aria-hidden="true"/>
        {meeting.nextOpponent ? 'Next opponent' : 'Next meeting'} · Round {meeting.round} · {meeting.venue}
      </small>}
    </div>
    <p>“{bid.reason}”</p>
    {bid.original && <p>Opening offer · {exact(bid.original.fee)} and {bid.original.minutes} min/game</p>}
    {bid.kind === 'loan' && !blocked && <p className="bid-development">{entry?.league === member(desk, desk.clubId)?.league
      ? 'Development follows the minutes played in this league.'
      : 'Training at the host club follows the agreed role. Match stats are unavailable in this league.'}</p>}
    {blocked && <p className="warning">{blocked}</p>}
    {confirm === 'negotiate' && !blocked ? <Counteroffer {...{ desk, bid, player, onAction }} cancel={() => respond()}/>
    : confirm === 'accept' && !blocked ? <div className="market-confirm" data-controller-step>
      <p>{player.name + ' will leave immediately for ' + exact(bid.fee) + '. ' + bid.clubName
          + ' will cover the full wage and promise ' + bid.minutes + ' minutes per game.'
          + (noun === 'loan' ? ' The player returns at season end.' : ' This is a permanent move.')
          + ' Other offers for this player will close.'}</p>
      <div className="ts-actions"><button type="button" className="primary-action" onClick={() => act('accept')}>
        Confirm {noun}</button>
        <button type="button" className="secondary-action" data-controller-back onClick={() => respond()}>Cancel</button>
      </div>
    </div> : <div className="ts-actions">
      <button type="button" className="primary-action" data-accept disabled={!!blocked} onClick={() => respond('accept')}>Accept {noun}</button>
      {!bid.revised && (amount > bid.fee || bid.minutes < 28) &&
        <button type="button" className="secondary-action" data-negotiate disabled={!!blocked} onClick={() => respond('negotiate')}>
          {amount > bid.fee ? 'Ask ' + exact(amount) : 'Ask for more minutes'}
        </button>}
      <button type="button" className="secondary-action" disabled={!desk.open} onClick={() => act('reject')}>Decline</button>
    </div>}
  </article>;
}
