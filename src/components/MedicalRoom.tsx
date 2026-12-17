import { useCurrency } from './useCurrency';
import { useState } from 'react';
import { medicalBalance, medicalProviders, RECOVERY_MINUTES, REHAB_FEE } from '../game/medicalRoom';
import type { StaffDepartment } from '../game/staffDepartment';
import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';

export function MedicalRoom({ team, department, history, season, onAction }: {
  team: Team; department?: StaffDepartment; history: CareerHistory; season: number;
  onAction: (playerId: string, staffId: string, action: 'assess' | 'rehab') => void;
}) {
  const { compact: formatMoney } = useCurrency();
  const providers = medicalProviders(department);
  const [preferred, setPreferred] = useState('');
  const staffId = providers.find(({ id }) => id === preferred)?.id ?? providers[0]?.id ?? '';
  const balance = medicalBalance(history, season);
  const cases = team.roster.filter((player) => player.injury?.medical);
  return <article className="panel medical-room" id="medical-room" aria-label="Medical Room">
    <h3>Medical Room</h3>
    <p>Seasonal treatment allowance: <strong>{formatMoney(balance)}</strong></p>
    {cases.length === 0 ? <p className="muted">No knee recovery cases. Other injuries still use the standard routine.</p> : <>
      <p className="muted">Rest is free. In new matches, a back-to-back gives no clear recovery day. Otherwise both plans progress only in club games where the player logs {RECOVERY_MINUTES} minutes or fewer. With at least three clear days, two Recovery prep slots can speed up knee rehab. Manage their rotation or delegate it to staff.</p>
      {providers.length ? <label>Medical staff <select value={staffId} onChange={(event) => setPreferred(event.target.value)}>
        {providers.map(({ id, name, role }) => <option value={id} key={id}>{name} · {role}</option>)}
      </select></label> : <p className="muted">Hire a physio or a qualified conditioning coach for assessments and supervised rehab.</p>}
      <ul className="medical-case-list">
        {cases.map((player) => {
          const item = player.injury?.medical;
          if (!item) return null;
          const assessment = item.assessment;
          return <li className="panel" key={player.id}>
            <h4>{player.name} · Sore knee</h4>
            <p>{item.rehab ? `Supervised rehab booked with ${item.rehab.author}` : 'Current plan: rest (no fee)'}</p>
            {assessment && <p role="status"><strong>{assessment.author}’s estimate:</strong> {assessment.low}–{assessment.high} recovery games on {assessment.programme.toLowerCase()}.
              {' '}Assessed in Season {assessment.season} after {assessment.gameNumber} club games, assuming minutes are limited. Not a clearance date.</p>}
            <div className="option-row">
              <button type="button" className="secondary-action" disabled={!staffId} onClick={() => onAction(player.id, staffId, 'assess')}>Request assessment for {player.name}</button>
              {!item.rehab && <button type="button" className="secondary-action" disabled={!staffId || balance < REHAB_FEE}
                onClick={() => onAction(player.id, staffId, 'rehab')}>Book rehab for {player.name} · {formatMoney(REHAB_FEE)}</button>}
            </div>
          </li>;
        })}
      </ul>
    </>}
  </article>;
}
