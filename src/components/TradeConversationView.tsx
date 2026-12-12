import { useState } from 'react';
import { tradeClockLabel, tradeOutcomeLabel, type TradeActionKind, type TradeConversation } from '../game/tradeConversation';

const standingLabel = { fact: 'Record', decision: 'Decision', claim: 'Unverified claim', opinion: 'Scouting opinion', assessment: 'Medical assessment' } as const;

export function TradeConversationView({ conversation, onAction, showActions = true }: {
  conversation: TradeConversation;
  onAction?: (kind: TradeActionKind, offerNumber: number) => void;
  showActions?: boolean;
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
      <ol className="trade-thread">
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
      </ol>
      {actions.length > 0 && <div className="trade-conversation-actions" role="group" aria-label="Next steps for this offer">
        {actions.map((action) => (
          <div key={action.kind} className="trade-action">
            <button type="button" className={action.kind === 'confirm' ? 'primary-action' : 'secondary-action'}
              disabled={!action.enabled || (pending && action.kind !== 'review')}
              onClick={() => {
                if (action.kind !== 'review') setSent(stateKey);
                onAction?.(action.kind, conversation.offerNumber);
              }}>{action.label}</button>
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
