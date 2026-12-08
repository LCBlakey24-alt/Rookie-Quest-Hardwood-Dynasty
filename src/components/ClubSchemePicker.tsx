import { useState } from 'react';
import { Check } from 'lucide-react';
import '../styles/club-schemes.css';

type SchemeColours = { base: string; primaryColor: string; secondaryColor: string; tertiaryColor: string };

const schemes = [
  { name: 'Harbour Blue', description: 'Navy base, sky blue primary, cobalt secondary, gold trim.',
    base: '#102339', primaryColor: '#52b9ed', secondaryColor: '#17457b', tertiaryColor: '#f5cc71' },
  { name: 'Court Plum', description: 'Dark plum base, rose primary, berry secondary, gold trim.',
    base: '#2a182d', primaryColor: '#e6a2cc', secondaryColor: '#762b61', tertiaryColor: '#f6d776' },
  { name: 'Forest Gold', description: 'Pine base, gold primary, jade secondary, ivory trim.',
    base: '#152c25', primaryColor: '#eab94c', secondaryColor: '#24715a', tertiaryColor: '#f1edcf' },
  { name: 'Red Brick', description: 'Maroon base, coral primary, brick red secondary, cream trim.',
    base: '#291b20', primaryColor: '#f27967', secondaryColor: '#8a343d', tertiaryColor: '#f8e2c4' },
  { name: 'Ice Blue', description: 'Slate base, ice blue primary, steel blue secondary, lilac trim.',
    base: '#1b2a36', primaryColor: '#b7ecf3', secondaryColor: '#416981', tertiaryColor: '#cda9ff' },
  { name: 'Midnight Copper', description: 'Midnight blue base, copper primary, indigo secondary, turquoise trim.',
    base: '#191d33', primaryColor: '#e79a66', secondaryColor: '#445182', tertiaryColor: '#71e2d1' },
] satisfies (SchemeColours & { name: string; description: string })[];

const slots = ['base', 'primaryColor', 'secondaryColor', 'tertiaryColor'] as const;

export function ClubSchemePicker({ colours, apply }: { colours: SchemeColours; apply: (value: SchemeColours) => void }) {
  const [previousCustom, setPreviousCustom] = useState<SchemeColours | null>(null);
  const active = schemes.find(scheme => slots.every(slot => scheme[slot] === colours[slot].toLowerCase()));
  const restored = previousCustom && slots.every(slot => previousCustom[slot] === colours[slot]);

  return <div className="club-scheme-picker">
    <div className="club-scheme-heading">
      <h3>Colour schemes</h3>
      <div className="club-scheme-tools">
        {!active && <span>Custom colours</span>}
        {previousCustom && <button type="button" className="club-scheme-restore" aria-disabled={Boolean(restored)}
          onClick={() => { if (!restored) apply(previousCustom); }}>Restore my colours</button>}
      </div>
    </div>
    <div className="club-scheme-choices" role="group" aria-label="Club colour schemes">
      {schemes.map(scheme => <button key={scheme.name} type="button" className="club-scheme-choice"
        aria-pressed={active === scheme} aria-description={scheme.description}
        onClick={() => {
          if (!active) setPreviousCustom(colours);
          apply(scheme);
        }}>
        <span className="club-scheme-name">{scheme.name}{active === scheme && <Check size={16} aria-hidden="true" />}</span>
        <span className="club-scheme-swatches" aria-hidden="true">{slots.map(slot =>
          <i key={slot} style={{ backgroundColor: scheme[slot] }} />)}</span>
      </button>)}
    </div>
  </div>;
}
