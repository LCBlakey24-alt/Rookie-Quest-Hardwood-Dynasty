import { useState } from 'react';
import { tradeClockLabel, tradeOutcomeLabel, type TradeActionKind, type TradeConversation } from '../game/tradeConversation';

const standingLabel = { fact: 'Record', decision: 'Decision', claim: 'Unverified claim', opinion: 'Scouting opinion', assessment: 'Medical assessment' } as const;

export function TradeConversationView({ conversation, onAction, showActions = true, variant = 'record' }: {
  conversation: TradeConversation;
  onAction?: (kind: TradeActionKind, offerNumber: number) => void;
  showActions?: boolean;
  /** 'email' shows the thread as the email chain it is; 'record' is the compact Trade Centre log. */
  variant?: 'record' | 'email';
}) {
  // A click is only sent once per offer state, so a double click cannot submit the same step twice.
  const [sent, setSent] = useState<string | null>(null);
  const stateKey = `${conversation.offerNumber}:${conversation.status}:${conversation.entries.length}`;
  const pending = sent === stateKey;
  const actions = showActions && onAction ? conversation.actions : [];
  return (
    <section className="trade-conversation" aria-label={`Trade conversation: ${conversation.title}`}>
      <div className="trade-conversation-head">
        <strong>{conversation.title}</strong>
        <span className="chip">Offer {conversation.offerNumber} · {tradeOutcomeLabel[conversation.status]}</span>
      </div>
      {variant === 'email' ? <ol className="trade-thread trade-mail-chain">
        {conversation.entries.map((entry) => (
          <li key={entry.id} className={`trade-mail trade-entry-${entry.standing}${entry.outOfDate ? ' trade-entry-stale' : ''}`}
            aria-label={`${entry.author === 'You' ? 'You' : entry.author}${entry.when ? `, ${entry.when}` : ''}`}>
            <header className="trade-mail-head">
              <span><strong>{entry.author === 'You' ? 'You' : entry.author}</strong>{entry.role !== 'You' && <> · {entry.role}</>}</span>
              {entry.when && <time>{entry.when}</time>}
              <small>To: {entry.email.to}</small>
              <span className="trade-entry-standing">{standingLabel[entry.standing]}{entry.outOfDate && <span className="trade-entry-flag"> · Out of date</span>}</span>
            </header>
            <p>{entry.email.greeting}</p>
            <p>{entry.email.body}</p>
            <p className="trade-mail-signoff">{entry.email.signoff.map((line, index) => <span key={index}>{line}</span>)}</p>
          </li>
        ))}
      </ol> : <ol className="trade-thread">
        {conversation.entries.map((entry) => (
          <li key={entry.id} className={`trade-entry trade-entry-${entry.standing}${entry.outOfDate ? ' trade-entry-stale' : ''}`}>
            <p className="trade-entry-meta">
              <strong>{entry.author}</strong> · {entry.role} · <span className="trade-entry-standing">{standingLabel[entry.standing]}</span>
              {entry.outOfDate && <span className="trade-entry-flag"> · Out of date</span>}
              {entry.when && <><br /><small>{entry.when}</small></>}
            </p>
            <p>{entry.text}</p>
          </li>
        ))}
      </ol>}
      {actions.length > 0 && <div className="trade-conversation-actions" role="group" aria-label="Next steps for this offer">
        {variant === 'email' && <p className="trade-reply-heading">Reply or next step</p>}
        {actions.map((action) => (
          <div key={action.kind} className="trade-action">
            <button type="button" className={action.kind === 'confirm' ? 'primary-action' : 'secondary-action'}
              disabled={!action.enabled || (pending && action.kind !== 'review')}
              onClick={() => {
                if (action.kind !== 'review') setSent(stateKey);
                onAction?.(action.kind, conversation.offerNumber);
              }}>{action.label}</button>
            {variant === 'email' && action.draft && <small className="trade-reply-draft">Sends: “{action.draft}”</small>}
            {action.reason && <small className="muted">{action.reason}</small>}
          </div>
        ))}
      </div>}
      {conversation.earlier.length > 0 && <details className="trade-earlier">
        <summary>Earlier offers ({conversation.earlier.length}) · read only</summary>
        <ul>{conversation.earlier.map((past) => (
          <li key={past.number}>
            Offer {past.number} · {tradeClockLabel(past.sent)}: {past.outgoingName} for {past.incomingName} ({past.rivalName}) ·{' '}
            {tradeOutcomeLabel[past.outcome]} · replaced by offer {past.replacedBy}
          </li>
        ))}</ul>
      </details>}
    </section>
  );
}
