import { useCurrency } from './useCurrency';
import { useState } from 'react';
import { budgetForCamp, type CampResult } from '../game/developmentCamps';
import { departmentMembers, type StaffDepartment } from '../game/staffDepartment';
import type { CareerHistory } from '../types/careerSave';
import { calendarModeFor } from '../game/competitionRules';
import { routineWording } from '../game/routineWording';

export function CampReports({ history, season, department }: { history: CareerHistory; season: number; department?: StaffDepartment }) {
  const { compact: formatMoney } = useCurrency();
  const [scoutId, setScoutId] = useState('');
  const [reviewed, setReviewed] = useState<{ scout: string; playerId: string } | null>(null);
  const reports = Array.isArray(history.campResults) ? [...history.campResults].reverse() : [];
  const latest = reports[0];
  const scouts = departmentMembers(department).filter((member) => member.role.toLowerCase().includes('scout'));
  const scout = scouts.find(({ id }) => id === scoutId) ?? scouts[0];
  if (!latest) return null;
  const wording = routineWording(calendarModeFor(history.competitionRulesId));
  return <article className="panel" aria-label="Offseason camp reports">
    <h4>Offseason camp reports</h4>
    <p>Development fund: {formatMoney(budgetForCamp(history, season))} available for this offseason.</p>
    <CampReport report={latest} fatigue={wording.campFatigue} />
    {reports.length > 1 && <details><summary>Earlier camp reports</summary>
      {reports.slice(1).map((report) => <CampReport key={report.season} report={report} fatigue={wording.campFatigue} />)}
    </details>}
    {scout && <>
      <label htmlFor="camp-review-scout">Scout</label>{' '}
      <select id="camp-review-scout" value={scout.id} onChange={(event) => { setScoutId(event.target.value); setReviewed(null); }}>
        {scouts.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>{' '}
      <button className="secondary-action" onClick={() => setReviewed({ scout: scout.name, playerId: latest.playerId })}>
        Ask for a development read
      </button>
      {reviewed && <ScoutRead reports={reports} {...reviewed} />}
    </>}
  </article>;
}

function CampReport({ report, fatigue }: { report: CampResult; fatigue: (value: number) => string }) {
  const { compact: formatMoney } = useCurrency();
  return <section aria-label={`Season ${report.season} camp`}>
    <p><strong>After Season {report.season} · {report.playerName}</strong> · {report.provider} · {report.fee ? formatMoney(report.fee) : 'No fee'}</p>
    {report.status === 'no-show' ? <p>Did not attend. No skill gain. {report.fee > 0 && 'Fee not refunded.'}</p> :
      <ul>{report.changes.map(({ skill, label, before, after }) =>
        <li key={skill}>{label}: {before === after ? `${before} · no gain` : `${before} → ${after}`}</li>)}</ul>}
    {report.assessment&&<details open><summary>Pre-season assessment · {report.assessment.outcome}</summary>
      <dl className="world-skill-grid">
        <div><dt>Overall</dt><dd>{report.assessment.before.overall} → {report.assessment.after.overall}</dd></div>
        <div><dt>Expected Peak</dt><dd>{report.assessment.before.expectedPeak} → {report.assessment.after.expectedPeak}</dd></div>
        <div><dt>Fatigue</dt><dd>{report.assessment.before.fatigue} → {report.assessment.after.fatigue}</dd></div>
        <div><dt>Morale</dt><dd>{report.assessment.before.morale} → {report.assessment.after.morale}</dd></div>
      </dl><p className="muted">This compares the same returning player immediately before and after camp, not a fabricated future performance forecast. Skill gains are shown above.</p></details>}
    <p>{fatigue(report.fatigue)} {report.moraleChange < 0 ? `Morale ${report.moraleChange}.` : 'No morale change.'}</p>
  </section>;
}

function ScoutRead({ reports, scout, playerId }: { reports: CampResult[]; scout: string; playerId: string }) {
  const attended = reports.filter((r) => r.playerId === playerId && r.status === 'attended');
  const evidence = new Map<string, { label: string; tried: number; improved: number; points: number }>();
  for (const r of attended) for (const c of r.changes) {
    const row = evidence.get(c.skill) ?? { label: c.label, tried: 0, improved: 0, points: 0 };
    row.tried++;
    row.improved += Number(c.after > c.before);
    row.points += c.after - c.before;
    evidence.set(c.skill, row);
  }
  const best = [...evidence.values()].filter((r) => r.tried >= 2 && r.points > 0).sort((a, b) => b.points - a.points)[0];
  return <p role="status"><strong>{scout}:</strong> {best
    ? `${best.label} has responded to training: ${best.points} points gained in ${best.improved} of ${best.tried} attended camps. I’d treat that as a clue, not a guarantee.`
    : 'There isn’t enough repeated evidence on one skill to judge how this player responds to training.'}</p>;
}
