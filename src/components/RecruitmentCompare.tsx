import { useState } from 'react';
import { createFreeAgentContract } from '../game/freeAgents';
import { formatMoney } from '../game/contracts';
import { getScoutReport, recruitmentScouts, scoutFocus, savedShortlist, SHORTLIST_LIMIT, type ScoutFocus } from '../game/recruitment';
import { skillLabels } from '../game/playerSkills';
import type { StaffDepartment } from '../game/staffDepartment';
import type { Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';

export type RecruitmentControls = {
  history: CareerHistory;
  department?: StaffDepartment;
  onShortlist: (id: string) => void;
  onReport: (id: string, scout: string, focus: ScoutFocus) => void;
};

export function RecruitmentCompare({ market, team, recruitment }: {
  market: FreeAgentEntry[]; team: Team; recruitment: RecruitmentControls;
}) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [focus, setFocus] = useState<ScoutFocus>('Spacing');
  const [preferredScout, setPreferredScout] = useState('');
  const shortlist = savedShortlist(recruitment.history);
  const scouts = recruitmentScouts(recruitment.department);
  const scout = scouts.find(({ id }) => id === preferredScout) ?? scouts[0];
  const players = shortlist.flatMap(({ id }) => market.filter(({ player }) => player.id === id));
  const a = players.find(({ player }) => player.id === first) ?? players[0];
  const b = players.find(({ player }) => player.id === second && player.id !== a?.player.id) ?? players.find(({ player }) => player.id !== a?.player.id);
  const rows = [a, b].filter((entry): entry is FreeAgentEntry => !!entry);

  return <article className="panel recruitment-compare" aria-labelledby="shortlist-heading">
    <div className="panel-header"><h3 id="shortlist-heading">Recruitment shortlist</h3><span className="chip">{shortlist.length}/{SHORTLIST_LIMIT} saved</span></div>
    {shortlist.length === 0 ? <p className="muted">Add free agents below to compare their fit and request reports.</p> : <>
      {shortlist.length > players.length && <p className="muted">Some saved players are off the market. They are excluded from comparisons.</p>}
      <div className="action-row">
        {shortlist.filter(({ id }) => !players.some(({ player }) => player.id === id)).map(({ id, name }) =>
          <button type="button" key={id} className="option-button" onClick={() => recruitment.onShortlist(id)}>Remove {name} · off market</button>)}
      </div>
      {a && <>
        <div className="option-row">
          {([[a, setFirst, 'First player'], [b, setSecond, 'Second player']] as const).map(([pick, update, label]) =>
            <label key={label}>{label} <select value={pick?.player.id ?? ''} onChange={(event) => update(event.target.value)}>
              {!pick && <option value="">Add another player</option>}
              {players.map(({ player }) => <option key={player.id} value={player.id} disabled={label === 'Second player' && player.id === a.player.id}>{player.name}</option>)}
            </select></label>)}
          <label>Scouting focus <select value={focus} onChange={(event) => setFocus(event.target.value as ScoutFocus)}>
            {Object.keys(scoutFocus).map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label>Scout <select value={scout?.id ?? ''} onChange={(event) => setPreferredScout(event.target.value)} disabled={!scout}>
            {!scout && <option value="">No scout available</option>}
            {scouts.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select></label>
        </div>
        <p className="muted">The contract figure is a proposed annual wage. Attribute ranges are the scout’s estimates for this focus, not confirmed ratings.</p>
        <div className="recruitment-tables">
          {rows.map((entry) => {
            const { player, departure } = entry;
            const report = getScoutReport(recruitment.history, player.id, focus);
            const contract = createFreeAgentContract(player, team, departure?.annualWage);
            return <section className="panel recruitment-target" key={player.id} aria-label={player.name}>
              <h4>{player.name}</h4>
              <p className="muted">{player.position} · Age {player.age} · {formatMoney(contract.annualWage)}/year</p>
              <dl>
                {scoutFocus[focus].map((skill) => {
                  const band = report?.bands.find((row) => row?.skill === skill);
                  return <div key={skill}><dt>{skillLabels[skill]}</dt><dd>{band ? `${band.low}–${band.high}` : 'Not scouted'}</dd></div>;
                })}
              </dl>
              {report && <p className="muted">{report.author} · Season {report.season} · after {report.gamesPlayed} club games</p>}
              <button className="option-button" type="button" disabled={!scout} onClick={() => scout && recruitment.onReport(player.id, scout.id, focus)}
                aria-label={`Request ${focus.toLowerCase()} report for ${player.name}`}>{report ? 'Refresh report' : 'Request report'}</button>
            </section>;
          })}
        </div>
      </>}
    </>}
  </article>;
}
