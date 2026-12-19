import { PlayerPortraitName } from './PlayerPortrait';
import { useState } from 'react';
import { ACADEMY_DEAL_WAGE, ACADEMY_DEAL_YEARS, ACADEMY_FINAL_AGE, ACADEMY_SENIOR_MIN_AGE,
  academyPromotionStatus, academyScouts, type BritishAcademyState } from '../game/britishAcademy';
import { formatMoney } from '../game/contracts';
import { skillLabels } from '../game/playerSkills';
import type { StaffDepartment } from '../game/staffDepartment';
import type { Team } from '../types/basketball';

type Props = {
  academy: BritishAcademyState;
  team: Team;
  season: number;
  wageLimit: number;
  department?: StaffDepartment;
  blocked?: boolean;
  onScout: (id: string, scoutId: string) => void;
  onPromote: (id: string) => void;
  /** Eyebrow naming the pathway, from `academyPathway`. */
  pathway?: string;
  /** Show wages in finance units, as the league's contract offers do. */
  units?: boolean;
};

export function BritishAcademy({ academy, team, season, wageLimit, department, blocked, onScout, onPromote, pathway = 'British development pathway', units = false }: Props) {
  const [scoutId, setScoutId] = useState('');
  const scouts = academyScouts(department);
  const scout = scouts.find((row) => row.id === scoutId) ?? scouts[0];
  const promotions = academy.promotions.filter((row) => row.season === season);
  return <section className="panel recruitment-compare" aria-label="Club Academy">
    <div className="panel-header">
      <div className="section-heading"><p className="eyebrow">{pathway}</p><h3>Club Academy</h3></div>
      <span className="chip">{academy.prospects.length} registered · Season {season}</span>
    </div>
    <p className="muted">The {team.name} intake is attached to your club. Eligible players can join the senior squad directly, without going through a draft.</p>
    <p className="muted">Academy rules: ages 16–{ACADEMY_FINAL_AGE}, senior promotion from {ACADEMY_SENIOR_MIN_AGE}, and a {ACADEMY_DEAL_YEARS}-season youth deal at {units ? `${new Intl.NumberFormat('en-GB').format(ACADEMY_DEAL_WAGE)} FU` : formatMoney(ACADEMY_DEAL_WAGE)}/year. Promotions use an available senior squad place and wage budget.</p>
    <label>Academy scout <select value={scout?.id ?? ''} disabled={!scout || blocked} onChange={(event) => setScoutId(event.target.value)}>
      {!scout && <option value="">No scout available</option>}
      {scouts.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>
    {blocked && <p className="muted">Academy changes are unavailable at this stage.</p>}
    {!academy.prospects.length && <p className="muted">No prospects are currently registered with this academy.</p>}
    <div className="box-score-list full-box-score-list">
      {[...academy.prospects].sort((a,b) => a.player.name.localeCompare(b.player.name)).map(({ player, intakeSeason }) => {
        const report = academy.reports.find((row) => row.playerId === player.id);
        const check = academyPromotionStatus(academy, team, player.id, season, wageLimit);
        return <article className="box-score-row" key={player.id} aria-label={player.name}>
          <div>
            <PlayerPortraitName player={player} team={team} />
            <span className="academy-meta">{player.position} · Age {player.age} · Joined academy Season {intakeSeason}{report ? '' : ' · Not scouted'}</span>
            {report ? <details open>
              <summary>{report.coach} · Season {report.season} scouting report</summary>
              <p>Scout estimates, not confirmed ratings.</p>
              <p>{report.bands.map(({ skill, low, high }) => `${skillLabels[skill]} ${low}–${high}`).join(' · ')}</p>
            </details> : null}
            {!check.approved && <span className="academy-meta">{check.reason}</span>}
          </div>
          <div className="action-row">
            <button type="button" className="option-button" aria-label={`Scout academy prospect ${player.name}`}
              disabled={!scout || blocked} onClick={() => scout && onScout(player.id, scout.id)}>{report ? 'Refresh report' : 'Request report'}</button>
            <button type="button" className="option-button" aria-label={`Promote academy prospect ${player.name}`}
              disabled={!check.approved || blocked} onClick={() => onPromote(player.id)}>Promote to senior squad</button>
          </div>
        </article>;
      })}
    </div>
    {promotions.length > 0 && <p role="status">Promoted this season: {promotions.map(({ name }) => name).join(', ')}</p>}
  </section>;
}
