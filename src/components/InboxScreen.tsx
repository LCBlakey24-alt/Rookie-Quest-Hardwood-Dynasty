import { readLocalPreference, writeLocalPreference } from '../game/localSave';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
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
  boardConfidence: number;
  currentRound: number;
  focusMode: 'My Team' | 'League';
  latestConditionReport: PlayerConditionChange[];
  latestDevelopmentReport: PlayerDevelopmentChange[];
  latestResult: SimulatedGameResult | null;
  nextAwayTeam: Team | null;
  nextHomeTeam: Team | null;
  selectedTeam: Team;
  standings: Standing[];
  userStanding: Standing | undefined;
  onNavigate: (view: 'Dashboard' | 'Tactics' | 'Development' | 'Board & Finance') => void;
};

export function InboxScreen({
  transferDecisions,
  boardConfidence,
  currentRound,
  focusMode,
  latestConditionReport,
  latestDevelopmentReport,
  latestResult,
  nextAwayTeam,
  nextHomeTeam,
  selectedTeam,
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
    standings,
    userStanding,
  }), [boardConfidence, currentRound, focusMode, latestConditionReport, latestDevelopmentReport, latestResult, nextAwayTeam, nextHomeTeam, selectedTeam, standings, userStanding]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [snoozedIds, setSnoozedIds] = useState<string[]>([]);
  const [filter, setFilter] = useState<'All' | 'Unread' | 'Pinned' | 'Snoozed'>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Any' | InboxMessageType>('Any');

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
    .filter((message) => (filter === 'Snoozed' ? snoozedSet.has(message.id) : !snoozedSet.has(message.id)))
    .filter((message) => (filter === 'Unread' ? !readSet.has(message.id) : filter === 'Pinned' ? pinnedSet.has(message.id) : true))
    .filter((message) => {
      const query = searchTerm.trim().toLowerCase();
      if (!query) return true;
      return `${message.title} ${message.body} ${message.tag} ${message.type}`.toLowerCase().includes(query);
    })
    .sort((a, b) => Number(pinnedSet.has(b.id)) - Number(pinnedSet.has(a.id)) || getPriorityWeight(b.priority) - getPriorityWeight(a.priority));
  const highPriorityMessages = visibleMessages.filter((message) => message.priority === 'High');
  const inboxMessages = messages.filter((message) => !snoozedSet.has(message.id));
  const counts = {
    All: inboxMessages.length,
    Unread: inboxMessages.filter((message) => !readSet.has(message.id)).length,
    Pinned: inboxMessages.filter((message) => pinnedSet.has(message.id)).length,
    Snoozed: messages.filter((message) => snoozedSet.has(message.id)).length,
  };
  const types = [...new Set(visibleMessages.map((message) => message.type))];
  const listed = typeFilter === 'Any' ? visibleMessages : visibleMessages.filter((message) => message.type === typeFilter);
  const nextAction = getRecommendedAction(visibleMessages);
  const toggle = (setter: typeof setReadIds, id: string) => setter((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);

  return (
    <section className="match-result-screen gm-inbox">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Manager Inbox</p>
          <h3>Club updates</h3>
          <p className="muted">Key messages from your staff, medical team, board and match analysts.</p>
        </div>
        <span className="chip">{highPriorityMessages.length ? `${highPriorityMessages.length} urgent` : 'Up to date'}</span>
      </div>

      <article className="panel gm-inbox-next" data-priority={nextAction.priority}>
        <div>
          <p className="eyebrow">Recommended action</p>
          <strong>{nextAction.title}</strong>
          <span className="muted">{nextAction.body}</span>
        </div>
      </article>

      {transferDecisions}
      <article className="panel gm-inbox-panel">
        <div className="gm-inbox-toolbar">
          <div className="gm-inbox-filters" role="group" aria-label="Show messages">
            {(['All', 'Unread', 'Pinned', 'Snoozed'] as const).map((option) => (
              <button type="button" className="option-button" aria-pressed={filter === option} key={option} onClick={() => setFilter(option)}>
                {option} <span className="gm-inbox-count">{counts[option]}</span>
              </button>
            ))}
          </div>
          <input className="gm-inbox-search" type="search" aria-label="Search inbox messages" value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search messages" />
        </div>
        {types.length > 1 && <div className="gm-inbox-types" role="group" aria-label="Message type">
          {(['Any', ...types] as const).map((type) => (
            <button type="button" className="gm-inbox-type" aria-pressed={typeFilter === type} key={type} onClick={() => setTypeFilter(type)}>
              {type === 'Any' ? 'All types' : type}
            </button>
          ))}
        </div>}

        {listed.length === 0 ? (
          <p className="gm-inbox-empty"><strong>No messages match current filters.</strong> Try another filter, unsnoozing, or clearing your search.</p>
        ) : <ul className="gm-inbox-list" aria-label={`${listed.length} message${listed.length === 1 ? '' : 's'}`}>
          {listed.map((message) => {
            const unread = !readSet.has(message.id);
            const overdue = (message.dueRound ?? Number.MAX_SAFE_INTEGER) < currentRound && unread;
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
                  {message.dueRound && <span className="gm-inbox-pill" data-kind={overdue ? 'high' : undefined}>{overdue ? `Overdue · R${message.dueRound}` : `Due R${message.dueRound}`}</span>}
                </div>
              </div>
              <div className="gm-inbox-actions">
                {getMessageAction(message, onNavigate)}
                <button type="button" className="gm-inbox-link" onClick={() => toggle(setReadIds, message.id)}>{unread ? 'Mark read' : 'Mark unread'}</button>
                <button type="button" className="gm-inbox-link" onClick={() => toggle(setPinnedIds, message.id)}>{pinnedSet.has(message.id) ? 'Unpin' : 'Pin'}</button>
                <button type="button" className="gm-inbox-link" onClick={() => toggle(setSnoozedIds, message.id)}>{snoozedSet.has(message.id) ? 'Unsnooze' : 'Snooze'}</button>
                {message.type === 'Fixture' && (
                  <button type="button" className="gm-inbox-link" onClick={() => {
                    setReadIds((current) => current.includes(message.id) ? current : [...current, message.id]);
                    setSnoozedIds((current) => current.includes(message.id) ? current : [...current, message.id]);
                  }}>Resolve</button>
                )}
              </div>
            </li>;
          })}
        </ul>}

        <div className="gm-inbox-bulk">
          <button type="button" className="gm-inbox-link" onClick={() => setReadIds((current) => [...new Set([...current, ...listed.map((message) => message.id)])])}>Mark all shown as read</button>
          <button type="button" className="gm-inbox-link" onClick={() => setReadIds((current) => current.filter((id) => !listed.some((message) => message.id === id)))}>Mark all shown as unread</button>
          {counts.Pinned > 0 && <button type="button" className="gm-inbox-link" onClick={() => setPinnedIds([])}>Clear pins</button>}
          {counts.Snoozed > 0 && <button type="button" className="gm-inbox-link" onClick={() => setSnoozedIds([])}>Unsnooze all ({counts.Snoozed})</button>}
        </div>
      </article>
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
      title: userPlayed ? (userWon ? 'Club win recorded' : 'Club loss recorded') : 'League result recorded',
      body: latestResult.summary,
      tag: userPlayed ? (userWon ? 'Win' : 'Loss') : 'League',
      priority: userPlayed && !userWon ? 'High' : 'Normal',
      dueRound: currentRound + 1,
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
      priority: 'High',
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
      body: `${mostTired.playerName} is at ${mostTired.nextFatigue} fatigue. Consider lowering minutes or using Conditioning training.`,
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

  messages.push({
    id: `league-position-${leaguePosition}-${userStanding?.wins ?? 0}-${userStanding?.losses ?? 0}`,
    type: 'Squad',
    title: leaguePosition > 0 && userStanding?.played ? `League position: ${getOrdinalPosition(leaguePosition)}` : 'League position pending',
    body: userStanding?.played ? `${selectedTeam.name} have a ${userStanding.wins}-${userStanding.losses} record with ${userStanding.pointDifference >= 0 ? '+' : ''}${userStanding.pointDifference} point difference.` : 'Simulate your first game to generate a league position.',
    tag: 'Table',
    priority: userStanding?.played && leaguePosition > Math.ceil(standings.length / 2) ? 'Normal' : 'Low',
  });

  const weightedMessages = focusMode === 'My Team'
    ? messages.filter((message) => !(message.priority === 'Low' && message.tag === 'League'))
    : messages;

  return weightedMessages.sort((a, b) => getPriorityWeight(b.priority) - getPriorityWeight(a.priority));
}

function getRecommendedAction(messages: InboxMessage[]) {
  const urgent = messages.find((message) => message.priority === 'High');
  if (urgent) {
    return { title: urgent.title, body: urgent.body, priority: urgent.priority };
  }

  const fixture = messages.find((message) => message.type === 'Fixture');
  if (fixture) {
    return { title: fixture.title, body: fixture.body, priority: fixture.priority };
  }

  const board = messages.find((message) => message.type === 'Board');
  if (board) {
    return { title: board.title, body: board.body, priority: board.priority };
  }

  return { title: 'No urgent action', body: 'Your inbox has no immediate high-priority decisions.', priority: 'Low' as const };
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
    return <button type="button" className="option-button gm-inbox-open" onClick={() => onNavigate('Dashboard')}>Open Dashboard</button>;
  }

  return null;
}
