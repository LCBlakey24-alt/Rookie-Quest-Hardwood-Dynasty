import { readLocalPreference, writeLocalPreference } from '../game/localSave';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pageWindow } from '../singleScreen';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { PlayerConditionChange, PlayerDevelopmentChange, Standing, Team } from '../types/basketball';

type InboxMessageType = 'Result' | 'Medical' | 'Board' | 'Fixture' | 'Squad' | 'Development';

type InboxMessage = {
  id: string;
  type: InboxMessageType;
  title: string;
  body: string;
  tag: string;
  priority: 'Low' | 'Normal' | 'High';
  dueRound?: number;
};

type InboxScreenProps = {
  transferDecisions?: ReactNode;
  pageCapacity?: number;
  boardConfidence: number;
  currentRound: number;
  focusMode: 'My Team' | 'League';
  latestConditionReport: PlayerConditionChange[];
  latestDevelopmentReport: PlayerDevelopmentChange[];
  latestResult: SimulatedGameResult | null;
  nextAwayTeam: Team | null;
  nextHomeTeam: Team | null;
  selectedTeam: Team;
  /** Companies asking for a place now, each in one line. */
  sponsorRequests?: { id: string; line: string }[];
  standings: Standing[];
  userStanding: Standing | undefined;
  onNavigate: (view: 'Dashboard' | 'Tactics' | 'Development' | 'Board & Finance' | 'Contracts' | 'Results') => void;
};

