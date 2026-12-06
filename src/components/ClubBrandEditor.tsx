import { ClubKits } from './ClubKits';
import { clubFontChoices, clubTheme, clubThemeProperties, contrast, normalizeClubBrand, type ClubBrand, type ClubFont } from '../game/clubTheme';
import { clubStrip, kitPatterns, type ClubKit, type KitPattern, type KitTeam } from '../game/clubVisuals';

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
  const brand = normalizeClubBrand(team.brand);
  const home = clubStrip(team, 'home');
  const away = clubStrip(team, 'away');
  const kit = team.kit;
  const patchKit = (partial: Partial<ClubKit>) => onKit({ ...kit, ...partial });
  return <>
    <fieldset className="custom-kit-editor">
      <legend>Club colours &amp; identity</legend>
      <div className="club-editor-controls">
        <Colour label="Base background" value={brand.base} change={(base) => onBrand({ ...brand, base })} />
        <Colour label="Primary • home shirt & GM accent" value={team.primaryColor} change={(value) => onColour('primaryColor', value)} />
        <Colour label="Secondary • pattern" value={team.secondaryColor} change={(value) => onColour('secondaryColor', value)} />
        <Colour label="Tertiary • trim" value={team.tertiaryColor ?? '#f3f5f7'} change={(value) => onColour('tertiaryColor', value)} />
        <label>Club font <select value={brand.font ?? ''} onChange={(e) => onBrand({ ...brand, font: (e.target.value || undefined) as ClubFont | undefined })}>
          <option value="">Use league slot font</option>
          {clubFontChoices.map(({ value, family }) => <option key={value} value={value}>{family}</option>)}
        </select></label>
      </div>
      <section className="club-branded gm-palette-preview" style={clubThemeProperties(team)} aria-label="GM palette preview">
        <div className="hero-card"><div><p className="eyebrow club-eyebrow">GM preview</p>
          <h3 className="club-identity-heading">{team.name}</h3></div></div>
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
    <fieldset className="custom-kit-editor">
      <legend>Kit design</legend>
      <div className="club-editor-controls">
        <label>Home kit pattern <select value={kit.pattern} onChange={(e) => patchKit({ pattern: e.target.value as KitPattern })}>
          {patterns.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Away kit pattern <select value={kit.awayPattern ?? ''} onChange={(e) => patchKit({ awayPattern: (e.target.value || undefined) as KitPattern | undefined })}>
          <option value="">Match home pattern</option>
          {patterns.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <Colour label="Away kit colour" value={kit.away} change={(away) => patchKit({ away })} />
        <label>Home chest text <input maxLength={18} value={kit.homeText ?? ''} placeholder={team.shortName} onChange={(e) => patchKit({ homeText: e.target.value })} /></label>
        <label>Away chest text <input maxLength={18} value={kit.awayText ?? ''} placeholder={team.shortName} onChange={(e) => patchKit({ awayText: e.target.value })} /></label>
        <Colour label="Home number colour" value={kit.homeNumber ?? home.number} change={(homeNumber) => patchKit({ homeNumber })} />
        <Colour label="Away number colour" value={kit.awayNumber ?? away.number} change={(awayNumber) => patchKit({ awayNumber })} />
        {(kit.homeNumber || kit.awayNumber) && <button type="button" className="option-button" onClick={() => patchKit({ homeNumber: undefined, awayNumber: undefined })}>Auto number colours</button>}
        <label>Number outline <select value={kit.outline === null ? 'none' : kit.outline ? 'custom' : 'auto'} onChange={(e) => {
          patchKit({ outline: e.target.value === 'none' ? null : e.target.value === 'custom' ? home.body : undefined });
        }}><option value="auto">Auto</option><option value="none">None</option><option value="custom">Custom colour</option></select></label>
        {kit.outline && <Colour label="Number outline colour" value={kit.outline} change={(outline) => patchKit({ outline })} />}
      </div>
      {(home.numberAdjusted || away.numberAdjusted || home.outlineAdjusted || away.outlineAdjusted) &&
        <p className="muted" role="status">Low-contrast number colour or outline adjusted in the affected kit.</p>}
      {contrast(home.body, away.body) < 3 && <p className="muted" role="status">Home and away may be hard to tell apart. Try a lighter or darker away colour.</p>}
      <ClubKits team={team} />
    </fieldset>
  </>;
}
