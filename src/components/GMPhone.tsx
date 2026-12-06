import { useRef, useState } from 'react';
import { Mail, MessageSquareText } from 'lucide-react';
import { hasReadGMMessage, type Channel, type GMMessage, type Reply } from '../game/gmCommunications';
import type { CareerHistory } from '../types/careerSave';

const signed = (value: number) => value > 0 ? `+${value}` : String(value);
export function GMPhone({ messages, history, clubId, onRead, onReply }: {
  messages: GMMessage[]; history: CareerHistory; clubId: string; onRead: (id: string) => void; onReply: (message: GMMessage, choice: Reply) => void;
}) {
  const [channel, setChannel] = useState<Channel>('Email');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const readout = useRef<HTMLHeadingElement>(null);
  const unread = (kind: Channel) => messages.filter((m) => m.channel === kind && !hasReadGMMessage(history, m.id)).length;
  const rows = messages.filter((m) => m.channel === channel);
  const current = rows.find(({ id }) => id === selectedId);
  const reply = current ? history.gmCommunications?.replies?.[current.id] : undefined;
  const trust = current?.playerId ? history.gmCommunications?.trust?.[current.playerId] ?? 0 : 0;
  const controls = (['Email','Texts'] as const).map((kind) => ({
    kind, Icon: kind === 'Email' ? Mail : MessageSquareText, count: unread(kind),
  }));
  const open = (kind: Channel, button: HTMLButtonElement) => {
    trigger.current = button;
    setChannel(kind);
    setSelectedId(null);
    dialog.current?.showModal();
    title.current?.focus();
  };

  return <div className="gm-phone">
    <span className="gm-sr-only" role="status">GM phone: {unread('Email')} unread emails, {unread('Texts')} unread texts.</span>
    {controls.map(({ kind, Icon, count }) => <button type="button" className="gm-phone-quick" key={kind}
      aria-label={kind + (count ? `, ${count} unread` : '')} aria-haspopup="dialog"
      onClick={(event) => open(kind, event.currentTarget)}>
      <Icon size={17} aria-hidden="true" /><span>{kind}</span>{count > 0 && <strong aria-hidden="true">{count}</strong>}
    </button>)}
    <dialog aria-labelledby="gm-phone-title" className="gm-settings-dialog gm-phone-dialog" ref={dialog}
      onClose={() => trigger.current?.focus()}>
      <header className="gm-phone-heading">
        <h2 id="gm-phone-title" ref={title} tabIndex={-1}>GM phone</h2>
        <button type="button" className="option-button" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      <div className="option-row" aria-label="Message channels" role="group">
        {controls.map(({ kind, count }) => <button type="button" className="option-button" key={kind}
          aria-pressed={kind === channel} onClick={() => { setChannel(kind); setSelectedId(null); }}>
          {kind}{count ? ` (${count})` : ''}
        </button>)}
      </div>
      {channel === 'Email' && <p className="muted">gm@{clubId}.hardwood.invalid · In-game inbox</p>}
      {current ? <section className="gm-phone-thread" aria-label="Open message">
        <button className="option-button" onClick={() => { setSelectedId(null); title.current?.focus(); }}>Back to {channel.toLowerCase()}</button>
        <h3 tabIndex={-1} ref={readout}>{current.subject}</h3>
        <p className="muted">{current.sender} · {current.date}</p>
        <p>{current.body}</p>
        {current.options && (reply
          ? <div role="status"><p><strong>You replied:</strong> {current.options[reply.choice]}</p>
            <p>Trust {signed(reply.trustChange)} (now {signed(trust)}) · Player morale {signed(reply.moraleChange)}.</p></div>
          : <div className="gm-phone-replies" role="group" aria-label="Choose your reply">
            {(Object.keys(current.options) as Reply[]).map((choice) => <button key={choice} type="button" className="secondary-action"
              onClick={() => onReply(current, choice)}>{current.options?.[choice]}</button>)}
          </div>)}
      </section> : rows.length ? <ul className="gm-phone-list">{rows.map((message) => {
        const newMessage = !hasReadGMMessage(history, message.id);
        const needsReply = message.options && !history.gmCommunications?.replies?.[message.id];
        return <li key={message.id}><button type="button" onClick={() => {
          onRead(message.id); setSelectedId(message.id); requestAnimationFrame(() => readout.current?.focus());
        }}>
          <span>{message.sender} · {message.date}</span>
          <strong>{message.subject}</strong>
          <small>{[newMessage ? 'Unread' : '', needsReply ? 'Reply needed' : ''].filter(Boolean).join(' · ')}</small>
        </button></li>;
      })}</ul> : <p>No {channel.toLowerCase()} yet.</p>}
    </dialog>
  </div>;
}
