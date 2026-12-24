import { useState } from 'react';
import { useCurrency } from './useCurrency';

type Props = { label: string; value: number; minimum: number; maximum: number; step: number; onChange: (base: number) => void };

// The draft keeps partial/invalid keystrokes visible. Only valid base values
// can be submitted, and changing the currency re-renders the same offer.
export function WageInput({ label, value, minimum, maximum, step, onChange }: Props) {
  const { code, symbol, convert, fromInput, exact } = useCurrency();
  const [draft, setDraft] = useState({ code, text: '' });
  const invalid = Number.isNaN(value);
  const text = invalid ? (code === draft.code ? draft.text : '') : value ? convert(value) : '';
  const title = label + ' (' + symbol + ')';
  const increment = convert(step);
  const suggestion = Math.min(maximum, Math.max(minimum, Math.round(Number(text) / increment) * step));
  const needsAdjustment = text !== '' && (invalid || value < minimum || value > maximum || value % step !== 0);
  return <div className="wage-field">
    <label>{title} <input type="number" aria-label={title} min={convert(minimum)} max={convert(maximum)}
    step={increment} value={text} aria-invalid={needsAdjustment} onChange={event => {
      setDraft({ code, text: event.target.value });
      onChange(event.target.value === '' ? 0 : fromInput(event.target.valueAsNumber));
    }} /></label>
    {needsAdjustment && <button type="button" className="secondary-action" onClick={() => onChange(suggestion)}>
      Use {exact(suggestion)}
    </button>}
  </div>;
}
