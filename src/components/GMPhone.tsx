import { privatePlayerContactAllowed,YOUTH_CONTACT_NOTICE,type YouthReviewTopic } from '../game/youthContactPolicy';
import { YouthReviewActions } from './YouthReviewActions';
import { ReportIssueButton } from './ReportIssue';
import { contactTopics, gmContactAvailable, type ContactTopic } from '../game/gmCommunications';
import { useCurrency } from './useCurrency';
import { GMFanFeed } from './GMFanFeed';
import { SocialHighlights } from './SocialHighlights';
import type { SimulatedGameResult } from '../game/simulateGame';
import { useImperativeHandle, useEffect, useRef, useState, type RefObject } from 'react';
import { ArrowLeft, BatteryFull, BellRing, ChevronRight, ContactRound, Mail, MessageSquareText, Newspaper, Signal, Smartphone, Users, Wifi, X } from 'lucide-react';
import { followUpId, hasReadGMMessage, replyState, type Channel, type GMClock, type GMMessage, type Reply } from '../game/gmCommunications';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import { visibleAdultMediaCase, type MediaReply } from '../game/gmMedia';
import { GMNews, GMWorldNews } from './GMNews';
import { leagueForRules } from '../data/competitions';
import { calendarModeFor } from '../game/competitionRules';
import { worldNews } from '../game/worldNews';
import { teamRivalries } from '../game/worldSocial';
import { StaffPortrait, type StaffIdentity } from './StaffPortrait';
import { PlayerPortrait } from './PlayerPortrait';
import { TradeConversationView } from './TradeConversationView';
import type { TradeActionKind, TradeConversation } from '../game/tradeConversation';
import { createPortal } from 'react-dom';

type Person = { id: string; name: string; role: string; player?: Player; member?: StaffIdentity };
type AppName = Channel | 'Contacts' | 'News';
type PhoneView = AppName | 'Home';
type TextFilter = 'All' | 'Unread' | 'Needs reply';
const signed = (value: number) => value > 0 ? `+${value}` : String(value);
const apps = [{ name: 'Email', Icon: Mail }, { name: 'Texts', Icon: MessageSquareText }, { name: 'Contacts', Icon: ContactRound }, { name: 'News', Icon: Newspaper }] as const;
const TYPING_MS = 1100;
const TOAST_MS = 8000;

