import { ClubWordmark } from './ClubWordmark';
import { budgetMoney, openingClubBudget } from '../game/clubBudgets';
import { BSBL_RULES, type CompetitionRulesId } from '../game/competitionRules';
import { ClubBrandEditor } from './ClubBrandEditor';
import { clubThemeProperties, normalizeClubBrand, type ClubBrand } from '../game/clubTheme';
import { normalizeClubKit, type ClubKit } from '../game/clubVisuals';
import { prepareClubCrest } from '../game/clubCrestUpload';
import { suggestClub } from '../game/clubIdentity';
import { generateSeed } from '../game/rng';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TeamLogo } from './TeamLogo';
import { getTeamProfile } from '../data/teamProfiles';
import type { Team } from '../types/basketball';

type TeamSelectScreenProps = {
  selectedTeamId: string;
  teams: Team[];
  leagueName?: string;
  rules?: CompetitionRulesId;
  returnFocusClubId?: string | null;
  returnToCustom?: boolean;
  onSelectTeam: (teamId: string) => void;
  onCreateCustomTeam: (input: {
    baseTeamId: string;
    name: string;
    city: string;
    shortName: string;
    tier: 'Top' | 'Mid' | 'Bottom';
    primaryColor: string;
    secondaryColor: string;
    tertiaryColor: string;
    logoUrl?: string;
    miniLogoUrl?: string;
    kit: NonNullable<Team['kit']>;
    brand: NonNullable<Team['brand']>;
  }) => void;
};

