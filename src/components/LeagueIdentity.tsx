import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { competitions, leagueGroups, type LeagueKey } from '../data/competitions';
import { clubHeadlines, type ClubFont } from '../game/clubTheme';
import '../styles/league-identity.css';

type Competition = LeagueKey | 'college';

// Iberian tiers share their fan and lettering. Each other competition uses its own silhouette.
const leagueFonts = {
  BSBL: 'birmingham-blaze', NABL: 'glasgow-giants', IBL: 'leicester-foxes', IB2: 'leicester-foxes',
  ECL: 'london-lionsgate', FPL: 'bristol-breakers', GBL: 'leeds-lightning', IPL: 'london-lionsgate',
  TSL: 'cardiff-dragons', LPL: 'newcastle-knights', HBL: 'sheffield-steel', BPL: 'brighton-waves',
  APL: 'bristol-breakers', OPS: 'brighton-waves', KPL: 'leeds-lightning', CPL: 'manchester-titans',
  JPL: 'glasgow-giants', college: 'sheffield-steel',
} satisfies Record<Competition, ClubFont>;

function lettering(league: Competition): CSSProperties {
  const face = clubHeadlines[leagueFonts[league]];
  return { fontFamily: `"${face.family}", system-ui, sans-serif`, fontWeight: face.weight, letterSpacing: face.tracking };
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
        className="competition-choice" aria-pressed={selected === key} aria-label={`${key} · ${competitions[key].region}`}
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
        <span className="competition-choice-type"><strong style={lettering(key)}>{key}</strong><small>{competitions[key].region}</small></span>
        {selected === key && <Check className="competition-choice-check" size={12} strokeWidth={3} aria-hidden="true" />}
      </button>)}</div>
    </fieldset>)}
  </div>;
}

export function CompetitionHeading({ league, eyebrow, title, detail, status }: {
  league: Competition; eyebrow?: string; title: string; detail?: string; status?: ReactNode;
}) {
  return <div className="screen-heading competition-heading">
    <div className="competition-heading-lockup">
      <LeagueMark league={league} size={48} />
      <div>
        <p className="eyebrow">{eyebrow ?? (league === 'college' ? 'US College Basketball' : competitions[league].title)}</p>
        <h3 style={lettering(league)}>{title}</h3>
        {detail && <p className="muted">{detail}</p>}
      </div>
    </div>
    {status && <span className="chip">{status}</span>}
  </div>;
}
