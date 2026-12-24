import { PlayerNameLink } from './WorldPlayerDirectory';
import { useState, type ReactNode } from 'react';
import { PublicRecruitmentStats } from './PublicRecruitmentStats';
import type { PublicRecruitmentLine } from '../game/publicRecruitment';
import { getScoutReport, recruitmentScouts, scoutFocus, scoutReportArrived, savedShortlist, SHORTLIST_LIMIT, type ScoutFocus } from '../game/recruitment';
import { skillLabels } from '../game/playerSkills';
import type { GMClock } from '../game/gmCommunications';
import type { StaffDepartment } from '../game/staffDepartment';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';

export type RecruitmentControls = {
  history: CareerHistory;
  department?: StaffDepartment;
  clock?: GMClock;
  onShortlist: (id: string) => void;
  onReport: (id: string, scout: string, focus: ScoutFocus) => void;
};

export function RecruitmentCompare({ market, recruitment, publicStats, targetInfo }: {
  targetInfo?: (id: string) => ReactNode;
  market: FreeAgentEntry[]; recruitment: RecruitmentControls; publicStats: Record<string, PublicRecruitmentLine[]>;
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
    {shortlist.length === 0 ? <p className="muted">Add players to compare their fit and request reports.</p> : <>
      {shortlist.length > players.length && <p className="muted">Some saved players are outside this pool. Check {targetInfo ? 'Free Agents' : 'Transfer market'} for other shortlisted players.</p>}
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
        <p className="muted">Scout estimates are not verified ratings or medical clearance.</p>
        <div className="recruitment-tables">
          {rows.map((entry) => {
            const { player } = entry;
            const saved = getScoutReport(recruitment.history, player.id, focus);
            const pending = Boolean(saved && recruitment.clock && !scoutReportArrived(saved, recruitment.clock));
            const report = pending ? undefined : saved;
            return <section className="panel recruitment-target" key={player.id} aria-label={player.name}>
              <h4><PlayerNameLink id={player.id} name={player.name}/></h4>
              {targetInfo?.(player.id)}
              <p className="muted">{player.position} · Age {player.age}</p>
              <PublicRecruitmentStats name={player.name} lines={publicStats[player.id] ?? []} />
              <dl>
                {scoutFocus[focus].map((skill) => {
                  const band = report?.bands.find((row) => row?.skill === skill);
                  return <div key={skill}><dt>{skillLabels[skill]}</dt><dd>{band ? `${band.low}–${band.high}` : 'Not scouted'}</dd></div>;
                })}
              </dl>
              {pending && <p role="status">{saved?.author} is scouting. Report due when you next advance or play.</p>}
              {report && <>
                <p className="muted">{report.author} · Season {report.season} · after {report.gamesPlayed} club games</p>
                {report.background && <p>Scout’s role estimate: {report.background.role} · {report.background.confidence} confidence</p>}
                {report.health && <p>{report.health.note} · {report.health.confidence} confidence</p>}
              </>}
              <button className="option-button" type="button" disabled={!scout || pending} onClick={() => scout && recruitment.onReport(player.id, scout.id, focus)}
                aria-label={`Request ${focus.toLowerCase()} report for ${player.name}`}>{report ? 'Refresh report' : 'Request report'}</button>
            </section>;
          })}
        </div>
      </>}
    </>}
  </article>;
}
