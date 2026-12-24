import { startingClubForecast } from '../game/startingClubForecast';
import { CurrencyContext, useCurrency } from './useCurrency';
import { currencyFor } from '../game/currency';
import { KitThumbnail } from './UniformImage';
import { ClubWordmark } from './ClubWordmark';
import { openingClubBudget } from '../game/clubBudgets';
import { quarterLength, regulationPeriods } from '../game/competitionRules';
import { competitions, leagueKeys, type LeagueKey } from '../data/competitions';
import { ArrowRight, Bookmark, Search, X } from 'lucide-react';
import { LeagueChooser, LeagueMark, LeagueTitle } from './LeagueIdentity';
import { ClubBrandEditor } from './ClubBrandEditor';
import { clubThemeProperties, normalizeClubBrand, type ClubBrand } from '../game/clubTheme';
import { normalizeClubKit, type ClubKit } from '../game/clubVisuals';
import { clubCrestImage } from '../game/clubCrests';
import { prepareClubCrest } from '../game/clubCrestUpload';
import { suggestClub } from '../game/clubIdentity';
import { generateSeed } from '../game/rng';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TeamLogo } from './TeamLogo';
import { findStartingClubs, readClubShortlist, saveClubShortlist, startingClubDirectory } from '../game/startingClubDirectory';
import { clubCulture } from '../data/clubCulture';
import { getTeamProfile } from '../data/teamProfiles';
import type { Team } from '../types/basketball';

type TeamSelectScreenProps = {
  selectedTeamId: string;
  teams: Team[];
  leagueName: LeagueKey;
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
    logoUrl: string;
    miniLogoUrl?: string;
    kit: NonNullable<Team['kit']>;
    brand: NonNullable<Team['brand']>;
  }) => void;
};

function LeagueSetup({ selectedTeamId, teams, leagueName, onCreateCustomTeam, returnFocusClubId, returnToCustom }: Omit<TeamSelectScreenProps, 'onSelectTeam'>) {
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
  useLayoutEffect(() => {
    if (returnFocusClubId && returnToCustom) customOfferButton.current?.focus();
  }, [returnFocusClubId, returnToCustom]);

  const currency = useCurrency(leagueName);
  const competition = competitions[leagueName];
  const rules = competition.id;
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
    setCustomLogoUrl(undefined);
    setCustomMiniLogoUrl(undefined);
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

  const identity = {
    id: selectedTeam.id, name: trimmedName || 'Custom club', city: trimmedCity,
    shortName: sanitizedShortName || selectedTeam.shortName, brand: customBrand, kit: customKit,
    primaryColor: customPrimaryColor, secondaryColor: customSecondaryColor, tertiaryColor: customTertiaryColor,
  };
  const customTeam = { ...identity, roster: selectedTeam.roster,
    logoUrl: customLogoUrl ?? clubCrestImage(identity), miniLogoUrl: customMiniLogoUrl };

  return (
    <>
      <header className="career-market-masthead" data-league={leagueName}>
        <LeagueMark league={leagueName} size={82} />
        <div className="career-market-intro">
          <p>GM career <span aria-hidden="true">/</span> {competition.region}</p>
          <h1><LeagueTitle league={leagueName} /></h1>
          <ul aria-label="Competition format">
            <li>{teams.length} clubs</li>
            <li>{regulationPeriods(rules)} × {quarterLength(rules)} min quarters</li>
            <li>{leagueName === 'BSBL' ? 'British academy' : 'Club academy'}</li>
            {leagueName === 'NABL' && <li>College draft</li>}
            <li>Budgets in {currency.code}</li>
          </ul>
        </div>
      </header>

      <div className="career-market-tools">
        <h2>Choose your club</h2>
        <details className="club-comparison">
          <summary>Compare starting clubs</summary>
          <dl>
            <div><dt>Highest reputation</dt><dd>{highestReputation.name} · {highestReputation.reputation}</dd></div>
            <div><dt>Most titles</dt><dd>{mostHistoric.name} · {mostHistoric.championships}</dd></div>
            <div><dt>Lowest reputation</dt><dd>{bestRebuild.name} · {bestRebuild.reputation}</dd></div>
          </dl>
        </details>
        <details className="club-custom-setup club-branded" style={clubThemeProperties(customTeam)} open={returnToCustom || undefined}>
          <summary>Create a custom club</summary>
          <div className="option-row" style={{ marginTop: '0.5rem', marginBottom: '0.75rem' }}>
            {(['Top', 'Mid', 'Bottom'] as const).map((tier) => (
              <button
                className={customTier === tier ? 'option-button active' : 'option-button'}
                key={tier} aria-pressed={customTier === tier}
                onClick={() => setCustomTier(tier)}
              >
                Start {tier}
              </button>
            ))}
          </div>
          <div className="club-custom-editor">
            <button className="secondary-action" disabled={preparingCrest} onClick={() => {
              const club = suggestClub(generateSeed());
              setCustomName(club.name);
              setCustomCity(club.city);
              setCustomShortName(club.shortName);
              setCustomPrimaryColor(club.primaryColor);
              setCustomSecondaryColor(club.secondaryColor);
              setCustomTertiaryColor(club.tertiaryColor);
              setCustomBrand(current => ({ ...current, base: normalizeClubBrand(undefined, club).base }));
              setCustomKit((kit) => ({ ...kit, away: normalizeClubKit(undefined, '', club.primaryColor).away }));
              setCustomLogoUrl(undefined);
              setCustomMiniLogoUrl(undefined);
            }}>Generate Club Identity</button>
            <p className="muted">Your club takes the {selectedTeam.name} league slot. You can upload your own crest below.</p>
            <div className="option-row" style={{ marginTop: '0.5rem' }}>
              <label>Club name <input value={customName} onChange={(event) => setCustomName(event.target.value)} placeholder="Club name" /></label>
              <label>City <input value={customCity} onChange={(event) => setCustomCity(event.target.value)} placeholder="City" /></label>
              <label>3-letter code <input value={customShortName} onChange={(event) => setCustomShortName(event.target.value.toUpperCase().slice(0, 3))} placeholder="3-letter code" /></label>
            </div>
            <ClubBrandEditor team={customTeam}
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
              baseTeamId: selectedTeam.id,
              name: trimmedName || `${selectedTeam.city} Custom`,
              city: trimmedCity || selectedTeam.city,
              shortName: sanitizedShortName || selectedTeam.shortName,
              tier: customTier,
              primaryColor: customPrimaryColor,
              secondaryColor: customSecondaryColor,
              tertiaryColor: customTertiaryColor,
              logoUrl: customTeam.logoUrl,
              miniLogoUrl: customMiniLogoUrl,
              kit: customKit,
              brand: customBrand,
            })}
          >
            Review custom club offer
          </button>
        </details>
      </div>

    </>
  );
}

