import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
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
    '--league-weight': face.weight, '--league-tracking': face.tracking, '--league-case': face.casing, '--league-accent': ink,
  } as CSSProperties;
}

export function LeagueMark({ league, size = 40 }: { league: Competition; size?: number }) {
  return <img className="league-mark" src={`/league-marks/${league.toLowerCase()}.svg`}
    width={size} height={size} alt="" aria-hidden="true" />;
}

export function LeagueTitle({ league }: { league: LeagueKey }) {
  return <span className="league-title" style={identityStyle(league)}>{competitions[league].title}</span>;
}

export function LeagueChooser({ selected, choose }: { selected: LeagueKey; choose: (key: LeagueKey) => void }) {
  const directory = useRef<HTMLDivElement>(null);
  const disclosure = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  useLayoutEffect(() => {
    if (directory.current?.closest('[hidden]')) return;
    const compact = disclosure.current?.getClientRects().length;
    const entry = compact ? disclosure.current : directory.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    entry?.focus({ preventScroll: true });
  }, []);

  function selectLeague(key: LeagueKey, event: MouseEvent<HTMLButtonElement>) {
    const previousFocus = document.activeElement;
    const compact = Boolean(disclosure.current?.getClientRects().length);
    choose(key);
    setExpanded(false);
    if (compact || event.detail === 0) {
      requestAnimationFrame(() => {
        const group = directory.current;
        if (group && !group.closest('[hidden]') && (document.activeElement === previousFocus || document.activeElement === document.body)) {
          group.closest('.career-market-layout')?.querySelector<HTMLButtonElement>('[data-club-offer]')?.focus();
        }
      });
    }
  }

  return <div ref={directory} className="league-chooser competition-directory" role="group" aria-label="Choose a league">
    <h2 className="competition-directory-title">Competitions</h2>
    <button className="competition-disclosure" type="button" ref={disclosure} style={identityStyle(selected)}
      aria-label="Change league" aria-describedby="competition-current" aria-expanded={expanded} aria-controls="competition-regions"
      onClick={event => {
        setExpanded(!expanded);
        if (!expanded && event.detail === 0) {
          requestAnimationFrame(() => {
            if (document.activeElement === disclosure.current) {
              directory.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
            }
          });
        }
      }}>
      <LeagueMark league={selected} size={35} />
      <span className="competition-choice-type" id="competition-current"><strong>{selected}</strong><small>{competitions[selected].region}</small></span>
      <span className="competition-disclosure-action">Change league <ChevronDown size={16} aria-hidden="true" /></span>
    </button>
    <div id="competition-regions" className="competition-regions" data-expanded={expanded}>
      {leagueGroups.map(({ zone, keys }) => <fieldset key={zone} className="competition-region">
        <legend>{zone}</legend>
        <div className="competition-region-list">{keys.map(key => <button key={key} type="button"
          className="competition-choice" style={identityStyle(key)} aria-pressed={selected === key} aria-label={`${key} · ${competitions[key].region}`}
          title={competitions[key].title} onClick={event => selectLeague(key, event)}>
          <LeagueMark league={key} size={35} />
          <span className="competition-choice-type"><strong>{key}</strong><small>{competitions[key].region}</small></span>
          {selected === key && <Check className="competition-choice-check" size={12} strokeWidth={3} aria-hidden="true" />}
        </button>)}</div>
      </fieldset>)}
    </div>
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
