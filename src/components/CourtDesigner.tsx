import { Brush, RotateCcw } from 'lucide-react';
import { courtMotifs, motifKeys } from '../data/courtMotifs';
import { courtDesign, courtLevels, courtPartKeys, courtParts, courtSteps, figureLevel, motifName, type CourtChoice } from '../game/courtDesign';
import type { Team } from '../types/basketball';

const same = (a: CourtChoice, b: CourtChoice) => courtPartKeys.every(part => a[part] === b[part]) && a.motif === b.motif;

/** Choose how the club's court is painted from what its level has unlocked. The floor above shows each choice at once. */
export function CourtDesigner({ team, level, opened, saved, draft, locked, onDraft, onPaint }: {
  team: Team;
  /** The court level the hall shows, and whether the hall opened with it. */ level: number; opened: boolean;
  saved: CourtChoice; draft: CourtChoice; locked: boolean;
  onDraft: (choice: CourtChoice) => void; onPaint: (choice: CourtChoice) => void;
}) {
  const own = courtDesign(team, level), changed = !same(saved, draft), plain = same(draft, {});
  const next = courtSteps[level];
  function choose(part: keyof CourtChoice, value: string) {
    const rest = { ...draft };
    delete rest[part];
    onDraft(value ? { ...rest, [part]: value } as CourtChoice : rest);
  }
  return <section className="court-designer" aria-labelledby="court-designer-heading">
    <h3 id="court-designer-heading">Design your court</h3>
    <p>{opened ? `Your hall opened with a level ${level} court, so its designs are yours already.` : `Your court is level ${level} of ${courtLevels}.`}
      {next ? ` Level ${level + 1} unlocks: ${next.charAt(0).toLowerCase() + next.slice(1)}.` : ' Every design is unlocked.'}</p>
    <div className="court-designer-parts">
      {courtPartKeys.map(part => {
        const options = Object.entries(courtParts[part].options as Record<string, readonly [string, number]>);
        const opens = Math.min(...options.map(([, [, from]]) => from).filter(from => from > 1)), shut = opens > level;
        return <label key={part}>{courtParts[part].name}
          <select value={draft[part] ?? ''} disabled={locked || shut} onChange={event => choose(part, event.target.value)}>
            <option value="">{shut ? `Unlocks at level ${opens}` : `Club design · ${(courtParts[part].options as Record<string, readonly [string, number]>)[own[part]][0]}`}</option>
            {options.map(([key, [name, from]]) => <option key={key} value={key} disabled={from > level}>{name}{from > level ? ` · Level ${from}` : ''}</option>)}
          </select></label>;
      })}
      <label>Club figure
        <select value={draft.motif ?? ''} disabled={locked || level < figureLevel} onChange={event => choose('motif', event.target.value)}>
          <option value="">{level < figureLevel ? `Unlocks at level ${figureLevel}` : `Club design · ${motifName(own.motif)}`}</option>
          {motifKeys.map(key => <option key={key} value={key}>{courtMotifs[key].name}</option>)}
        </select></label>
    </div>
    <div className="court-designer-actions">
      <button type="button" className="primary-action" disabled={locked || !changed} onClick={() => onPaint(draft)}><Brush aria-hidden="true" /> {changed ? 'Paint the court' : 'Court painted'}</button>
      <button type="button" className="secondary-action" disabled={locked || plain} onClick={() => onDraft({})}><RotateCcw aria-hidden="true" /> Club design</button>
      <p role="status">{changed ? 'Not painted yet.' : 'Painting is free. Every home match shows it.'}</p>
    </div>
  </section>;
}