export function TeamSelectScreen({ selectedTeamId, teams, leagueName = 'BSBL', rules = BSBL_RULES.id, onSelectTeam, onCreateCustomTeam, returnFocusClubId, returnToCustom }: TeamSelectScreenProps) {
  const [customTier, setCustomTier] = useState<'Top' | 'Mid' | 'Bottom'>('Mid');
  const [customName, setCustomName] = useState('');
  const [customCity, setCustomCity] = useState('');
  const [customShortName, setCustomShortName] = useState('');
  const [customPrimaryColor, setCustomPrimaryColor] = useState('#f97316');
  const [customSecondaryColor, setCustomSecondaryColor] = useState('#0b1020');
  const [customTertiaryColor, setCustomTertiaryColor] = useState('#38bdf8');
  const [customKit, setCustomKit] = useState<ClubKit>({ pattern: 'breakwater', away: '#f2f4f7' });
  const [customBrand, setCustomBrand] = useState<ClubBrand>(() => normalizeClubBrand());
  const [customLogoUrl, setCustomLogoUrl] = useState<string | undefined>(undefined);
  const [customMiniLogoUrl, setCustomMiniLogoUrl] = useState<string | undefined>(undefined);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preparingCrest, setPreparingCrest] = useState(false);
  const customOfferButton = useRef<HTMLButtonElement | null>(null);
  const clubButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  useLayoutEffect(() => {
    if (returnFocusClubId) (returnToCustom ? customOfferButton.current : clubButtons.current[returnFocusClubId])?.focus();
  }, [returnFocusClubId, returnToCustom]);

  const highestReputation = [...teams].sort((a, b) => b.reputation - a.reputation)[0];
  const mostHistoric = [...teams].sort((a, b) => b.championships - a.championships)[0];
  const bestRebuild = [...teams].sort((a, b) => a.reputation - b.reputation || a.championships - b.championships)[0];
  const selectedTeam = teams.find((team) => team.id === selectedTeamId) ?? teams[0];
  const trimmedName = customName.trim();
  const trimmedCity = customCity.trim();
  const sanitizedShortName = customShortName.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const isValidShortName = sanitizedShortName.length === 3;

  useEffect(() => {
    if (!selectedTeam) return;

    setCustomName(`${selectedTeam.city} Custom`);
    setCustomCity(selectedTeam.city);
    setCustomShortName(selectedTeam.shortName);
    setCustomPrimaryColor(selectedTeam.primaryColor);
    setCustomSecondaryColor(selectedTeam.secondaryColor);
    setCustomTertiaryColor(selectedTeam.tertiaryColor ?? '#38bdf8');
    const kit = normalizeClubKit(selectedTeam.kit, selectedTeam.id, selectedTeam.primaryColor);
    setCustomKit(kit);
    setCustomBrand(normalizeClubBrand(selectedTeam.brand, selectedTeam));
    setCustomLogoUrl(selectedTeam.logoUrl);
    setCustomMiniLogoUrl(selectedTeam.miniLogoUrl);
    setUploadError(null);
  }, [selectedTeam]);



  async function handleUpload(file: File | null, setter: (value: string | undefined) => void) {
    if (!file) return;
    setPreparingCrest(true);
    setUploadError(null);
    try {
      setter(await prepareClubCrest(file));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Logo upload failed.');
    } finally {
      setPreparingCrest(false);
    }
  }

  if (!selectedTeam || !highestReputation || !mostHistoric || !bestRebuild) {
    return (
      <section className="team-select-screen">
        <div className="screen-heading">
          <div>
            <p className="eyebrow">New Save Setup</p>
            <h3>No teams available</h3>
            <p className="muted">Team data could not be loaded.</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="team-select-screen">
      <div className="screen-heading">
        <div>
          <h2>Choose your {leagueName} team</h2>
        </div>
        <span className="chip">{teams.length} clubs</span>
      </div>

      <details className="club-comparison">
        <summary>Compare starting clubs</summary>
        <dl>
          <div><dt>Highest reputation</dt><dd>{highestReputation.name} · {highestReputation.reputation}</dd></div>
          <div><dt>Most titles</dt><dd>{mostHistoric.name} · {mostHistoric.championships}</dd></div>
          <div><dt>Lowest reputation</dt><dd>{bestRebuild.name} · {bestRebuild.reputation}</dd></div>
        </dl>
      </details>

      <section className="team-select-grid">
        {teams.map((team) => {
          const isSelected = selectedTeamId === team.id;
          const profile = getTeamProfile(team.id);
          const difficulty = getDifficultyLabel(team);
          const budget = openingClubBudget(team, rules);

          return (
            <article className={isSelected ? 'panel team-select-card selected' : 'panel team-select-card'} key={team.id} style={clubThemeProperties(team)}>
              <div className="team-select-card-header">
                <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl} size={76} className="team-select-logo" />
                <div>
                  <p className="eyebrow">{team.nation}</p>
                  <h3><ClubWordmark team={team} /></h3>
                  <span className="muted">{team.city} · Founded {team.foundedYear}</span>
                </div>
              </div>

              <p className="club-basketball-style">{team.playStyle} · {difficulty}</p>
              <dl className="club-job-facts">
                <div><dt>Annual player budget</dt><dd>{budgetMoney(budget.limit, rules !== BSBL_RULES.id)}</dd></div>
                <div><dt>Reputation</dt><dd>{team.reputation}</dd></div>
                <div><dt>Titles</dt><dd>{team.championships}</dd></div>
              </dl>
              <details className="club-background">
                <summary>Club background</summary>
                <p>{team.identity}</p><p>{team.legacyStory}</p>
                {profile && <div className="team-profile-mini">
                  <strong>{profile.arena}</strong><span>{profile.motto}</span><span>{profile.fanCulture}</span>
                  <span>Rivals · {profile.rivalries.join(' · ')}</span>
                </div>}
                {team.historicPlayers.length > 0 && <p>Club icons · {team.historicPlayers.join(' · ')}</p>}
              </details>

              <button className={isSelected ? 'primary-action' : 'secondary-action'}
                ref={(node) => { clubButtons.current[team.id] = node; }}
                data-club-offer aria-label={`View club offer: ${team.name}`} onClick={() => onSelectTeam(team.id)}>
                View club offer
              </button>
              {isSelected && (
                <details className="club-custom-setup" open={returnToCustom || undefined}>
                  <summary>Create a custom club</summary>
                  <div className="option-row" style={{ marginTop: '0.5rem', marginBottom: '0.75rem' }}>
                    {(['Top', 'Mid', 'Bottom'] as const).map((tier) => (
                      <button
                        className={customTier === tier ? 'option-button active' : 'option-button'}
                        key={tier}
                        onClick={() => setCustomTier(tier)}
                      >
                        Start {tier}
                      </button>
                    ))}
                  </div>
                  <div className="assistant-note" style={{ marginBottom: '0.75rem' }}>
                    <button className="secondary-action" disabled={preparingCrest} onClick={() => {
                      const club = suggestClub(generateSeed());
                      setCustomName(club.name);
                      setCustomCity(club.city);
                      setCustomShortName(club.shortName);
                      setCustomPrimaryColor(club.primaryColor);
                      setCustomSecondaryColor(club.secondaryColor);
                      setCustomTertiaryColor(club.tertiaryColor);
                      setCustomKit((kit) => ({ ...kit, away: normalizeClubKit(undefined, '', club.primaryColor).away }));
                      setCustomLogoUrl(undefined);
                      setCustomMiniLogoUrl(undefined);
                    }}>Generate Club Identity</button>
                    <p className="muted">The new club takes over this league slot and gets a simple initials crest unless you add your own logo.</p>
                    <div className="option-row" style={{ marginTop: '0.5rem' }}>
                      <input value={customName} onChange={(event) => setCustomName(event.target.value)} placeholder="Club name" />
                      <input value={customCity} onChange={(event) => setCustomCity(event.target.value)} placeholder="City" />
                      <input value={customShortName} onChange={(event) => setCustomShortName(event.target.value.toUpperCase().slice(0, 3))} placeholder="3-letter code" />
                    </div>
                    <ClubBrandEditor team={{ id: team.id, city: trimmedCity, name: trimmedName || 'Custom club', shortName: sanitizedShortName || team.shortName,
                      primaryColor: customPrimaryColor, secondaryColor: customSecondaryColor, tertiaryColor: customTertiaryColor,
                      kit: customKit, brand: customBrand }}
                      onColour={(key, colour) => ({
                        primaryColor: setCustomPrimaryColor, secondaryColor: setCustomSecondaryColor, tertiaryColor: setCustomTertiaryColor,
                      })[key](colour)}
                      onBrand={setCustomBrand} onKit={setCustomKit} />
                    <div className="option-row" style={{ marginTop: '0.5rem' }}>
                      <label className="muted">Main Logo <input type="file" accept="image/*" disabled={preparingCrest} onChange={(event) => handleUpload(event.target.files?.[0] ?? null, setCustomLogoUrl)} /></label>
                      <label className="muted">Mini Logo <input type="file" accept="image/*" disabled={preparingCrest} onChange={(event) => handleUpload(event.target.files?.[0] ?? null, setCustomMiniLogoUrl)} /></label>
                    </div>
                    {preparingCrest && <span role="status">Preparing crest for the career save…</span>}
                    {uploadError && <span className="warning">{uploadError}</span>}
                  </div>
                  <button
                    className="secondary-action"
                    ref={customOfferButton}
                    disabled={preparingCrest || !trimmedName || !trimmedCity || !isValidShortName}
                    onClick={() => onCreateCustomTeam({
                      baseTeamId: team.id,
                      name: trimmedName || `${team.city} Custom`,
                      city: trimmedCity || team.city,
                      shortName: sanitizedShortName || team.shortName,
                      tier: customTier,
                      primaryColor: customPrimaryColor,
                      secondaryColor: customSecondaryColor,
                      tertiaryColor: customTertiaryColor,
                      logoUrl: customLogoUrl,
                      miniLogoUrl: customMiniLogoUrl,
                      kit: customKit,
                      brand: customBrand,
                    })}
                  >
                    Review custom club offer
                  </button>
                </details>
              )}
            </article>
          );
        })}
      </section>
    </section>
  );
}

function getDifficultyLabel(team: Team) {
  if (team.reputation >= 78) return 'Win Now';
  if (team.reputation >= 70) return 'Playoff Push';
  if (team.reputation >= 64) return 'Builder';
  return 'Hard Rebuild';
}
