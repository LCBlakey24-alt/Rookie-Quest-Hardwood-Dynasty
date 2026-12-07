import { useState } from 'react';
import { ClubWordmark } from './ClubWordmark';
import { ClubKits } from './ClubKits';
import { clubFontChoices, clubTheme, clubThemeProperties, contrast, normalizeClubBrand, type ClubBrand, type ClubFont } from '../game/clubTheme';
import { clubStrip, kitPatterns, kitSides, normalizeClubKit, type KitSide, type StripDesign, type ClubKit, type KitPattern, type KitTeam } from '../game/clubVisuals';

type Team = KitTeam & { kit: ClubKit; brand: ClubBrand };
type ColourKey = 'primaryColor' | 'secondaryColor' | 'tertiaryColor';
const patterns = (Object.entries(kitPatterns) as [KitPattern, string][]);

function Colour({ label, value, change }: { label: string; value: string; change: (value: string) => void }) {
  return <label className="club-editor-colour"><span>{label}</span><input type="color" value={value} onChange={(e) => change(e.target.value)} /><code aria-hidden="true">{value.toUpperCase()}</code></label>;
}

export function ClubBrandEditor({ team, onColour, onBrand, onKit }: {
  team: Team; onColour: (key: ColourKey, value: string) => void;
  onBrand: (brand: ClubBrand) => void; onKit: (kit: ClubKit) => void;
}) {
  const t = clubTheme(team);
  const brand = normalizeClubBrand(team.brand, team);
  return <>
    <fieldset className="custom-kit-editor">
      <legend>Club colours &amp; identity</legend>
      <div className="club-editor-controls">
        <Colour label="Base background" value={brand.base} change={(base) => onBrand({ ...brand, base })} />
        <Colour label="Primary • key actions" value={team.primaryColor} change={(value) => onColour('primaryColor', value)} />
        <Colour label="Secondary • supporting accents" value={team.secondaryColor} change={(value) => onColour('secondaryColor', value)} />
        <Colour label="Trim • small details" value={team.tertiaryColor ?? '#f3f5f7'} change={(value) => onColour('tertiaryColor', value)} />
        <label>Club font <select value={brand.font ?? ''} onChange={(e) => onBrand({ ...brand, font: (e.target.value || undefined) as ClubFont | undefined })}>
          <option value="">Use club default</option>
          {clubFontChoices.map(({ value, family }) => <option key={value} value={value}>{family}</option>)}
        </select></label>
      </div>
      <section className="club-branded gm-palette-preview" style={clubThemeProperties(team)} aria-label="GM palette preview">
        <div className="hero-card"><div><p className="eyebrow club-eyebrow">GM preview</p>
          <h3 className="club-identity-heading"><ClubWordmark team={team} /></h3></div></div>
        <div className="gm-palette-preview-body" data-club-surface="panel">
          <span className="nav-item active">Dashboard</span>
          <span className="primary-action">Match day</span>
        </div>
      </section>
      {(t.baseAdjusted || t.accentAdjusted) && <p className="muted" role="status">
        {t.baseAdjusted ? 'GM background darkened for readability. ' : ''}
        {t.accentAdjusted ? 'GM accent lightened for readability.' : ''}
      </p>}
    </fieldset>
    <ClubKitEditor team={team} onChange={onKit} />
  </>;
}

export function ClubKitEditor({ team, onChange }: { team: KitTeam; onChange: (kit: ClubKit) => void }) {
  const [side, setSide] = useState<KitSide>('home');
  const kit = team.kit ?? normalizeClubKit(undefined, team.id, team.primaryColor);
  const picked = kit.strips?.[side] ?? {};
  const strip = clubStrip(team, side);
  const update = (partial: Partial<StripDesign>) => onChange({
    ...kit, strips: { ...kit.strips, [side]: { ...picked, ...partial } },
  });
  const savedOutline = picked.outline === undefined ? kit.outline : picked.outline;
  return <fieldset className="custom-kit-editor">
    <legend>Kit design</legend>
    <div className="club-editor-controls">
      <label>Strip <select value={side} onChange={e => setSide(e.target.value as KitSide)}>
        {kitSides.map(s => <option value={s} key={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
      </select></label>
      <Colour label="Shirt & shorts colour" value={strip.body} change={base => update({ base })} />
      <Colour label="Kit trim" value={strip.trim} change={trim => update({ trim })} />
      <label>Kit pattern <select value={strip.pattern} onChange={e => update({ pattern: e.target.value as KitPattern })}>
        {patterns.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Chest text <input maxLength={18} value={picked.wordmark ?? strip.wordmark}
        onChange={e => update({ wordmark: e.target.value })} /></label>
      <label>Wordmark font <select value={picked.font ?? ''} onChange={e => update({ font: (e.target.value || undefined) as ClubFont | undefined })}>
        <option value="">Club typeface</option>
        {clubFontChoices.map(({ value, family }) => <option key={value} value={value}>{family}</option>)}
      </select></label>
      <Colour label="Number colour" value={strip.number} change={number => update({ number })} />
      {(picked.number ?? (side === 'home' ? kit.homeNumber : side === 'away' ? kit.awayNumber : undefined)) &&
        picked.number !== 'auto' && <button type="button" className="option-button" onClick={() => update({ number: 'auto' })}>Auto number colour</button>}
      <label>Number outline <select value={savedOutline === null ? 'none' : savedOutline && savedOutline !== 'auto' ? 'custom' : 'auto'} onChange={e =>
        update({ outline: e.target.value === 'none' ? null : e.target.value === 'custom' ? strip.text : 'auto' })}>
        <option value="auto">Match shirt</option><option value="none">None</option><option value="custom">Custom colour</option>
      </select></label>
      {savedOutline && savedOutline !== 'auto' && <Colour label="Number outline colour" value={savedOutline} change={outline => update({ outline })} />}
    </div>
    {strip.lowContrast && <p className="muted" role="status">The number may be hard to read against this shirt.</p>}
    {contrast(clubStrip(team, 'home').body, clubStrip(team, 'away').body) < 3 &&
      <p className="muted" role="status">Home and away have similar colours.</p>}
    <ClubKits team={team} />
  </fieldset>;
}

export function ManagedKits({ team, confirmedKit, onSave }: {
  team: KitTeam; confirmedKit?: ClubKit; onSave: (kit: ClubKit) => void;
}) {
  const [submitted, setSubmitted] = useState<ClubKit | null>(null);
  const [draft, setDraft] = useState<ClubKit | null>(null);
  const [editing, setEditing] = useState(false);
  return <details className="panel club-kit-preview">
    <summary>Club kits</summary>
    {editing ? <>
      <ClubKitEditor team={{ ...team, kit: draft ?? team.kit }} onChange={setDraft} />
      <button type="button" className="primary-action" onClick={() => {
        if (draft) {
          const kit = normalizeClubKit(draft, team.id, team.primaryColor);
          setSubmitted(kit);
          onSave(kit);
        }
        setEditing(false); setDraft(null);
      }}>Save kits</button>
      <button type="button" className="option-button" onClick={() => { setEditing(false); setDraft(null); }}>Cancel</button>
    </> : <>
      <ClubKits team={team} />
      <button type="button" className="option-button" onClick={() => { setSubmitted(null); setEditing(true); }}>Edit kits</button>
      {submitted && submitted === confirmedKit && <span role="status">Kits saved.</span>}
    </>}
  </details>;
}
