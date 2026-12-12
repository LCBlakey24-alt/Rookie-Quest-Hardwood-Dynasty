import { GMFanFeed } from './GMFanFeed';
import type { SimulatedGameResult } from '../game/simulateGame';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ContactRound, Mail, MessageSquareText, Newspaper, X } from 'lucide-react';
import { followUpId, hasReadGMMessage, replyState, type Channel, type GMClock, type GMMessage, type Reply } from '../game/gmCommunications';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import { visibleMediaCase, type MediaReply } from '../game/gmMedia';
import { GMNews, GMWorldNews } from './GMNews';
import { leagueForRules } from '../data/competitions';
import { worldNews } from '../game/worldNews';
import { PlayerPortrait } from './PlayerPortrait';
import { TradeConversationView } from './TradeConversationView';
import type { TradeActionKind, TradeConversation } from '../game/tradeConversation';

type Person = { id: string; name: string; role: string; player?: Player };
type PhoneView = Channel | 'Contacts' | 'News';
type TextFilter = 'All' | 'Unread' | 'Needs reply';
const signed = (value: number) => value > 0 ? `+${value}` : String(value);
const apps = [{ name: 'Email', Icon: Mail }, { name: 'Texts', Icon: MessageSquareText }, { name: 'Contacts', Icon: ContactRound }, { name: 'News', Icon: Newspaper }] as const;