const pageSize = 18;

function consoleClubPageSize() {
  if (typeof window === 'undefined') return 3;
  const columns = window.innerWidth >= 981 ? 3 : window.innerWidth >= 601 ? 2 : 1;
  return columns * (window.innerHeight >= 850 && columns > 1 ? 2 : 1);
}

export function TeamSelectScreen(props: TeamSelectScreenProps & { chooseLeague: (key: LeagueKey) => void; consoleMode?: boolean }) {
  const { teams, leagueName, chooseLeague, onSelectTeam, returnFocusClubId, returnToCustom, consoleMode } = props;
  const choice = useContext(CurrencyContext);
  const [query, setQuery] = useState('');
  const [shortlistOnly, setShortlistOnly] = useState(false);
  const [saved, setSaved] = useState(readClubShortlist);
  const [limit, setLimit] = useState(pageSize);
  const [page, setPage] = useState(0);
  const [consoleSize, setConsoleSize] = useState(consoleClubPageSize);
  const leagueSelect = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (!consoleMode) return;
    const resize = () => setConsoleSize(consoleClubPageSize());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [consoleMode]);
  useLayoutEffect(() => {
    if (consoleMode && !returnFocusClubId) leagueSelect.current?.focus({ preventScroll: true });
  }, [consoleMode, returnFocusClubId]);
  const bookmarks = useRef<Record<string, HTMLButtonElement | null>>({});
  const search = useRef<HTMLInputElement>(null);
  const shortlistButton = useRef<HTMLButtonElement>(null);
  const clubButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const inSearch = Boolean(query.trim()) && !shortlistOnly;
  const worldwide = inSearch || shortlistOnly;
  const matches = shortlistOnly ? startingClubDirectory.filter(({ team }) => saved.includes(team.id))
    : inSearch ? findStartingClubs(query) : teams.map(team => ({ team, league: leagueName }));
  const pages = Math.max(1, Math.ceil(matches.length / consoleSize));
  const currentPage = Math.min(page, pages - 1);
  const visible = consoleMode ? matches.slice(currentPage * consoleSize, (currentPage + 1) * consoleSize)
    : inSearch ? matches.slice(0, limit) : matches;

  useLayoutEffect(() => {
    if (!returnFocusClubId || returnToCustom) return;
    const target = clubButtons.current[returnFocusClubId];
    if (target) target.focus();
    // The selected page may have changed after resizing the display while an offer was open.
    else if (consoleMode) {
      const index = matches.findIndex(({ team }) => team.id === returnFocusClubId);
      if (index >= 0) {
        setPage(Math.floor(index / consoleSize));
        requestAnimationFrame(() => clubButtons.current[returnFocusClubId]?.focus());
      }
    }
    // The return id represents a one-shot request, not every directory render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnFocusClubId, returnToCustom, consoleSize]);

  function changeQuery(value: string) {
    setQuery(value);
    setLimit(pageSize);
    setPage(0);
    setShortlistOnly(false);
  }
  function toggleSaved(id: string) {
    const next = saved.includes(id) ? saved.filter(value => value !== id) : [...saved, id];
    setSaved(next);
    saveClubShortlist(next);
    if (shortlistOnly) {
      const index = visible.findIndex(({ team }) => team.id === id);
      const neighbor = visible[index + 1] ?? visible[index - 1];
      const nextButton = neighbor ? bookmarks.current[neighbor.team.id] : shortlistButton.current;
      nextButton?.focus();
    }
  }
  function showMoreClubs() {
    const firstNew = matches[visible.length];
    setLimit(limit + pageSize);
    if (firstNew) requestAnimationFrame(() => clubButtons.current[firstNew.team.id]?.focus());
  }

  return <>
    {consoleMode ? <div className="console-league-picker">
      <label>Competition <select ref={leagueSelect} aria-label="Choose a league" value={leagueName}
        onChange={event => { changeQuery(''); chooseLeague(event.target.value as LeagueKey); }}>
        {leagueKeys.map(key => <option key={key} value={key}>{key} · {competitions[key].region}</option>)}
      </select></label>
    </div> : <LeagueChooser selected={leagueName} worldwide={worldwide} choose={key => { changeQuery(''); chooseLeague(key); }} />}

    <section className="team-select-screen">
      <div className="league-setup-contents" hidden={worldwide}>
        <LeagueSetup key={leagueName} {...props} />
      </div>
      {worldwide && <header className="career-market-masthead club-directory-masthead">
        <img src={`${import.meta.env.BASE_URL}art/hardwood-dynasty-mini.webp`} width="76" height="80" alt="" />
        <div className="career-market-intro">
          <p>GM career <span aria-hidden="true">/</span> World basketball</p>
          <h1>{shortlistOnly ? 'Your shortlist' : 'Club search'}</h1>
          <ul><li>{startingClubDirectory.length} clubs</li><li>{leagueKeys.length} leagues</li></ul>
        </div>
      </header>}
      <div className="club-finder">
        <label className="club-search"><Search size={19} aria-hidden="true" />
          <input ref={search} type="search" aria-label="Search all clubs" placeholder="Search all clubs, cities or leagues"
            value={shortlistOnly ? '' : query} onChange={event => changeQuery(event.target.value)} />
        </label>
        {inSearch && <button className="club-search-clear" type="button" aria-label="Clear club search"
          onClick={() => { changeQuery(''); search.current?.focus(); }}><X size={18} aria-hidden="true" /></button>}
        <button ref={shortlistButton} type="button" className="shortlist-switch" aria-pressed={shortlistOnly}
          onClick={() => { setShortlistOnly(!shortlistOnly); setPage(0); }}><Bookmark size={18} aria-hidden="true" /> Shortlist <b>{saved.length}</b></button>
      </div>
      {worldwide && !consoleMode && <p className="club-result-count" role="status">{shortlistOnly
        ? saved.length ? `${saved.length} shortlisted ${saved.length === 1 ? 'club' : 'clubs'}` : 'Your shortlist is empty. Bookmark a club to compare its job here.'
        : matches.length ? `Showing ${visible.length} of ${matches.length} matching ${matches.length === 1 ? 'club' : 'clubs'}` : 'No matching clubs. Try another club, city or league.'}</p>}
      {consoleMode && <nav className="console-club-pages" aria-label="Club directory pages">
        <button type="button" className="secondary-action" disabled={currentPage === 0} onClick={() => {
          const first = matches[(currentPage - 1) * consoleSize];
          setPage(currentPage - 1);
          if (first) requestAnimationFrame(() => clubButtons.current[first.team.id]?.focus());
        }}>Previous page</button>
        <span role="status">{matches.length ? `${currentPage * consoleSize + 1}–${Math.min((currentPage + 1) * consoleSize, matches.length)} of ${matches.length} clubs · Page ${currentPage + 1} of ${pages}` : 'No matching clubs'}</span>
        <button type="button" className="secondary-action" disabled={currentPage + 1 >= pages} onClick={() => {
          const first = matches[(currentPage + 1) * consoleSize];
          setPage(currentPage + 1);
          if (first) requestAnimationFrame(() => clubButtons.current[first.team.id]?.focus());
        }}>Next page</button>
      </nav>}
      <section className="team-select-grid" aria-label="Starting clubs">
        {visible.map(({ team, league }) => {
          const rules = competitions[league].id;
          const profile = getTeamProfile(team.id);
          const culture = clubCulture(team.id);
          const budget = openingClubBudget(team, rules);
          const forecast=startingClubForecast(league,team.id);
          const { exact } = currencyFor(choice, league);

          return (
            <article className="panel team-select-card" key={team.id} style={clubThemeProperties(team)}>
              <div className="team-select-card-header">
                <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl} size={64} className="team-select-logo" decorative />
                <div>
                  {worldwide && <small className="club-result-league">{league} · {competitions[league].region}</small>}
                  <h3><ClubWordmark team={team} /></h3>
                  <span className="club-basketball-style">{team.playStyle}</span>
                </div>
                <button type="button" className="club-bookmark"
                  ref={node => { bookmarks.current[team.id] = node; }} aria-label={`Shortlist ${team.name}`}
                  title={saved.includes(team.id) ? 'Remove from shortlist' : 'Add to shortlist'}
                  aria-pressed={saved.includes(team.id)} onClick={() => toggleSaved(team.id)}>
                  <Bookmark size={18} aria-hidden="true" />
                </button>
              </div>

              <dl className="club-job-facts" data-comparing={shortlistOnly || undefined}>
                <div><dt>Room for new wages</dt><dd>{exact(budget.room)} / yr</dd></div>
                {shortlistOnly && <div><dt>Annual player budget</dt><dd>{exact(budget.limit)}</dd></div>}
                <div><dt>Reputation</dt><dd>{team.reputation}</dd></div>
                <div><dt>Titles</dt><dd>{team.championships}</dd></div>
                <div><dt>League reputation</dt><dd>{forecast.leagueReputation ?? "—"}/100</dd></div>
                <div><dt>Predicted finish</dt><dd>{forecast.rank ? forecast.rank + " / " + forecast.total : "—"}</dd></div>
                <div><dt>Previous W–L</dt><dd>Not recorded</dd></div>
              </dl>
              <details className="club-background">
                <summary>Club background</summary>
                <p>{team.city}, {team.nation} · Founded {team.foundedYear}</p>
                <p>{team.identity}</p><p>{team.legacyStory}</p>
                <div className="directory-uniforms" aria-label={team.name+' uniform collection'}>
                  {(['home','away','alternate'] as const).map(side => <figure key={side}><KitThumbnail team={team} side={side}/>
                    <figcaption>{side==='alternate'?'Third':side==='home'?'Home':'Away'}</figcaption></figure>)}
                </div>
                {culture && <div className="team-profile-mini">
                  <strong>{culture.arena}</strong>{profile && <span>{profile.motto}</span>}<span>{culture.tradition}</span>
                  {profile && <span>Rivals · {profile.rivalries.join(' · ')}</span>}
                </div>}
                {team.historicPlayers.length > 0 && <p>Club icons · {team.historicPlayers.join(' · ')}</p>}
              </details>

              <button className="secondary-action club-offer-link"
                ref={(node) => { clubButtons.current[team.id] = node; }}
                data-club-offer aria-label={`View club offer: ${team.name}`} onClick={() => onSelectTeam(team.id)}>
                View club offer <ArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </section>
      {!consoleMode && inSearch && visible.length < matches.length && <button className="secondary-action club-load-more" type="button"
        onClick={showMoreClubs}>Show more clubs</button>}
    </section>
  </>;
}
