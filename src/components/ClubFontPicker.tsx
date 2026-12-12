import { Check, ChevronDown } from 'lucide-react';
import { useId, useRef } from 'react';
import { clubFontChoices, clubHeadlines, clubThemeProperties, clubTypeface, clubTypefaceProperties, type ClubFont } from '../game/clubTheme';
import type { KitTeam } from '../game/clubVisuals';
import { ClubWordmark } from './ClubWordmark';
import '../styles/club-font-picker.css';

export function ClubFontPicker({ team, value, jerseyText, onChange }: {
  team: KitTeam;
  value?: ClubFont;
  jerseyText?: string;
  onChange: (value?: ClubFont) => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const isJersey = jerseyText !== undefined;
  const inherited = clubTypeface(team.id, isJersey ? team.brand : undefined);
  const selected = value && Object.hasOwn(clubHeadlines, value) ? value : undefined;
  const face = selected ? clubHeadlines[selected] : inherited;
  const label = isJersey ? 'Wordmark font' : 'Club font';
  const useDefault = isJersey ? 'Use club font' : 'Use club default';

  function select(font?: ClubFont) {
    onChange(font);
    dialog.current?.close();
  }

  return <div className="club-font-field">
    <span id={id + '-label'}>{label}</span>
    <button type="button" className="club-font-trigger" aria-haspopup="dialog"
      aria-labelledby={id + '-label'} aria-describedby={id + '-current'}
      onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        dialog.current?.showModal();
        dialog.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
      }}>
      <span id={id + '-current'}>{face.family}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
    <dialog ref={dialog} className="club-type-dialog" aria-labelledby={id + '-title'} style={clubThemeProperties(team)}>
      <header>
        <h2 id={id + '-title'}>{isJersey ? 'Jersey fonts' : 'Club fonts'}</h2>
        <button type="button" className="club-type-close" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      <div className="club-type-options">
        <button type="button" className="club-type-inherit" aria-label={useDefault}
          aria-pressed={!selected} onClick={() => select()}>
          <strong>{useDefault}</strong><span>{inherited.family}</span>
          {!selected && <Check size={17} aria-hidden="true" />}
        </button>
        <div className="club-type-grid">
          {clubFontChoices.map(({ value: choice, family }) => <button key={choice} type="button"
            className="club-type-card" aria-label={family} aria-pressed={selected === choice}
            style={clubTypefaceProperties(clubHeadlines[choice])} onClick={() => select(choice)}>
            <span className="club-type-sample" aria-hidden="true">
              {isJersey ? jerseyText.toUpperCase() : <ClubWordmark team={team} />}
            </span>
            <span className="club-type-caption">{family}{selected === choice && <Check size={15} aria-hidden="true" />}</span>
          </button>)}
        </div>
      </div>
    </dialog>
  </div>;
}