export function GMPhone({ messages, history, team, games, staff, clock, dayLabel, onRead, onReply, onVerifyMedia, onMediaReply, onOpenTrade, onOpenContract, onOpenStaff, market, collegeSeed, worldProgress, onOpenRecruitment, onOpenCollege, tradeConversation, onTradeAction }: {
  messages: GMMessage[]; history: CareerHistory; team: Team; games: readonly SimulatedGameResult[]; staff: Person[]; clock: GMClock; dayLabel: string;
  onOpenTrade: () => void; onOpenContract: () => void; onOpenStaff: () => void;
  tradeConversation?: TradeConversation; onTradeAction?: (kind: TradeActionKind, offerNumber: number) => void;
  market?: readonly FreeAgentEntry[]; collegeSeed?: number; worldProgress?: number; onOpenRecruitment?: (name: string) => void;
  onOpenCollege?: () => void;
  onVerifyMedia: () => void; onMediaReply: (reply: MediaReply) => void;
  onRead: (ids: string[]) => void; onReply: (message: GMMessage, choice: Reply) => void;
}) {
  const [newsPane, setNewsPane] = useState<'Club stories' | 'Fan feed' | 'World news'>('Club stories');
  const [view, setView] = useState<PhoneView>('Email');
  const [emailId, setEmailId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [textFilter, setTextFilter] = useState<TextFilter>('All');
  const [contactFilter, setContactFilter] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const chatEnd = useRef<HTMLSpanElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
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
  useEffect(() => {
    // The GM is already reading this offer's thread, so its re-issued email is read too.
    if (!followedId) return;
    setEmailId(followedId);
    if (!hasReadGMMessage(history, followedId)) onRead([followedId]);
  }, [followedId, history, onRead]);
  const people: Person[] = [...team.roster.map((p) => ({ id: p.id, name: p.name, role: p.position, player: p })), ...staff]
    .sort((a, b) => a.name.localeCompare(b.name));
  const chats = new Map<string, GMMessage[]>();
  for (const message of messages) if (message.playerId && message.channel === 'Texts') {
    chats.set(message.playerId, [...(chats.get(message.playerId) ?? []), message]);
  }
  const personFor = (id: string) => people.find((p) => p.id === id) ?? {
    id, name: chats.get(id)?.[0]?.sender ?? 'Former club contact', role: 'Former club contact',
  };
  const currentPerson = chatId ? personFor(chatId) : undefined;
  const thread = chatId ? [...(chats.get(chatId) ?? [])].reverse() : [];
  const textRows = [...chats].map(([id, items]) => {
    const latest = items[0];
    const reply = replyFor(latest);
    const state = reply ? replyState(reply, clock) : null;
    const unreadCount = items.reduce((n, message) => n + unreadIds(message).length, 0);
    const needsReply = items.some((m) => m.options && !m.archived && !replyFor(m));
    const awaiting = items.some((m) => { const sent = replyFor(m); return sent && replyState(sent, clock) === 'waiting'; });
    const preview = state === 'arrived' ? reply?.followUp?.body ?? latest.subject : latest.subject;
    return { id, person: personFor(id), unreadCount, needsReply, awaiting, preview };
  }).sort((a, b) => Number(b.needsReply) - Number(a.needsReply) || Number(b.unreadCount > 0) - Number(a.unreadCount > 0));
  const actionCount = textRows.filter((row) => row.needsReply).length;
  const filters: { label: TextFilter; count: number }[] = [
    { label: 'All', count: textRows.length },
    { label: 'Unread', count: textRows.filter((row) => row.unreadCount > 0).length },
    { label: 'Needs reply', count: actionCount },
  ];
  const shownTexts = textRows.filter((row) => textFilter === 'All' || (textFilter === 'Unread' ? row.unreadCount > 0 : row.needsReply));
  const media = visibleMediaCase(history, clock);
  const total = unread('Email') + unread('Texts');
  const navKey = view === 'Texts' && chatId ? chatId : currentEmail?.id ?? view;
  const switchView = (next: PhoneView) => { setView(next); setEmailId(null); setChatId(null); };
  function selectChat(id: string) {
    onRead((chats.get(id) ?? []).flatMap(unreadIds));
    setChatId(id);
    setView('Texts');
    requestAnimationFrame(() => heading.current?.focus());
  }
  function readEmail(message: GMMessage) {
    onRead(unreadIds(message));
    setEmailId(message.id);
    requestAnimationFrame(() => heading.current?.focus());
  }
  function open(kind: Channel, button: HTMLButtonElement) {
    button.focus({ preventScroll: true });
    switchView(kind);
    setContactFilter('');
    setTextFilter(kind === 'Texts' && actionCount > 0 && !unread('Texts') ? 'Needs reply' : 'All');
    dialog.current?.showModal();
    title.current?.focus();
  }

  return <div className="gm-phone">
    <span className="gm-sr-only" role="status">GM phone: {unread('Email')} unread emails, {unread('Texts')} unread texts, {actionCount} conversations need a reply.</span>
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
    <dialog aria-labelledby="gm-phone-title" className="gm-phone-dialog" ref={dialog}>
      <div className="gm-phone-screen">
        <div className="gm-phone-status">
          <span>{dayLabel}</span><span className="gm-phone-camera" aria-hidden="true" />
          <span>{total ? `${total} new` : `Season ${clock.season}`}</span>
        </div>
        <header className="gm-phone-titlebar">
          <h2 ref={title} id="gm-phone-title" tabIndex={-1}>GM phone</h2>
          <button type="button" className="gm-phone-icon-command" aria-label="Close phone" onClick={() => dialog.current?.close()}>
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="gm-phone-body" key={navKey}>
          {view === 'News' ? <>
            <div className="gm-text-filters" role="group" aria-label="News sections">
              {(['Club stories', 'Fan feed', 'World news'] as const).map((pane) => <button key={pane} type="button"
                aria-pressed={newsPane === pane} onClick={() => setNewsPane(pane)}>{pane}</button>)}
            </div>
            {newsPane === 'World news' ? <GMWorldNews news={worldNews({ history, team, league: leagueForRules(history.competitionRulesId),
              season: clock.season, eligibleMarket: market, collegeSeed, worldSeed: history.talentSeed ?? collegeSeed, worldProgress })}
              onOpenRecruitment={onOpenRecruitment && ((name) => { dialog.current?.close(); onOpenRecruitment(name); })}
              onOpenCollege={onOpenCollege && (() => { dialog.current?.close(); onOpenCollege(); })} /> : newsPane === 'Fan feed'
              ? <GMFanFeed history={history} games={games} teamId={team.id} season={clock.season} />
              : <GMNews item={media} available={Boolean(media && team.roster.some(({ id }) => id === media.playerId))}
                onVerify={onVerifyMedia} onReply={onMediaReply} />}
          </> : view === 'Contacts' ? <>
            <h3>Contacts</h3>
            <label className="gm-sr-only" htmlFor="gm-contact-search">Find a contact</label>
            <input id="gm-contact-search" className="gm-contact-search" value={contactFilter}
              placeholder="Find a player or staff member" onChange={(event) => setContactFilter(event.target.value)} />
            <ul className="gm-phone-rows">
              {people.filter((p) => `${p.name} ${p.role}`.toLowerCase().includes(contactFilter.trim().toLowerCase())).map((person) => (
                <li key={person.id}><button type="button" onClick={() => selectChat(person.id)}>
                  <PhoneAvatar person={person} team={team} /><span><strong>{person.name}</strong><small>{person.role}</small></span>
                </button></li>
              ))}
            </ul>
          </> : view === 'Email' ? currentEmail ? <>
            <PhoneBack label="All emails" back={() => { setEmailId(null); title.current?.focus(); }} />
            <h3 ref={heading} tabIndex={-1}>{currentEmail.subject}</h3>
            <p className="gm-phone-muted">{currentEmail.sender}<br />{currentEmail.date}</p>
            {currentEmail.tradeLink && tradeConversation
              ? <TradeConversationView conversation={tradeConversation} onAction={onTradeAction && ((kind, number) => {
                  // Leaving the phone only for the steps that happen in the Trade Centre.
                  if (kind === 'review' || kind === 'load-counter') dialog.current?.close();
                  onTradeAction(kind, number);
                })} />
              : <p>{currentEmail.body}</p>}
            {currentEmail.staffLink && <button type="button" className="gm-media-verify"
              onClick={() => { dialog.current?.close(); onOpenStaff(); }}>Open Club Staff</button>}
            {currentEmail.contractLink && <button type="button" className="gm-media-verify"
              onClick={() => { dialog.current?.close(); onOpenContract(); }}>Open Contract Offers</button>}
            {currentEmail.tradeLink && !tradeConversation && <button type="button" className="gm-media-verify"
              onClick={() => { dialog.current?.close(); onOpenTrade(); }}>Open Trade Centre</button>}
            {currentEmail.mediaLink && <button type="button" className="gm-media-verify"
              onClick={() => { setNewsPane('Club stories'); switchView('News'); title.current?.focus(); }}>Open social post</button>}
          </> : <>
            <h3>Email</h3>
            <p className="gm-phone-muted gm-phone-address">gm@{team.id}.hardwood.invalid · In-game inbox</p>
            {mail.length ? <ul className="gm-phone-rows">{mail.map((message) =>
              <li key={message.id}><button type="button" onClick={() => readEmail(message)}>
                <span className="gm-phone-avatar"><Mail size={17} aria-hidden="true" /></span>
                <span><strong>{message.subject}</strong><small>{message.sender}</small></span>
                {unreadIds(message).length > 0 && <span className="gm-phone-pill">New</span>}
              </button></li>)}</ul> : <p className="gm-phone-muted">No emails yet.</p>}
          </> : currentPerson ? <>
            <PhoneBack label="All texts" back={() => { setChatId(null); title.current?.focus(); }} />
            <div className="gm-phone-chat-header">
              <PhoneAvatar person={currentPerson} team={team} />
              <div><h3 ref={heading} tabIndex={-1}>{currentPerson.name}</h3><small>{currentPerson.role}</small></div>
            </div>
            {thread.length === 0 && <p className="gm-phone-muted">No messages yet. This thread starts when a club event involves {currentPerson.name}.</p>}
            {thread.map((message) => {
              const reply = replyFor(message);
              const state = reply ? replyState(reply, clock) : null;
              return <section className="gm-chat-group" aria-label={message.subject} key={message.id}>
                <p className="gm-chat-date">{message.date}</p>
                <p className="gm-chat-bubble inbound"><span className="gm-sr-only">{message.sender}: </span>{message.body}</p>
                {reply ? <>
                  <p className="gm-chat-bubble outbound"><span className="gm-sr-only">You: </span>{reply.sentText ?? message.options?.[reply.choice]
                    ?? (reply.choice === 'support' ? 'Supportive reply sent' : 'Firm reply sent')}</p>
                  <p className="gm-chat-meta">Sent · Trust {signed(reply.trustChange)} · Morale {signed(reply.moraleChange)}</p>
                  {state === 'waiting' && <div className="gm-chat-wait" role="status">
                    <span className="gm-chat-bubble inbound gm-chat-dots" aria-hidden="true"><i /><i /><i /></span>
                    <span>Awaiting reply · Next simulated day</span>
                  </div>}
                  {state === 'arrived' && <p className="gm-chat-bubble inbound"><span className="gm-sr-only">{message.sender}: </span>{reply.followUp?.body}</p>}
                </> : message.options && !message.archived ? <div className="gm-chat-choices" role="group" aria-label="Choose your reply">
                  <span>Reply to {message.sender.split(' ')[0]}</span>
                  {(Object.keys(message.options) as Reply[]).map((choice) => <button key={choice} type="button"
                    onClick={() => { onReply(message, choice); requestAnimationFrame(() => {
                      chatEnd.current?.focus({ preventScroll: true });
                      chatEnd.current?.scrollIntoView({ block: 'nearest' });
                    }); }}>
                    {message.options?.[choice]}
                  </button>)}
                </div> : <p className="gm-chat-meta">Archived conversation</p>}
              </section>;
            })}
            <span ref={chatEnd} tabIndex={-1} aria-label="End of conversation" />
          </> : <>
            <h3>Texts</h3>
            <div className="gm-text-filters" role="group" aria-label="Filter conversations">
              {filters.map(({ label, count }) => <button key={label} type="button" aria-pressed={textFilter === label}
                onClick={() => setTextFilter(label)}>{label} <span>{count}</span></button>)}
            </div>
            {shownTexts.length > 0 ? <ul className="gm-phone-rows">{shownTexts.map(({ id, person, preview, unreadCount, needsReply, awaiting }) => (
              <li key={id}><button type="button" onClick={() => selectChat(id)}>
                <PhoneAvatar person={person} team={team} />
                <span><strong>{person.name}</strong><small>{preview}</small></span>
                <span className="gm-phone-row-badges">
                  {unreadCount > 0 && <span className="gm-phone-pill">{unreadCount} new</span>}
                  {needsReply ? <span className="gm-phone-pill gm-phone-pill-action">Reply needed</span>
                    : awaiting && <span className="gm-phone-pill">Awaiting reply</span>}
                </span>
              </button></li>
            ))}</ul> : <p className="gm-phone-muted" role="status">{textFilter === 'Unread' ? 'No unread texts.'
              : textFilter === 'Needs reply' ? 'No conversations need a reply.' : 'No texts yet. Browse Contacts to see who’s at the club.'}</p>}
          </>}
        </div>
        <nav className="gm-phone-dock" aria-label="Phone apps">
          {apps.map(({ name, Icon }) => <button key={name} type="button" aria-current={view === name ? 'page' : undefined}
            onClick={() => { if (name === 'Texts') setTextFilter('All'); switchView(name); }}>
            <Icon size={19} aria-hidden="true" /><span>{name}</span>
          </button>)}
        </nav>
        <div className="gm-phone-home" aria-hidden="true" />
      </div>
    </dialog>
  </div>;
}

function PhoneAvatar({ person, team }: { person: Person; team: Team }) {
  return <span className="gm-phone-avatar" aria-hidden="true">
    {person.player ? <PlayerPortrait player={person.player} team={team} compact decorative />
      : person.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('')}
  </span>;
}
function PhoneBack({ label, back }: { label: string; back: () => void }) {
  return <button type="button" className="gm-phone-back" onClick={back}><ArrowLeft size={15} aria-hidden="true" />{label}</button>;
}
