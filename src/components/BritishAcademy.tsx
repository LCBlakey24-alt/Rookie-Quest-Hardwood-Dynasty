import { useCurrency } from './useCurrency';
import { PlayerPortraitName } from './PlayerPortrait';
import { useState } from 'react';
import { AcademyGuardians } from './AcademyGuardians';
import type { GuardianPlan } from '../game/academyGuardians';
import { ACADEMY_DEAL_WAGE, ACADEMY_DEAL_YEARS, ACADEMY_FINAL_AGE, ACADEMY_SENIOR_MIN_AGE,
  academyPromotionStatus, academyScouts, type BritishAcademyState } from '../game/britishAcademy';
import { positionSkills, secondaryPositions } from '../game/positionFamiliarity';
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
  onGuardianReview?: (id: string, plan: GuardianPlan, lead: string) => void;
  /** Eyebrow naming the pathway, from `academyPathway`. */
  pathway?: string;
};

export function BritishAcademy({ academy, team, season, wageLimit, department, blocked, onScout, onPromote, onGuardianReview, pathway = 'British development pathway' }: Props) {
  const { compact: formatMoney } = useCurrency();
  const [scoutId, setScoutId] = useState('');
  const scouts = academyScouts(department);
  const scout = scouts.find((row) => row.id === scoutId) ?? scouts[0];
  const promotions = academy.promotions.filter((row) => row.season === season);
  return <section className="panel recruitment-compare" aria-label="Club Academy">
    <div className="panel-header">
      <div className="section-heading"><p className="eyebrow">{pathway}</p><h3>Club Academy</h3></div>
      <span className="chip">{academy.prospects.length} registered · Season {season}</span>
    </div>
    <p className="muted">Promote eligible prospects directly to your senior squad.</p>
    <details><summary>Academy and promotion rules</summary>
      <p className="muted">Academy ages: 16–{ACADEMY_FINAL_AGE}. Senior promotion starts at {ACADEMY_SENIOR_MIN_AGE} and requires a squad place and wage budget. Youth deals last {ACADEMY_DEAL_YEARS} seasons at {formatMoney(ACADEMY_DEAL_WAGE)}/year.</p>
    </details>
    {onGuardianReview && <AcademyGuardians academy={academy} department={department} blocked={blocked} onReview={onGuardianReview} />}
    <label>Academy scout <select value={scout?.id ?? ''} disabled={!scout || blocked} onChange={(event) => setScoutId(event.target.value)}>
      {!scout && <option value="">No scout available</option>}
      {scouts.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select></label>
    {blocked && <p className="muted">Academy changes are unavailable at this stage.</p>}
    {!academy.prospects.length && <p className="muted">No prospects are currently registered with this academy.</p>}
    <div className="box-score-list full-box-score-list">
      {[...academy.prospects].sort((a,b) => a.player.name.localeCompare(b.player.name)).map(({ player, intakeSeason }) => {
        const report = academy.reports.find((row) => row.playerId === player.id);
        const relevant = new Set(positionSkills[player.position]);
        const secondary = report ? secondaryPositions(player) : [];
        const check = academyPromotionStatus(academy, team, player.id, season, wageLimit);
        return <article className="box-score-row" key={player.id} aria-label={player.name}>
          <div>
            <PlayerPortraitName player={player} team={team} />
            <span className="academy-meta">{player.position} · Age {player.age} · Joined academy Season {intakeSeason}{report ? '' : ' · Not scouted'}</span>
            {report ? <details open>
              <summary>{report.coach} · Season {report.season} scouting report</summary>
              <p>Scout estimates, not confirmed ratings.</p>
              <p>Primary: {player.position}{secondary.length ? ' · Secondary role candidates: ' + secondary.join(', ') : ''}</p>
              <h5>Position-relevant ratings</h5>
              <p>{report.bands.filter(({skill}) => relevant.has(skill)).map(({ skill, low, high }) => `${skillLabels[skill]} ${low}–${high}`).join(' · ') || 'Refresh this older report to assess relevant skills.'}</p>
              <details><summary>All available core attributes ({report.bands.length}/12)</summary>
              <p>{report.bands.map(({ skill, low, high }) => `${skillLabels[skill]} ${low}–${high}`).join(' · ')}</p>
              {report.bands.length < 12 && <p>Refresh this report for all core attributes.</p>}
              </details>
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
