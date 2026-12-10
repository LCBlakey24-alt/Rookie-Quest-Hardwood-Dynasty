import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { competitions, leagueGroups, type LeagueKey } from '../data/competitions';
import '../styles/league-identity.css';
import { SponsorLockup } from './SponsorLockup';

type Competition = LeagueKey | 'college';

const identities = {
  BSBL: [400, '#f6c676'], NABL: [400, '#acd5f2'],
  IBL: [400, '#ff9865'], IB2: [400, '#da9dff'],
  ECL: [400, '#9ba7ff'], FPL: [780, '#87bcff'],
  GBL: [400, '#ffc44e'], IPL: [400, '#82e0ba'],
  TSL: [400, '#ff897e'], LPL: [400, '#a7e48c'],
  HBL: [780, '#80d9f6'], BPL: [700, '#ffd76d'],
  APL: [780, '#a1d8ff'], OPS: [400, '#58dcd2'],
  KPL: [400, '#b4b3ff'], CPL: [400, '#fc987c'],
  JPL: [400, '#ff8e99'], college: [400, '#f3d895'],
} satisfies Record<Competition, [number, string]>;

function identityStyle(league: Competition): CSSProperties {
  const [weight, ink] = identities[league];
  return {
    '--league-display': `"HD League ${league}", system-ui, sans-serif`,
    '--league-weight': weight, '--league-tracking': '.025em', '--league-case': 'uppercase', '--league-accent': ink,
  } as CSSProperties;
}

export function LeagueMark({ league, size = 40 }: { league: Competition; size?: number }) {
  return <img className="league-mark" src={`/league-marks/${league.toLowerCase()}.svg`}
    width={size} height={size} alt="" aria-hidden="true" />;
}

export function LeagueTitle({ league }: { league: LeagueKey }) {
  return <span className="league-title" style={identityStyle(league)}>{competitions[league].title}</span>;
}

export function LeagueChooser({ selected, worldwide, choose }: { selected: LeagueKey; worldwide: boolean; choose: (key: LeagueKey) => void }) {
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
              const choices = directory.current;
              const entry = choices?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? choices?.querySelector<HTMLButtonElement>('.competition-choice');
              entry?.focus();
            }
          });
        }
      }}>
      {worldwide ? <img src={`${import.meta.env.BASE_URL}art/hardwood-dynasty-mini.webp`} width="35" height="35" alt="" /> : <LeagueMark league={selected} size={35} />}
      <span className="competition-choice-type" id="competition-current"><strong>{worldwide ? 'All leagues' : selected}</strong><small>{worldwide ? 'World basketball' : competitions[selected].region}</small></span>
      <span className="competition-disclosure-action">Change league <ChevronDown size={16} aria-hidden="true" /></span>
    </button>
    <div id="competition-regions" className="competition-regions" data-expanded={expanded}>
      {leagueGroups.map(({ zone, keys }) => <fieldset key={zone} className="competition-region">
        <legend>{zone}</legend>
        <div className="competition-region-list">{keys.map(key => <button key={key} type="button"
          className="competition-choice" style={identityStyle(key)} aria-pressed={!worldwide && selected === key} aria-label={`${key} · ${competitions[key].region}`}
          title={competitions[key].title} onClick={event => selectLeague(key, event)}>
          <LeagueMark league={key} size={35} />
          <span className="competition-choice-type"><strong>{key}</strong><small>{competitions[key].region}</small></span>
          {!worldwide && selected === key && <Check className="competition-choice-check" size={12} strokeWidth={3} aria-hidden="true" />}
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
    <SponsorLockup owner={league} label="League partner" />
    {status && <span className="chip">{status}</span>}
  </div>;
}
