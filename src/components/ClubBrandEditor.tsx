import { sponsorFor, sponsors, type SponsorId } from '../data/sponsors';
import { leagueForClub } from '../data/competitions';
import { kitSpots } from '../game/kitPlacement';
import { useHeld } from './partnerDeals';
import { useState } from 'react';
import { TeamLogo } from './TeamLogo';
import { ClubWordmark } from './ClubWordmark';
import { ClubFontPicker } from './ClubFontPicker';
import { ClubKits } from './ClubKits';
import { ClubSchemePicker } from './ClubSchemePicker';
import { clubTheme, clubThemeProperties, normalizeClubBrand, type ClubBrand } from '../game/clubTheme';
import { shirtContrast } from '../game/fixtureUniforms';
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
      <div className="club-identity-workspace">
        <div className="club-identity-options">
          <ClubSchemePicker colours={{ base: brand.base, primaryColor: team.primaryColor, secondaryColor: team.secondaryColor, tertiaryColor: team.tertiaryColor ?? '#f3f5f7' }}
            apply={colours => {
              onBrand({ ...brand, base: colours.base });
              onColour('primaryColor', colours.primaryColor);
              onColour('secondaryColor', colours.secondaryColor);
              onColour('tertiaryColor', colours.tertiaryColor);
            }} />
          <div className="club-editor-controls">
            <Colour label="Base background" value={brand.base} change={(base) => onBrand({ ...brand, base })} />
            <Colour label="Primary • key actions" value={team.primaryColor} change={(value) => onColour('primaryColor', value)} />
            <Colour label="Secondary • supporting accents" value={team.secondaryColor} change={(value) => onColour('secondaryColor', value)} />
            <Colour label="Trim • small details" value={team.tertiaryColor ?? '#f3f5f7'} change={(value) => onColour('tertiaryColor', value)} />
            <ClubFontPicker team={team} value={brand.font} onChange={font => onBrand({ ...brand, font })} />
          </div>
        </div>
        <section className="club-branded gm-palette-preview" style={clubThemeProperties(team)} aria-label="GM palette preview">
          <p className="club-preview-caption">Front office preview</p>
          <div className="hero-card">
            <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl} size={56} decorative />
            <h3 className="club-identity-heading"><ClubWordmark team={team} /></h3>
          </div>
          <div className="gm-palette-preview-body" data-club-surface="panel">
            <span className="nav-item active">Dashboard</span>
            <span className="primary-action">Match day</span>
          </div>
          {(t.baseAdjusted || t.accentAdjusted) && <p className="muted" role="status">
            {t.baseAdjusted && 'The page background uses a darker shade for readability. '}
            {t.accentAdjusted && 'Menus use a lighter primary colour for readability.'}
          </p>}
        </section>
      </div>
    </fieldset>
    <ClubKitEditor team={team} onChange={onKit} />
  </>;
}

export function ClubKitEditor({ team, onChange }: { team: KitTeam; onChange: (kit: ClubKit) => void }) {
  const [side, setSide] = useState<KitSide>('home');
  const kit = team.kit ?? normalizeClubKit(undefined, team.id, team.primaryColor);
  const [pickedPlayer,setPickedPlayer] = useState('');
  const playerId = team.roster?.find(p => p.id === pickedPlayer)?.id ?? team.roster?.[0]?.id;
  const picked = kit.strips?.[side] ?? {};
  const strip = clubStrip(team, side);
  const held = useHeld(team.id), signed = held[kitSpots(leagueForClub(team.id))[0]];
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
      {playerId && <>
        <label>Player for numbering <select value={playerId} onChange={e => setPickedPlayer(e.target.value)}>
          {team.roster?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
        <label>Jersey number <input inputMode="numeric" maxLength={2} placeholder="Preview default"
          value={kit.squadNumbers?.[playerId] ?? ''} onChange={e => {
            const value=e.target.value;
            if (!/^\d{0,2}$/.test(value)) return;
            const squadNumbers={...kit.squadNumbers};
            if(value) squadNumbers[playerId]=value; else delete squadNumbers[playerId];
            onChange({...kit,squadNumbers});
          }}/></label>
      </>}
      {signed ? <p>Kit sponsor: <strong>{sponsorFor(team.id, signed).name}</strong>, under contract. You can end the deal in Board &amp; Finance.</p> : <label>Kit partner <select value={kit.sponsor ?? ''} onChange={e => onChange({...kit, sponsor:(e.target.value || undefined) as SponsorId | 'none' | undefined})}>
        <option value="">Club partner</option><option value="none">No sponsor</option>
        {sponsors.map(([id,name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>}
      <label>Manufacturer mark <select value={kit.maker ?? 'rookie'} onChange={e => onChange({...kit, maker:e.target.value as ClubKit['maker']})}>
        <option value="rookie">Rookie Quest</option><option value="none">Unbranded</option>
      </select></label>
      <label>Chest text <input maxLength={18} value={picked.wordmark ?? strip.wordmark}
        onChange={e => update({ wordmark: e.target.value })} /></label>
      <ClubFontPicker team={team} value={picked.font} jerseyText={strip.wordmark} onChange={font => update({ font })} />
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
    {shirtContrast(team, 'home', team, 'away') < 3 &&
      <p className="muted" role="status">Home and away have similar colours.</p>}
    <ClubKits team={team} selection={playerId ? { id: playerId, onChange: setPickedPlayer } : undefined} />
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
      <button type="button" className="option-button" onClick={() => {
        const current = draft ?? team.kit;
        setDraft({
          ...normalizeClubKit(undefined, team.id, team.primaryColor),
          squadNumbers: current?.squadNumbers, sponsor: current?.sponsor, maker: current?.maker,
        });
      }}>Restore club designs</button>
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