export function InboxScreen({
  transferDecisions,
  pageCapacity = 0,
  boardConfidence,
  currentRound,
  focusMode,
  latestConditionReport,
  latestDevelopmentReport,
  latestResult,
  nextAwayTeam,
  nextHomeTeam,
  selectedTeam,
  sponsorRequests,
  standings,
  userStanding,
  onNavigate,
}: InboxScreenProps) {
  const inboxStorageKey = `hoop-dynasty-inbox-state:${selectedTeam.id}`;
  const messages = useMemo(() => createInboxMessages({
    boardConfidence,
    currentRound,
    focusMode,
    latestConditionReport,
    latestDevelopmentReport,
    latestResult,
    nextAwayTeam,
    nextHomeTeam,
    selectedTeam,
    sponsorRequests,
    standings,
    userStanding,
  }), [boardConfidence, currentRound, focusMode, latestConditionReport, latestDevelopmentReport, latestResult, nextAwayTeam, nextHomeTeam, selectedTeam, sponsorRequests, standings, userStanding]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [snoozedIds, setSnoozedIds] = useState<string[]>([]);
  const [filter, setFilter] = useState<'All' | 'Unread' | 'Pinned' | 'Hidden'>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Any' | InboxMessageType>('Any');
  const [section,setSection] = useState<'Messages'|'Transfers'>('Messages');
  const [requestedPage,setRequestedPage] = useState(0);
  const filterGroup = useRef<HTMLDivElement>(null);
  const bounded = pageCapacity > 0;
  const resetPage = () => setRequestedPage(0);
  const focusFilter = () => requestAnimationFrame(()=>filterGroup.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const state = readLocalPreference(inboxStorageKey);
    if (!state) return;
    try {
      const parsed = JSON.parse(state) as { readIds?: string[]; pinnedIds?: string[]; snoozedIds?: string[] };
      setReadIds(parsed.readIds ?? []);
      setPinnedIds(parsed.pinnedIds ?? []);
      setSnoozedIds(parsed.snoozedIds ?? []);
    } catch {
      // ignore malformed storage
    }
  }, [inboxStorageKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    writeLocalPreference(inboxStorageKey, JSON.stringify({ readIds, pinnedIds, snoozedIds }));
  }, [inboxStorageKey, readIds, pinnedIds, snoozedIds]);

  useEffect(() => {
    const validIds = new Set(messages.map((message) => message.id));
    setReadIds((current) => current.filter((id) => validIds.has(id)));
    setPinnedIds((current) => current.filter((id) => validIds.has(id)));
    setSnoozedIds((current) => current.filter((id) => validIds.has(id)));
  }, [messages]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const snoozedSet = useMemo(() => new Set(snoozedIds), [snoozedIds]);
  const visibleMessages = messages
    .filter((message) => (filter === 'Hidden' ? snoozedSet.has(message.id) : !snoozedSet.has(message.id)))
    .filter((message) => (filter === 'Unread' ? !readSet.has(message.id) : filter === 'Pinned' ? pinnedSet.has(message.id) : true))
    .filter((message) => {
      const query = searchTerm.trim().toLowerCase();
      if (!query) return true;
      return `${message.title} ${message.body} ${message.tag} ${message.type}`.toLowerCase().includes(query);
    })
    .sort((a, b) => Number(pinnedSet.has(b.id)) - Number(pinnedSet.has(a.id)) || getPriorityWeight(b.priority) - getPriorityWeight(a.priority));
  const inboxMessages = messages.filter((message) => !snoozedSet.has(message.id));
  const highPriorityMessages = inboxMessages.filter((message) => message.priority === 'High');
  const counts = {
    All: inboxMessages.length,
    Unread: inboxMessages.filter((message) => !readSet.has(message.id)).length,
    Pinned: inboxMessages.filter((message) => pinnedSet.has(message.id)).length,
    Hidden: messages.filter((message) => snoozedSet.has(message.id)).length,
  };
  const types = [...new Set(visibleMessages.map((message) => message.type))];
  const listed = typeFilter === 'Any' ? visibleMessages : visibleMessages.filter((message) => message.type === typeFilter);
  const page = pageWindow(listed.length, requestedPage, Math.max(1,Math.floor(pageCapacity/2)));
  const shown = bounded ? listed.slice(page.start,page.end) : listed;
  const nextAction = getRecommendedAction(inboxMessages);
  const toggle = (setter: typeof setReadIds, id: string) => setter((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  function changeMessage(setter:typeof setReadIds,id:string,mayRemove:boolean) {
    toggle(setter,id);
    if(bounded && mayRemove) { resetPage(); focusFilter(); }
  }

  return (
    <section className="match-result-screen gm-inbox" data-paged={bounded || undefined}>
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Manager Inbox</p>
          <h3>Club updates</h3>
        </div>
        <span className="chip">{highPriorityMessages.length ? `${highPriorityMessages.length} urgent` : 'No urgent decisions'}</span>
      </div>

      {bounded && <nav className="viewport-sections inbox-sections" aria-label="Inbox sections">
        {(['Messages','Transfers'] as const).map(tab=><button type="button" key={tab} className="option-button" aria-pressed={section===tab} onClick={()=>setSection(tab)}>{tab}</button>)}
      </nav>}
      {(!bounded || section==='Messages') && nextAction && <article className="panel gm-inbox-next" data-priority={nextAction.priority}>
        <div>
          <p className="eyebrow">Recommended action</p>
          <strong>{nextAction.title}</strong>
          <span className="muted">{nextAction.body}</span>
          {getMessageAction(nextAction, onNavigate)}
        </div>
      </article>}

      {(!bounded || section==='Transfers') && transferDecisions}
      {(!bounded || section==='Messages') && <article className="panel gm-inbox-panel">
        <div className="gm-inbox-toolbar">
          <div className="gm-inbox-filters" role="group" aria-label="Show messages" ref={filterGroup}>
            {(['All', 'Unread', 'Pinned', 'Hidden'] as const).map((option) => (
              <button type="button" className="option-button" aria-pressed={filter === option} key={option} onClick={() => {setFilter(option);setTypeFilter('Any');resetPage();}}>
                {option} <span className="gm-inbox-count">{counts[option]}</span>
              </button>
            ))}
          </div>
          <input className="gm-inbox-search" type="search" aria-label="Search inbox messages" value={searchTerm}
            onChange={(event) => {setSearchTerm(event.target.value);resetPage();}} placeholder="Search messages" />
        </div>
        {bounded ? <label className="gm-inbox-select">Message type
          <select aria-label="Message type" value={typeFilter} onChange={event=>{setTypeFilter(event.target.value as 'Any'|InboxMessageType);resetPage();}}>
            {(['Any','Result','Medical','Board','Fixture','Squad','Development'] as const).map(type=><option key={type} value={type}>{type==='Any'?'All types':type}</option>)}
          </select></label> : types.length > 1 && <div className="gm-inbox-types" role="group" aria-label="Message type">
          {(['Any', ...types] as const).map((type) => (
            <button type="button" className="gm-inbox-type" aria-pressed={typeFilter === type} key={type} onClick={() => {setTypeFilter(type);resetPage();}}>
              {type === 'Any' ? 'All types' : type}
            </button>
          ))}
        </div>}

        {listed.length === 0 ? (
          <p className="gm-inbox-empty">No matching messages. Try a different filter or clear your search.</p>
        ) : <ul className="gm-inbox-list" aria-label={`${shown.length} message${shown.length === 1 ? '' : 's'}`}>
          {shown.map((message) => {
            const unread = !readSet.has(message.id);
            return <li key={message.id} className="gm-inbox-item" data-unread={unread || undefined} data-priority={message.priority}>
              <span className="gm-inbox-dot" aria-hidden="true" />
              <div className="gm-inbox-main">
                <div className="gm-inbox-title">
                  <strong>{unread && <span className="gm-sr-only">Unread: </span>}{message.title}</strong>
                  {pinnedSet.has(message.id) && <span className="gm-inbox-pill" data-kind="pin">Pinned</span>}
                  {message.priority === 'High' && <span className="gm-inbox-pill" data-kind="high">Urgent</span>}
                </div>
                <p>{message.body}</p>
                <div className="gm-inbox-meta">
                  <span className="gm-inbox-pill">{message.type}</span>
                  <span className="gm-inbox-pill">{message.tag}</span>
                </div>
              </div>
              <div className="gm-inbox-actions">
                {getMessageAction(message, onNavigate)}
                <button type="button" className="gm-inbox-link" onClick={() => changeMessage(setReadIds, message.id, filter==='Unread')}>{unread ? 'Mark read' : 'Mark unread'}</button>
                <button type="button" className="gm-inbox-link" onClick={() => changeMessage(setPinnedIds, message.id, true)}>{pinnedSet.has(message.id) ? 'Unpin' : 'Pin'}</button>
                <button type="button" className="gm-inbox-link" onClick={() => changeMessage(setSnoozedIds, message.id, true)}>{snoozedSet.has(message.id) ? 'Restore' : 'Hide'}</button>
              </div>
            </li>;
          })}
        </ul>}

        {bounded && <nav className="viewport-pages" aria-label="Inbox message pages">
          <button type="button" className="option-button" disabled={page.page===0} onClick={()=>setRequestedPage(page.page-1)}>Previous messages</button>
          <span role="status">{listed.length ? page.start+1 : 0}–{page.end} of {listed.length} messages</span>
          <button type="button" className="option-button" disabled={page.page+1>=page.count} onClick={()=>setRequestedPage(page.page+1)}>Next messages</button>
        </nav>}
        <div className="gm-inbox-bulk">
          <button type="button" className="gm-inbox-link" onClick={() => setReadIds((current) => [...new Set([...current, ...listed.map((message) => message.id)])])}>{bounded?'Mark filtered as read':'Mark all shown as read'}</button>
          <button type="button" className="gm-inbox-link" onClick={() => setReadIds((current) => current.filter((id) => !listed.some((message) => message.id === id)))}>{bounded?'Mark filtered as unread':'Mark all shown as unread'}</button>
          {counts.Pinned > 0 && <button type="button" className="gm-inbox-link" onClick={() => setPinnedIds([])}>Clear pins</button>}
          {counts.Hidden > 0 && <button type="button" className="gm-inbox-link" onClick={() => setSnoozedIds([])}>Restore all ({counts.Hidden})</button>}
        </div>
      </article>}
    </section>
  );
}

type CreateInboxInput = Omit<InboxScreenProps, 'onNavigate'>;

function createInboxMessages({
  boardConfidence,
  currentRound,
  focusMode,
  latestConditionReport,
  latestDevelopmentReport,
  latestResult,
  nextAwayTeam,
  nextHomeTeam,
  selectedTeam,
  sponsorRequests = [],
  standings,
  userStanding,
}: CreateInboxInput): InboxMessage[] {
  const messages: InboxMessage[] = [];
  const leaguePosition = standings.findIndex((standing) => standing.teamId === selectedTeam.id) + 1;

  if (latestResult) {
    const userPlayed = latestResult.homeTeamId === selectedTeam.id || latestResult.awayTeamId === selectedTeam.id;
    const userWon = latestResult.winnerTeamId === selectedTeam.id;

    messages.push({
      id: `latest-result-${latestResult.homeTeamId}-${latestResult.awayTeamId}-${latestResult.homeScore}-${latestResult.awayScore}`,
      type: 'Result',
      title: userPlayed ? (userWon ? 'Club win' : 'Club loss') : 'League result',
      body: latestResult.summary,
      tag: userPlayed ? (userWon ? 'Win' : 'Loss') : 'League',
      priority: 'Normal',
    });
  }

  const developmentBreakthroughs = latestDevelopmentReport.filter((report) => report.overallAfter > report.overallBefore);
  const topDevelopment = latestDevelopmentReport
    .filter((report) => report.progressGain > 0)
    .sort((a, b) => b.progressGain - a.progressGain)
    .slice(0, 2);

  developmentBreakthroughs.slice(0, 3).forEach((report) => {
    messages.push({
      id: `development-breakthrough-${report.playerId}`,
      type: 'Development',
      title: `${report.playerName} improves to ${report.overallAfter} OVR`,
      body: `OVR ${report.overallBefore} → ${report.overallAfter} · ${report.minutes} minutes played · +${report.progressGain} progress points.`,
      tag: 'Growth',
      priority: 'Normal',
    });
  });

  if (developmentBreakthroughs.length === 0 && topDevelopment.length > 0) {
    const best = topDevelopment[0];
    messages.push({
      id: 'development-progress',
      type: 'Development',
      title: `${best.playerName} showing development progress`,
      body: `${best.playerName} gained ${best.progressGain} development progress and is now ${best.nextProgress}% toward the next OVR step.`,
      tag: 'Progress',
      priority: 'Normal',
    });
  }

  const injuryReports = latestConditionReport.filter((report) => report.injury);
  const tiredReports = latestConditionReport.filter((report) => !report.injury && report.nextFatigue >= 65);
  const expiringContracts = selectedTeam.roster
    .filter((player) => !player.loan && !player.nextSeasonContract && player.contract && (player.contract.status === 'Expiring' || player.contract.status === 'Renewal Needed' || player.contract.yearsRemaining <= 1))
    .sort((a, b) => (a.contract?.yearsRemaining ?? 99) - (b.contract?.yearsRemaining ?? 99))
    .slice(0, 3);

  injuryReports.slice(0, 3).forEach((report) => {
    messages.push({
      id: `injury-${report.playerId}-${report.injury?.severity ?? 'none'}-${report.injury?.gamesRemaining ?? 0}`,
      type: 'Medical',
      title: `${report.playerName} requires medical management`,
      body: report.note,
      tag: report.injury?.severity ?? 'Injury',
      priority: report.injury?.severity === 'Major' || report.injury?.severity === 'Minor' ? 'High' : 'Normal',
      dueRound: currentRound + 1,
    });
  });

  if (tiredReports.length > 0) {
    const mostTired = [...tiredReports].sort((a, b) => b.nextFatigue - a.nextFatigue)[0];

    messages.push({
      id: `fatigue-warning-${mostTired.playerId}-${mostTired.nextFatigue}`,
      type: 'Medical',
      title: 'Fatigue levels rising across the rotation',
      body: `${mostTired.playerName} is at ${mostTired.nextFatigue} fatigue. Consider reducing their minutes or scheduling recovery.`,
      tag: 'Fatigue',
      priority: mostTired.nextFatigue >= 80 ? 'High' : 'Normal',
      dueRound: currentRound + 1,
    });
  }

  expiringContracts.forEach((player) => {
    if (!player.contract) return;
    const urgent = player.contract.status === 'Renewal Needed' || player.contract.yearsRemaining <= 0;
    messages.push({
      id: `contract-${player.id}-${player.contract.status}-${player.contract.yearsRemaining}`,
      type: 'Squad',
      title: `${player.name} contract ${player.contract.status.toLowerCase()}`,
      body: `${player.name} has ${player.contract.yearsRemaining} season${player.contract.yearsRemaining === 1 ? '' : 's'} remaining. Plan renewal strategy or replacement cover.`,
      tag: 'Contract',
      priority: urgent ? 'High' : 'Normal',
      dueRound: currentRound + 2,
    });
  });

  messages.push({
    id: `board-confidence-${boardConfidence}-${userStanding?.wins ?? 0}-${userStanding?.losses ?? 0}`,
    type: 'Board',
    title: boardConfidence >= 75 ? 'Board confidence remains strong' : boardConfidence >= 55 ? 'Board monitoring league progress' : 'Board pressure increasing',
    body: `Current board confidence is ${boardConfidence}%. ${userStanding ? `Your record is ${userStanding.wins}-${userStanding.losses}.` : 'The season has not started yet.'}`,
    tag: `${boardConfidence}%`,
    priority: boardConfidence < 55 ? 'High' : 'Normal',
    dueRound: boardConfidence < 55 ? currentRound + 1 : undefined,
  });

  if (sponsorRequests.length) {
    messages.push({
      id: `sponsors-${sponsorRequests.map(({ id }) => id).join('/')}`,
      type: 'Board',
      title: sponsorRequests.length === 1 ? 'A company wants to sponsor the club' : `${sponsorRequests.length} companies want to sponsor the club`,
      body: `${sponsorRequests.map(({ line }) => line).join(' ')} Answer them under Sponsors in Arena operations.`,
      tag: 'Sponsors',
      priority: 'Normal',
    });
  }

  if (nextHomeTeam && nextAwayTeam) {
    messages.push({
      id: `next-fixture-${nextHomeTeam.id}-${nextAwayTeam.id}`,
      type: 'Fixture',
      title: 'Next match preparation available',
      body: `${nextHomeTeam.name} face ${nextAwayTeam.name}. Review tactics, minutes and fatigue before simulating.`,
      tag: 'Preview',
      priority: 'Normal',
      dueRound: currentRound,
    });
  } else {
    messages.push({
      id: `regular-season-complete-${standings.length}-${messages.length}`,
      type: 'Fixture',
      title: 'Regular season complete',
      body: 'All scheduled regular season fixtures have been played. Review the table and prepare for playoffs.',
      tag: 'Season',
      priority: 'Normal',
    });
  }

  if (userStanding?.played && leaguePosition > 0) messages.push({
    id: `league-position-${leaguePosition}-${userStanding.wins}-${userStanding.losses}`,
    type: 'Squad',
    title: `League position: ${getOrdinalPosition(leaguePosition)}`,
    body: `${selectedTeam.name} have a ${userStanding.wins}-${userStanding.losses} record with ${userStanding.pointDifference >= 0 ? '+' : ''}${userStanding.pointDifference} point difference.`,
    tag: 'Table',
    priority: userStanding?.played && leaguePosition > Math.ceil(standings.length / 2) ? 'Normal' : 'Low',
  });

  const weightedMessages = focusMode === 'My Team'
    ? messages.filter((message) => !(message.priority === 'Low' && message.tag === 'League'))
    : messages;

  return weightedMessages.sort((a, b) => getPriorityWeight(b.priority) - getPriorityWeight(a.priority));
}

function getRecommendedAction(messages: InboxMessage[]) {
  return messages.find((message) => message.priority === 'High')
    ?? messages.find((message) => message.type === 'Fixture');
}

function getPriorityWeight(priority: InboxMessage['priority']) {
  if (priority === 'High') return 3;
  if (priority === 'Normal') return 2;
  return 1;
}

function getOrdinalPosition(position: number) {
  if (position <= 0) return '—';

  const suffix = position % 10 === 1 && position !== 11
    ? 'st'
    : position % 10 === 2 && position !== 12
      ? 'nd'
      : position % 10 === 3 && position !== 13
        ? 'rd'
        : 'th';

  return `${position}${suffix}`;
}

function getMessageAction(
  message: InboxMessage,
  onNavigate: InboxScreenProps['onNavigate'],
) {
  if (message.type === 'Medical') {
    return <button type="button" className="option-button gm-inbox-open" onClick={() => onNavigate('Tactics')}>Open Tactics</button>;
  }

  if (message.type === 'Development') {
    return <button type="button" className="option-button gm-inbox-open" onClick={() => onNavigate('Development')}>Open Development</button>;
  }

  if (message.type === 'Board') {
    return <button type="button" className="option-button gm-inbox-open" onClick={() => onNavigate('Board & Finance')}>Open Board</button>;
  }

  if (message.type === 'Fixture') {
    return <button type="button" className="option-button gm-inbox-open" onClick={() => onNavigate(message.tag === 'Preview' ? 'Tactics' : 'Dashboard')}>{message.tag === 'Preview' ? 'Review tactics' : 'Go to dashboard'}</button>;
  }

  if (message.type === 'Result') {
    return <button type="button" className="option-button gm-inbox-open" onClick={() => onNavigate('Results')}>View results</button>;
  }

  if (message.tag === 'Contract') {
    return <button type="button" className="option-button gm-inbox-open" onClick={() => onNavigate('Contracts')}>View contracts</button>;
  }

  return null;
}
