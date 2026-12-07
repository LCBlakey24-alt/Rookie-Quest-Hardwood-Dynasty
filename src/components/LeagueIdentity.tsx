import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { competitions, leagueGroups, type LeagueKey } from '../data/competitions';
import { clubHeadlines, type ClubFont } from '../game/clubTheme';
import '../styles/league-identity.css';

type Competition = LeagueKey | 'college';

// Iberian tiers share their fan and lettering. Each other competition uses its own silhouette.
const identities = {
  BSBL: ['birmingham-blaze', '#f6c676'], NABL: ['glasgow-giants', '#acd5f2'],
  IBL: ['leicester-foxes', '#ff9865'], IB2: ['leicester-foxes', '#da9dff'],
  ECL: ['london-lionsgate', '#9ba7ff'], FPL: ['bristol-breakers', '#87bcff'],
  GBL: ['leeds-lightning', '#ffc44e'], IPL: ['london-lionsgate', '#82e0ba'],
  TSL: ['cardiff-dragons', '#ff897e'], LPL: ['newcastle-knights', '#a7e48c'],
  HBL: ['sheffield-steel', '#80d9f6'], BPL: ['brighton-waves', '#ffd76d'],
  APL: ['bristol-breakers', '#a1d8ff'], OPS: ['brighton-waves', '#58dcd2'],
  KPL: ['leeds-lightning', '#b4b3ff'], CPL: ['manchester-titans', '#fc987c'],
  JPL: ['glasgow-giants', '#ff8e99'], college: ['sheffield-steel', '#f3d895'],
} satisfies Record<Competition, [ClubFont, string]>;

function identityStyle(league: Competition): CSSProperties {
  const [key, ink] = identities[league];
  const face = clubHeadlines[key];
  return {
    '--league-display': `"${face.family}", system-ui, sans-serif`,
    '--league-weight': face.weight, '--league-tracking': face.tracking, '--league-accent': ink,
  } as CSSProperties;
}

export function LeagueMark({ league, size = 40 }: { league: Competition; size?: number }) {
  return <img className="league-mark" src={`/league-marks/${league.toLowerCase()}.svg`}
    width={size} height={size} alt="" aria-hidden="true" />;
}

export function LeagueChooser({ selected, choose }: { selected: LeagueKey; choose: (key: LeagueKey) => void }) {
  const directory = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (document.body.classList.contains('controller-input')) {
      directory.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
  }, []);

  return <div ref={directory} className="league-chooser competition-directory" role="group" aria-label="Choose a league">
    {leagueGroups.map(({ zone, keys }) => <fieldset key={zone} className="competition-region">
      <legend>{zone}</legend>
      <div className="competition-region-list">{keys.map(key => <button key={key} type="button"
        className="competition-choice" style={identityStyle(key)} aria-pressed={selected === key} aria-label={`${key} · ${competitions[key].region}`}
        title={competitions[key].title} onClick={event => {
          choose(key);
          if (document.body.classList.contains('controller-input')) {
            const button = event.currentTarget;
            requestAnimationFrame(() => {
              if (document.activeElement === button) {
                directory.current?.parentElement?.querySelector<HTMLButtonElement>('[data-club-offer]')?.focus();
              }
            });
          }
        }}>
        <LeagueMark league={key} size={35} />
        <span className="competition-choice-type"><strong>{key}</strong><small>{competitions[key].region}</small></span>
        {selected === key && <Check className="competition-choice-check" size={12} strokeWidth={3} aria-hidden="true" />}
      </button>)}</div>
    </fieldset>)}
  </div>;
}

export function CompetitionHeading({ league, eyebrow, title, detail, status }: {
  league: Competition; eyebrow?: string; title: string; detail?: string; status?: ReactNode;
}) {
  return <div className="screen-heading competition-heading" style={identityStyle(league)}>
    <div className="competition-heading-lockup">
      <LeagueMark league={league} size={48} />
      <div>
        <p className="eyebrow">{eyebrow ?? (league === 'college' ? 'US College Basketball' : competitions[league].title)}</p>
        <h3>{title}</h3>
        {detail && <p className="muted">{detail}</p>}
      </div>
    </div>
    {status && <span className="chip">{status}</span>}
  </div>;
}