/** "Kian Hale · Glasgow Giants" → the person and the organisation they write for. */
export function splitSender(sender: string) {
  const [name, ...rest] = sender.split(' · ');
  return { name: name.trim(), org: rest.join(' · ').trim() || undefined };
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
/** A compact inbox timestamp from the game calendar label, e.g. "Wk 3 · Tue". No real-world clock is invented. */
export function shortStamp(date: string) {
  const parts = date.split(' · ');
  const week = parts.find((part) => /^Week \d+/.test(part))?.replace('Week ', 'Wk ');
  const day = parts.find((part) => /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$/.test(part))?.slice(0, 3);
  // Outside Britain the calendar counts prep slots to a numbered game: "Game 3 · Prep 2", "Game 3 · Match".
  const prep = parts.at(-1)?.match(/^Prep slot (\d+) before game (\d+)$/);
  if (prep) return `Game ${prep[2]} · Prep ${prep[1]}`;
  const match = parts.at(-1)?.match(/^Game (\d+) match day$/);
  if (match) return `Game ${match[1]} · Match`;
  return [week, day].filter(Boolean).join(' · ') || parts.at(-1) || date;
}
const reducedMotion = () => typeof window !== 'undefined' && (document.body.classList.contains('reduced-motion')
  || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export function GMPhone({ reportScreen, homeRef, messages:incomingMessages, history, team, games, replayTeams, staff, clock, dayLabel, onRead, onReply, onVerifyMedia, onMediaReply, onOpenTrade, onOpenTransfers, onOpenContract, onOpenStaff, onOpenInbox, onOpenTalk, market, collegeSeed, worldProgress, onOpenRecruitment, onOpenCollege, onResolveRivalry, onContact, onYouthReview, tradeConversation, onTradeAction }: {
  reportScreen?: string;
  homeRef?: RefObject<((button: HTMLButtonElement) => void) | null>;
  messages: GMMessage[]; history: CareerHistory; team: Team; games: readonly SimulatedGameResult[]; replayTeams?: readonly Team[]; staff: StaffIdentity[]; clock: GMClock; dayLabel: string;
  onOpenTrade: () => void; onOpenContract: () => void; onOpenStaff: () => void; onOpenInbox?: () => void;
  onOpenTransfers?: (id?: string) => void;
  onOpenTalk?: (playerId: string) => void;
  tradeConversation?: TradeConversation; onTradeAction?: (kind: TradeActionKind, offerNumber: number) => void;
  market?: readonly FreeAgentEntry[]; collegeSeed?: number; worldProgress?: number; onOpenRecruitment?: (name: string) => void;
  onOpenCollege?: () => void;
  onResolveRivalry?: (a:string,b:string,method:'manager'|'staff') => void;
  onContact?: (id:string,topic:ContactTopic)=>void;
  onYouthReview?: (id:string,topic:YouthReviewTopic)=>void;
  onVerifyMedia: () => void; onMediaReply: (reply: MediaReply) => void;
  onRead: (ids: string[]) => void; onReply: (message: GMMessage, choice: Reply) => void;
}) {
  const protectedIds=new Set(team.roster.filter(p=>!privatePlayerContactAllowed(p)).map(p=>p.id));
  const messages=incomingMessages.filter(m=>!(m.channel==='Texts'&&m.playerId&&protectedIds.has(m.playerId))&&!(m.meetingLink&&protectedIds.has(m.meetingLink)));
  const [newsPane, setNewsPane] = useState<'Club stories' | 'Fan feed' | 'World news'>('Club stories');
  const [view, setView] = useState<PhoneView>('Email');
  const [emailId, setEmailId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [typingId, setTypingId] = useState<string | null>(null);
  const [textFilter, setTextFilter] = useState<TextFilter>('All');
  const [contactFilter, setContactFilter] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const chatEnd = useRef<HTMLSpanElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const [toast, setToast] = useState<GMMessage | null>(null);
  const replyFor = (message: GMMessage) => history.gmCommunications?.replies?.[message.id];
  const unreadIds = (message: GMMessage) => {
    const reply = replyFor(message);
    return [message.id, ...(reply && replyState(reply, clock) === 'arrived' ? [followUpId(message.id)] : [])]
      .filter((id) => !hasReadGMMessage(history, id));
  };
  const unread = (kind: Channel) => messages.filter((m) => m.channel === kind).reduce((n, m) => n + unreadIds(m).length, 0);
  const mail = messages.filter((m) => m.channel === 'Email');
  // A trade email is re-issued as the offer moves on (medical, completion). Stay on the
  // same offer's thread instead of dropping back to the inbox, but never jump to a newer offer.
  const tradeNumber = (id: string | null) => id?.match(/^club-trade-(\d+)/)?.[1];
  const currentEmail = mail.find(({ id }) => id === emailId)
    ?? (tradeNumber(emailId) ? mail.find((m) => m.tradeLink && tradeNumber(m.id) === tradeNumber(emailId)) : undefined);
  const followedId = currentEmail && currentEmail.id !== emailId ? currentEmail.id : null;
  const meetingId = currentEmail?.archived ? undefined : currentEmail?.meetingLink;
  useEffect(() => {
    // The GM is already reading this offer's thread, so its re-issued email is read too.
    if (!followedId) return;
    setEmailId(followedId);
    if (!hasReadGMMessage(history, followedId)) onRead([followedId]);
  }, [followedId, history, onRead]);
  // A notification pops up only when something new lands during play, never for what was already waiting at load.
  const unreadKey = messages.filter((m) => unreadIds(m).length > 0).map((m) => unreadIds(m).join('+')).join('|');
  useEffect(() => {
    const fresh = messages.filter((m) => unreadIds(m).length > 0);
    const keys = fresh.map((m) => unreadIds(m).at(-1)!);
    if (seen.current === null) { seen.current = new Set(keys); return; }
    // An immediate answer to a GM action is already visible on the market screen.
    const arrived = fresh.filter((m) => !m.quiet && !seen.current!.has(unreadIds(m).at(-1)!));
    keys.forEach((key) => seen.current!.add(key));
    if (arrived.length && !dialog.current?.open) setToast(arrived[0]);
    // unreadKey captures every change that matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadKey]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!typingId) return;
    const timer = window.setTimeout(() => setTypingId(null), TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [typingId]);
  const people: Person[] = [...team.roster.map((p) => ({ id: p.id, name: p.name, role: p.position, player: p })), ...staff.map(member => ({ id: member.id, name: member.name, role: member.role, member }))]
    .sort((a, b) => a.name.localeCompare(b.name));
  const chats = new Map<string, GMMessage[]>();
  for (const message of messages) if (message.playerId && message.channel === 'Texts') {
    chats.set(message.playerId, [...(chats.get(message.playerId) ?? []), message]);
  }
  const personFor = (id: string): Person => people.find((p) => p.id === id) ?? {
    id, name: chats.get(id)?.[0]?.sender ?? 'Former club contact', role: 'Former club contact',
  };
  const currentPerson = chatId ? personFor(chatId) : undefined;
  const currentContact = contactId ? personFor(contactId) : undefined;
  const protectedChat=!!currentPerson?.player&&!privatePlayerContactAllowed(currentPerson.player);
  const thread = chatId&&!protectedChat ? [...(chats.get(chatId) ?? [])].reverse() : [];
  const textRows = [...chats].map(([id, items]) => {
    const latest = items[0];
    const reply = replyFor(latest);
    const state = reply ? replyState(reply, clock) : null;
    const unreadCount = items.reduce((n, message) => n + unreadIds(message).length, 0);
    const needsReply = items.some((m) => m.options && !m.archived && !replyFor(m));
    const awaiting = items.some((m) => { const sent = replyFor(m); return m.awaitingOutbound || (sent && replyState(sent, clock) === 'waiting'); });
    const preview = state === 'arrived' ? reply?.followUp?.body ?? latest.body
      : reply ? `You: ${reply.sentText ?? latest.options?.[reply.choice] ?? 'Reply sent'}` : latest.body;
    return { id, person: personFor(id), unreadCount, needsReply, awaiting, preview, stamp: shortStamp(latest.date) };
  }).sort((a, b) => Number(b.needsReply) - Number(a.needsReply) || Number(b.unreadCount > 0) - Number(a.unreadCount > 0));
  const actionCount = textRows.filter((row) => row.needsReply).length;
  const filters: { label: TextFilter; count: number }[] = [
    { label: 'All', count: textRows.length },
    { label: 'Unread', count: textRows.filter((row) => row.unreadCount > 0).length },
    { label: 'Needs reply', count: actionCount },
  ];
  const shownTexts = textRows.filter((row) => textFilter === 'All' || (textFilter === 'Unread' ? row.unreadCount > 0 : row.needsReply));
  const media = visibleAdultMediaCase(history,team,clock);
  const emailCount = unread('Email'), textCount = unread('Texts');
  const total = emailCount + textCount;
  // One message can be both unread and awaiting a reply; count it once, as a real badge would.
  const badge = (name: AppName) => name === 'Email' ? emailCount : name === 'Texts' ? Math.max(textCount, actionCount) : 0;
  const navKey = view === 'Texts' && chatId ? chatId : view === 'Contacts' && contactId ? `contact-${contactId}` : currentEmail?.id ?? view;
  const switchView = (next: PhoneView) => { setView(next); setEmailId(null); setChatId(null); setContactId(null); setTypingId(null); };
  function selectChat(id: string) {
    const player=team.roster.find(p=>p.id===id);
    if(player&&!privatePlayerContactAllowed(player)){openContact(id);return;}
    const items = [...(chats.get(id) ?? [])].reverse();
    const fresh = items.flatMap(unreadIds);
    // A reply that arrived since the GM last looked is "typed" in briefly, as a real thread would show it.
    setTypingId(fresh.length && !reducedMotion() ? fresh.at(-1)! : null);
    onRead(fresh);
    setChatId(id);
    setContactId(null);
    setView('Texts');
    requestAnimationFrame(() => heading.current?.focus());
  }
  function readEmail(message: GMMessage) {
    onRead(unreadIds(message));
    setEmailId(message.id);
    requestAnimationFrame(() => heading.current?.focus());
  }
  function openContact(id: string) {
    setContactId(id);
    setView('Contacts');
    requestAnimationFrame(() => heading.current?.focus());
  }
  useImperativeHandle(homeRef, () => openHome);
  function openHome(button: HTMLButtonElement) {
    button.focus({ preventScroll: true });
    switchView('Home');
    dialog.current?.showModal();
    title.current?.focus();
  }
  function openMessage(message: GMMessage) {
    launcher.current?.focus({ preventScroll: true });
    setToast(null);
    switchView(message.channel);
    setTextFilter('All');
    dialog.current?.showModal();
    if (message.channel === 'Email') readEmail(message);
    else if (message.playerId) selectChat(message.playerId);
  }
  function open(kind: Channel, button: HTMLButtonElement) {
    button.focus({ preventScroll: true });
    switchView(kind);
    setContactFilter('');
    setTextFilter(kind === 'Texts' && actionCount > 0 && !unread('Texts') ? 'Needs reply' : 'All');
    dialog.current?.showModal();
    title.current?.focus();
  }
  const closeThen = (action: () => void) => () => { dialog.current?.close(); action(); };
  const contactList = people.filter((p) => `${p.name} ${p.role}`.toLowerCase().includes(contactFilter.trim().toLowerCase()));
  const contactSections = [...new Set(contactList.map((p) => p.name[0]?.toUpperCase() ?? '#'))]
    .map((letter) => ({ letter, people: contactList.filter((p) => (p.name[0]?.toUpperCase() ?? '#') === letter) }));

  return <div className="gm-phone">
    <span className="gm-sr-only" role="status">GM phone: {emailCount} unread emails, {textCount} unread texts, {actionCount} conversations need a reply.</span>
    <button type="button" ref={launcher} className="gm-phone-launch" data-alert={total + actionCount > 0 ? 'true' : undefined}
      aria-haspopup="dialog" aria-label={`Open phone${total ? `, ${total} new` : ''}${actionCount ? `, ${actionCount} to reply` : ''}`}
      onClick={(event) => openHome(event.currentTarget)}>
      <span className="gm-phone-launch-handset" aria-hidden="true"><Smartphone size={20} /></span>
      <span className="gm-phone-launch-label" aria-hidden="true">Phone</span>
      {Math.max(total, actionCount) > 0 && <b className="gm-phone-launch-badge" aria-hidden="true">{Math.max(total, actionCount)}</b>}
    </button>
    {toast && messages.some(m=>m.id===toast.id) && createPortal(<div className="gm-phone-toast" role="status">
      <button type="button" className="gm-phone-toast-open" onClick={() => openMessage(toast)}
        aria-label={`New ${toast.channel === 'Email' ? 'email' : 'text'} from ${splitSender(toast.sender).name}: ${toast.subject}. Open`}>
        <span className={`gm-phone-toast-icon gm-app-${toast.channel.toLowerCase()}`} aria-hidden="true">
          {toast.channel === 'Email' ? <Mail size={15} /> : <MessageSquareText size={15} />}
        </span>
        <span className="gm-phone-toast-text" aria-hidden="true">
          <span><strong>{splitSender(toast.sender).name}</strong><small><BellRing size={10} /> now</small></span>
          <span>{toast.channel === 'Email' ? toast.subject : unreadIds(toast).at(-1) === followUpId(toast.id) ? replyFor(toast)?.followUp?.body ?? toast.body : toast.body}</span>
        </span>
      </button>
      <button type="button" className="gm-phone-toast-close" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={13} aria-hidden="true" /></button>
    </div>, document.body)}
    {apps.slice(0, 2).map(({ name, Icon }) => {
      const channel = name as Channel, count = unread(channel);
      const needsReply = channel === 'Texts' ? actionCount : 0;
      return <button type="button" className="gm-phone-quick" key={name}
        aria-label={name + (count ? `, ${count} unread` : '') + (needsReply ? `, ${needsReply} to reply` : '')} aria-haspopup="dialog"
        onClick={(event) => open(channel, event.currentTarget)}>
        <Icon size={17} aria-hidden="true" /><span>{name}</span>{count > 0 && <strong aria-hidden="true">{count}</strong>}
        {needsReply > 0 && <strong className="gm-phone-action-count" aria-hidden="true">{needsReply} to reply</strong>}
      </button>;
    })}
    {reportScreen && <ReportIssueButton screen={reportScreen} />}
    <dialog aria-labelledby="gm-phone-title" className="gm-phone-dialog" ref={dialog}>
      <div className="gm-phone-screen" data-app={view}>
        <div className="gm-phone-status">
          <span className="gm-phone-clock">{dayLabel}</span><span className="gm-phone-camera" aria-hidden="true" />
          <span className="gm-phone-indicators" aria-hidden="true"><Signal size={11} /><Wifi size={11} /><BatteryFull size={13} /></span>
        </div>
        <header className="gm-phone-titlebar">
          <h2 ref={title} id="gm-phone-title" tabIndex={-1}>GM phone</h2>
          <span className="gm-phone-muted">{total ? `${total} new` : `Season ${clock.season}`}</span>
          <button type="button" className="gm-phone-icon-command" aria-label="Close phone" onClick={() => dialog.current?.close()}>
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <div className="gm-phone-body" key={navKey}>
          {view === 'Home' ? <div className="gm-home">
            <div className="gm-home-widget">
              <strong>{dayLabel}</strong>
              <span>Season {clock.season} · {team.name}</span>
              <small>{emailCount} unread {emailCount === 1 ? 'email' : 'emails'} · {actionCount} {actionCount === 1 ? 'text needs' : 'texts need'} a reply</small>
            </div>
            <ul className="gm-home-grid" aria-label="Apps">
              {apps.map(({ name, Icon }) => {
                const count = badge(name);
                return <li key={name}><button type="button" className={`gm-app-icon gm-app-${name.toLowerCase()}`}
                  aria-label={name + (count ? `, ${count} new` : '')} onClick={() => switchView(name)}>
                  <span className="gm-app-tile"><Icon size={24} aria-hidden="true" />{count > 0 && <b aria-hidden="true">{count}</b>}</span>
                  <span>{name}</span>
                </button></li>;
              })}
            </ul>
          </div> : view === 'News' ? <>
            <h3 className="gm-app-title">News</h3>
            <div className="gm-text-filters gm-segmented" role="group" aria-label="News sections">
              {(['Club stories', 'Fan feed', 'World news'] as const).map((pane) => <button key={pane} type="button"
                aria-pressed={newsPane === pane} onClick={() => setNewsPane(pane)}>{pane}</button>)}
            </div>
            {newsPane === 'World news' ? <>{replayTeams && <SocialHighlights games={games} teamId={team.id} teamName={team.name} teams={replayTeams} season={clock.season} source="club"/>}<GMWorldNews news={worldNews({ history, team, league: leagueForRules(history.competitionRulesId),
              season: clock.season, eligibleMarket: market, collegeSeed, worldSeed: history.talentSeed ?? collegeSeed, worldProgress })}
              onOpenRecruitment={onOpenRecruitment && ((name) => { dialog.current?.close(); onOpenRecruitment(name); })}
              onOpenCollege={onOpenCollege && (() => { dialog.current?.close(); onOpenCollege(); })}
              disputes={teamRivalries(history,team)} onResolveRivalry={onResolveRivalry} /></> : newsPane === 'Fan feed'
              ? <GMFanFeed history={history} games={games} teamId={team.id} teamName={team.name} teams={replayTeams} season={clock.season} />
              : <GMNews item={media} available={Boolean(media && team.roster.some(({ id }) => id === media.playerId))} mode={calendarModeFor(history.competitionRulesId)}
                onVerify={onVerifyMedia} onReply={onMediaReply} />}
          </> : view === 'Contacts' ? currentContact ? <ContactCard person={currentContact} team={team} heading={heading}
              hasThread={chats.has(currentContact.id)} back={() => { setContactId(null); title.current?.focus(); }}
              onTalk={onOpenTalk && currentContact.player && privatePlayerContactAllowed(currentContact.player) ? closeThen(() => onOpenTalk(currentContact.id)) : undefined}
              onMessage={() => selectChat(currentContact.id)} history={history} season={clock.season} onYouthReview={onYouthReview?topic=>onYouthReview(currentContact.id,topic):undefined} />
          : <>
            <h3 className="gm-app-title">Contacts</h3>
            <label className="gm-sr-only" htmlFor="gm-contact-search">Find a contact</label>
            <input id="gm-contact-search" className="gm-contact-search" value={contactFilter} type="search"
              placeholder="Search players and staff" onChange={(event) => setContactFilter(event.target.value)} />
            {contactSections.map(({ letter, people: group }) => <section key={letter} className="gm-contact-section" aria-label={`Contacts starting ${letter}`}>
              <h4 aria-hidden="true">{letter}</h4>
              <ul className="gm-phone-list">
                {group.map((person) => <li key={person.id}><button type="button" onClick={() => openContact(person.id)}>
                  <PhoneAvatar person={person} team={team} />
                  <span className="gm-row-main"><strong>{person.name}</strong><small>{person.role}{person.player&&!privatePlayerContactAllowed(person.player)?' · Protected contact':''}</small></span>
                  <ChevronRight size={15} aria-hidden="true" className="gm-row-chevron" />
                </button></li>)}
              </ul>
            </section>)}
            {contactList.length === 0 && <p className="gm-phone-muted" role="status">No contacts match “{contactFilter}”.</p>}
          </> : view === 'Email' ? currentEmail ? <article className="gm-mail-message" aria-labelledby="gm-mail-subject">
            <PhoneBack label="Inbox" back={() => { setEmailId(null); title.current?.focus(); }} />
            <h3 ref={heading} tabIndex={-1} id="gm-mail-subject">{currentEmail.subject}</h3>
            <MailHeader message={currentEmail} />
            <div className="gm-mail-body">
              {currentEmail.tradeLink && tradeConversation
                ? <TradeConversationView conversation={tradeConversation} variant="email" onAction={onTradeAction && ((kind, number) => {
                    // Leaving the phone only for the steps that happen in the Trade Centre.
                    if (kind === 'review' || kind === 'load-counter') dialog.current?.close();
                    onTradeAction(kind, number);
                  })} />
                : <MailText message={currentEmail} />}
            </div>
            <div className="gm-mail-actions">
              {currentEmail.transferLink && onOpenTransfers && <button type="button" className="gm-media-verify"
                onClick={closeThen(() => onOpenTransfers(currentEmail.transferLink!))}>Compare offers</button>}
              {currentEmail.agentOffer && currentEmail.agentOffer === history.transferMarket?.offer?.id && onOpenTransfers &&
                <button type="button" className="gm-media-verify"
                  onClick={closeThen(() => onOpenTransfers())}>Review negotiation</button>}
              {meetingId && onOpenTalk && team.roster.some(p => p.id === meetingId&&privatePlayerContactAllowed(p)) &&
                <button type="button" className="gm-media-verify" onClick={closeThen(() => onOpenTalk(meetingId))}>Open one-to-one</button>}
              {currentEmail.staffLink && <button type="button" className="gm-media-verify" onClick={closeThen(onOpenStaff)}>Open Club Staff</button>}
              {currentEmail.contractLink && <button type="button" className="gm-media-verify" onClick={closeThen(onOpenContract)}>Open Contract Offers</button>}
              {currentEmail.tradeLink && !tradeConversation && <button type="button" className="gm-media-verify" onClick={closeThen(onOpenTrade)}>Open Trade Centre</button>}
              {currentEmail.mediaLink && <button type="button" className="gm-media-verify"
                onClick={() => { setNewsPane('Club stories'); switchView('News'); title.current?.focus(); }}>Open social post</button>}
            </div>
          </article> : <>
            <h3 className="gm-app-title">Email</h3>
            <p className="gm-phone-muted gm-phone-address">Club inbox{emailCount ? ` · ${emailCount} unread` : ''}</p>
            {mail.length ? <ul className="gm-phone-list gm-mail-list">{mail.map((message) => {
              const { name } = splitSender(message.sender);
              const isNew = unreadIds(message).length > 0;
              return <li key={message.id}><button type="button" className={isNew ? 'is-unread' : undefined}
                aria-label={`${isNew ? 'Unread. ' : ''}${message.subject}, from ${name}, ${message.date}`} onClick={() => readEmail(message)}>
                <span className="gm-unread-dot" aria-hidden="true" />
                <span className="gm-phone-avatar gm-initials" aria-hidden="true">{initials(name)}</span>
                <span className="gm-row-main" aria-hidden="true">
                  <span className="gm-row-top"><strong>{name}</strong><time>{shortStamp(message.date)}</time></span>
                  <span className="gm-mail-subject">{message.subject}</span>
                  <span className="gm-row-preview">{message.tradeLink ? 'Trade correspondence: open to see the full conversation.' : message.body}</span>
                </span>
              </button></li>;
            })}</ul> : <>
              <p className="gm-phone-muted">No personal emails yet. Club reports, results and table updates are in the Inbox.</p>
              {onOpenInbox && <button type="button" className="gm-media-verify" onClick={closeThen(onOpenInbox)}>Open Inbox</button>}
            </>}
          </> : currentPerson ? <section className="gm-thread" aria-label={`Conversation with ${currentPerson.name}`}>
            <div className="gm-thread-head">
              <PhoneBack label="Texts" back={() => { setChatId(null); setTypingId(null); title.current?.focus(); }} />
              <div className="gm-thread-person">
                <PhoneAvatar person={currentPerson} team={team} />
                <h3 ref={heading} tabIndex={-1}>{currentPerson.name}</h3>
                <small>{currentPerson.role}</small>
              </div>
              <button type="button" className="gm-phone-icon-command gm-thread-info" onClick={() => openContact(currentPerson.id)}
                aria-label={`View contact: ${currentPerson.name}`}><ContactRound size={15} aria-hidden="true" /></button>
            </div>
            {protectedChat?<p className="gm-phone-muted">{YOUTH_CONTACT_NOTICE}</p>:thread.length === 0 && <p className="gm-phone-muted gm-thread-empty">No messages yet. Start a conversation below.</p>}
            {onContact&&!protectedChat&&people.some(p=>p.id===currentPerson.id)&&<div className="gm-reply-options" role="group" aria-label="Start conversation">
              {(Object.keys(contactTopics) as ContactTopic[]).map(topic=><button type="button" key={topic} disabled={!gmContactAvailable(history,team.id,clock,currentPerson.id)} onClick={()=>{onContact(currentPerson.id,topic);requestAnimationFrame(()=>chatEnd.current?.scrollIntoView({block:'nearest'}));}}>{contactTopics[topic]}</button>)}
            </div>}
            {thread.map((message, index) => {
              if(message.outboundText)return <section key={message.id} className="gm-chat-group" aria-label={message.subject}><p className="gm-chat-date">{message.date}</p><p className="gm-chat-bubble outbound">{message.outboundText}</p>{message.awaitingOutbound?<p className="gm-chat-meta">Awaiting reply</p>:<p className="gm-chat-bubble inbound">{message.body}</p>}</section>;
              const reply = replyFor(message);
              const state = reply ? replyState(reply, clock) : null;
              const typingHere = typingId === message.id || typingId === followUpId(message.id);
              const later = thread.slice(index + 1).some((m) => typingId === m.id || typingId === followUpId(m.id));
              if (later && typingId) return <ThreadGroup key={message.id} message={message} reply={reply} state={state} />;
              return <section className="gm-chat-group" aria-label={message.subject} key={message.id}>
                <p className="gm-chat-date">{message.date}</p>
                {typingId === message.id ? <TypingBubble name={message.sender} /> : <>
                  <p className="gm-chat-bubble inbound"><span className="gm-sr-only">{message.sender}: </span>{message.body}</p>
                  {reply ? <>
                    <p className="gm-chat-bubble outbound"><span className="gm-sr-only">You: </span>{reply.sentText ?? message.options?.[reply.choice]
                      ?? (reply.choice === 'support' ? 'Supportive reply sent' : 'Firm reply sent')}</p>
                    <p className="gm-chat-meta">{state === 'arrived' ? 'Read' : 'Delivered'}</p>
                    {state === 'waiting' && <div className="gm-chat-wait" role="status">
                      <span className="gm-chat-bubble inbound gm-chat-dots" aria-hidden="true"><i /><i /><i /></span>
                      <span>Awaiting reply · Advance a day</span>
                    </div>}
                    {state === 'arrived' && (typingHere
                      ? <TypingBubble name={message.sender} />
                      : <p className="gm-chat-bubble inbound"><span className="gm-sr-only">{message.sender}: </span>{reply.followUp?.body}</p>)}
                  </> : message.interviewTrust !== undefined
                    ? <p className="gm-chat-meta">{message.subject} · Trust {signed(message.interviewTrust)}</p>
                    : message.options && !message.archived ? <div className="gm-chat-choices gm-chat-compose" role="group" aria-label="Choose your reply">
                    <span>Reply to {message.sender.split(' ')[0]}</span>
                    {(Object.keys(message.options) as Reply[]).map((choice) => <button key={choice} type="button"
                      onClick={() => { onReply(message, choice); requestAnimationFrame(() => {
                        chatEnd.current?.focus({ preventScroll: true });
                        chatEnd.current?.scrollIntoView({ block: 'nearest' });
                      }); }}>
                      {message.options?.[choice]}
                    </button>)}
                  </div> : <p className="gm-chat-meta">Archived conversation</p>}
                </>}
              </section>;
            })}
            <span ref={chatEnd} tabIndex={-1} aria-label="End of conversation" />
          </section> : <>
            <h3 className="gm-app-title">Texts</h3>
            <div className="gm-text-filters gm-segmented" role="group" aria-label="Filter conversations">
              {filters.map(({ label, count }) => <button key={label} type="button" aria-pressed={textFilter === label}
                onClick={() => setTextFilter(label)}>{label} <span>{count}</span></button>)}
            </div>
            {shownTexts.length > 0 ? <ul className="gm-phone-list gm-text-list">{shownTexts.map(({ id, person, preview, unreadCount, needsReply, awaiting, stamp }) => (
              <li key={id}><button type="button" className={unreadCount ? 'is-unread' : undefined} onClick={() => selectChat(id)}
                aria-label={`${person.name}${unreadCount ? `, ${unreadCount} new` : ''}${needsReply ? ', reply needed' : awaiting ? ', awaiting reply' : ''}. ${preview}`}>
                <span className="gm-unread-dot" aria-hidden="true" />
                <PhoneAvatar person={person} team={team} />
                <span className="gm-row-main" aria-hidden="true">
                  <span className="gm-row-top"><strong>{person.name}</strong><time>{stamp}</time></span>
                  <span className="gm-row-preview">{preview}</span>
                  {(needsReply || awaiting) && <span className="gm-row-badges">
                    {needsReply ? <span className="gm-phone-pill gm-phone-pill-action">Reply needed</span>
                      : <span className="gm-phone-pill">Awaiting reply</span>}
                  </span>}
                </span>
              </button></li>
            ))}</ul> : <p className="gm-phone-muted" role="status">{textFilter === 'Unread' ? 'No unread texts.'
              : textFilter === 'Needs reply' ? 'No conversations need a reply.' : 'No texts yet. Browse Contacts to see who’s at the club.'}</p>}
          </>}
        </div>
        {view !== 'Home' && <nav className="gm-phone-dock" aria-label="Phone apps">
          {apps.map(({ name, Icon }) => <button key={name} type="button" aria-current={view === name ? 'page' : undefined}
            onClick={() => { if (name === 'Texts') setTextFilter('All'); switchView(name); }}>
            <span className="gm-dock-icon"><Icon size={19} aria-hidden="true" />{badge(name) > 0 && <b aria-hidden="true">{badge(name)}</b>}</span><span>{name}</span>
          </button>)}
        </nav>}
        <button type="button" className="gm-phone-home" aria-label="Home screen" onClick={() => { switchView('Home'); title.current?.focus(); }} />
      </div>
    </dialog>
  </div>;
}

/** A read-only render of an earlier group while a later reply is being "typed" in. */
function ThreadGroup({ message, reply, state }: { message: GMMessage; reply?: { sentText?: string; choice: Reply; followUp?: { body: string } }; state: string | null }) {
  return <section className="gm-chat-group" aria-label={message.subject}>
    <p className="gm-chat-date">{message.date}</p>
    <p className="gm-chat-bubble inbound"><span className="gm-sr-only">{message.sender}: </span>{message.body}</p>
    {reply && <p className="gm-chat-bubble outbound"><span className="gm-sr-only">You: </span>{reply.sentText ?? message.options?.[reply.choice]}</p>}
    {reply && state === 'arrived' && <p className="gm-chat-bubble inbound"><span className="gm-sr-only">{message.sender}: </span>{reply.followUp?.body}</p>}
  </section>;
}

function TypingBubble({ name }: { name: string }) {
  return <div className="gm-chat-typing" role="status">
    <span className="gm-chat-bubble inbound gm-chat-dots is-typing" aria-hidden="true"><i /><i /><i /></span>
    <span className="gm-sr-only">{name} is typing</span>
  </div>;
}

function MailHeader({ message }: { message: GMMessage }) {
  const { name, org } = splitSender(message.sender);
  return <div className="gm-mail-from">
    <span className="gm-phone-avatar gm-initials" aria-hidden="true">{initials(name)}</span>
    <span className="gm-row-main">
      <strong>{name}</strong>
      <small>{org ? `${org} · ` : ''}to you</small>
    </span>
    <time>{message.date}</time>
  </div>;
}

/** Plain emails read like correspondence: a greeting, the message, and the sender's sign-off. */
function MailText({ message }: { message: GMMessage }) {
  const { name, org } = splitSender(message.sender);
  const paragraphs = message.body.split(/\n+/).filter(Boolean);
  return <>
    <p>Hi,</p>
    {paragraphs.map((text, index) => <p key={index}>{text}</p>)}
    <p className="gm-mail-signoff">Best,<br /><strong>{name}</strong>{org && <><br /><span>{org}</span></>}</p>
  </>;
}

function ContactCard({ person, team, heading, hasThread, back, onMessage, onTalk,history,season,onYouthReview }: {
  person: Person; team: Team; heading: RefObject<HTMLHeadingElement | null>; hasThread: boolean; back: () => void; onMessage: () => void;
  onTalk?: () => void; history:CareerHistory; season:number;onYouthReview?:(topic:YouthReviewTopic)=>void;
}) {
  const { compact: formatMoney } = useCurrency();
  const player = person.player;
  const contract = player?.contract;
  const protectedPlayer=!!player&&!privatePlayerContactAllowed(player);
  const rows: [string, string][] = player ? [
    ['Age', Number.isInteger(player.age)?String(player.age):'Unverified'],
    ...(contract ? [['Contract', `${formatMoney(contract.annualWage)} a year · ${contract.yearsRemaining} ${contract.yearsRemaining === 1 ? 'year' : 'years'} left`] as [string, string]] : []),
  ] : [['Role', person.role]];
  return <article className="gm-contact-card" aria-labelledby="gm-contact-name">
    <PhoneBack label="Contacts" back={back} />
    <div className="gm-contact-hero">
      <PhoneAvatar person={person} team={team} large={!protectedPlayer} />
      <h3 ref={heading} tabIndex={-1} id="gm-contact-name">{person.name}</h3>
      <small>{player ? `${player.position} · ${team.name}${protectedPlayer?' · Age '+(Number.isInteger(player.age)?player.age:'unverified'):''}` : `${person.role} · ${team.name}`}</small>
    </div>
    {protectedPlayer?<YouthReviewActions history={history} playerId={person.id} clubId={team.id} season={season} onReview={onYouthReview}/>:<div className="gm-contact-actions">
      <button type="button" onClick={onMessage}><MessageSquareText size={17} aria-hidden="true" /><span>View conversation</span></button>
      {onTalk && <button type="button" onClick={onTalk}><Users size={17} aria-hidden="true" /><span>One-to-one</span></button>}
    </div>}
    {!protectedPlayer&&!hasThread && <p className="gm-phone-muted gm-contact-note">No messages yet. Open the conversation to send a message.</p>}
    {!protectedPlayer&&<dl className="gm-contact-details">
      {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
  </article>;
}

function PhoneAvatar({ person, team, large }: { person: Person; team: Team; large?: boolean }) {
  return <span className={`gm-phone-avatar${large ? ' gm-avatar-large' : ''}`} aria-hidden="true">
    {person.player ? <PlayerPortrait player={person.player} team={team} compact decorative />
      : person.member ? <StaffPortrait member={person.member} team={team} />
      : initials(person.name)}
  </span>;
}
function PhoneBack({ label, back }: { label: string; back: () => void }) {
  return <button type="button" className="gm-phone-back" onClick={back}><ArrowLeft size={15} aria-hidden="true" />{label}</button>;
}
