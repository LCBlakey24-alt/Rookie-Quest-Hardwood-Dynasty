import { useState } from 'react';
import type { Player } from '../types/basketball';
import { teamTrainingIntensities } from '../game/teamTrainingEffects';
import { TRAINING_PERIODS, type TrainingLogEntry, type TrainingMonthDay } from '../game/teamTrainingPlan';
import { playerTrainingProgrammes, playerTrainingSkills, playerTrainingPositions, trainingTarget, type PlayerTrainingAssignment, type PlayerTrainingTarget } from '../game/individualTrainingTargets';
import { adjacentPositions, positionFamiliarity, secondaryPositions } from '../game/positionFamiliarity';
import { fixtureDate } from '../game/fixtureCalendar';

type Props = {
  players: readonly Player[];
  date: TrainingMonthDay;
  busy?: boolean;
  reports: readonly TrainingLogEntry[];
  onAssign: (day: number, player: string, assignment?: PlayerTrainingAssignment) => void;
};

export function PlayerTrainingDay({ players, date, busy, reports, onAssign }: Props) {
  const [selected, setSelected] = useState('');
  const [notice, setNotice] = useState('');
  const player = players.find(p => p.id === selected) ?? players[0];
  const assigned = date.individuals ?? {};
  const fullRest = Object.values(date.plan).some(row => row?.session === 'rest');
  const noEdits = date.locked || Boolean(date.match || busy || fullRest);
  const latest = player ? reports.filter(row => row.playerId === player.id).slice(-4).reverse() : [];
  return <section className="team-training-editor" aria-label="Player training day">
    <h4>{fixtureDate(date.day, true)} · Individual training</h4>
    <p className="muted">One drill per player per date. If a drill shares a slot with team practice, it replaces that practice for that player only. Full rest or fixture recovery takes priority.</p>
    {date.match && <p>Match day: {date.match}. No individual training can be scheduled.</p>}
    {!date.match && fullRest && <p>Team full rest. Individual sessions won’t run on this date.</p>}
    {!date.match && date.locked && !fullRest && <p className="muted">This date is locked.</p>}
    {player ? <>
      <label>Training player <select aria-label="Training player" value={player.id} onChange={event => { setSelected(event.target.value); setNotice(''); }}>
        {players.map(candidate => <option value={candidate.id} key={candidate.id}>{candidate.name} · {candidate.position}{assigned[candidate.id] ? ' · Assigned' : ''}</option>)}
      </select></label>
      <p>Primary {player.position} · {secondaryPositions(player).length ? 'Secondary: ' + secondaryPositions(player).join(', ') : 'No secondary role mastered yet'} · {adjacentPositions(player.position).map(position => position + ' familiarity: ' + positionFamiliarity(player, position)).join(' · ')}</p>
      {player.injury && <p className="muted">Currently injured. The player will sit out if still injured when this drill runs.</p>}
      <AssignmentForm key={date.day + ':' + player.id + ':' + JSON.stringify(assigned[player.id] ?? null)}
        player={player} assignment={assigned[player.id]} locked={noEdits}
        save={value => { onAssign(date.day, player.id, value); setNotice(value ? 'Individual assignment saved for ' + player.name + '.' : 'Assignment removed.'); }} />
      {notice && <p role="status" className="muted">{notice}</p>}
      {Object.keys(assigned).some(id => players.some(p => p.id === id)) && <>
        <h5>Assignments on this date</h5>
        <ul className="team-training-reports">{players.filter(p => assigned[p.id]).map(p => <li key={p.id}>
          <strong>{p.name}</strong><span>{assigned[p.id].period} · {trainingTarget(assigned[p.id].target)?.label} · {assigned[p.id].intensity}</span>
        </li>)}</ul>
      </>}
      <h5>Recent individual training reports for {player.name}</h5>
      {latest.length ? <ul className="team-training-reports">{latest.map(report => <li key={report.day + ':' + report.period}>
        <strong>{fixtureDate(report.day)} · {report.title} · {report.coach}</strong><span>{report.detail}</span>
      </li>)}</ul> : <p className="muted">No completed individual reports yet.</p>}
    </> : <p>No rostered players to assign.</p>}
  </section>;
}

function AssignmentForm({ player, assignment, locked, save }: {
  player:Player;
  assignment?: PlayerTrainingAssignment; locked: boolean; save: (value?: PlayerTrainingAssignment) => void;
}) {
  const [draft, setDraft] = useState<PlayerTrainingAssignment>(assignment ?? {period:'afternoon', target:{kind:'programme',id:'offence'}, intensity:'Light'});
  const targetOptions = draft.target.kind === 'programme' ? playerTrainingProgrammes : draft.target.kind === 'position' ? Object.fromEntries(adjacentPositions(player.position).map(p=>[p,playerTrainingPositions[p]])) : playerTrainingSkills;
  const setKind = (kind: PlayerTrainingTarget['kind']) => setDraft({...draft,
    target: kind === 'programme' ? {kind,id:'offence'} : kind==='position' ? {kind,id:adjacentPositions(player.position)[0]} : {kind,id:'corner'}});
  if (locked) return assignment ? <p>{trainingTarget(assignment.target)?.label} · {assignment.period} · {assignment.intensity}</p> : null;
  return <fieldset className="team-training-slots">
    <legend>Individual assignment</legend>
    <div className="team-training-slot">
      <label>Focus type <select aria-label="Focus type" value={draft.target.kind}
        onChange={event => setKind(event.target.value === 'position' ? 'position' : event.target.value === 'skill' ? 'skill' : 'programme')}>
        <option value="programme">Broad programme</option><option value="skill">Specific skill</option><option value="position">Adjacent position practice</option>
      </select></label>
      <label>Individual focus <select aria-label="Individual focus" value={draft.target.id} onChange={event => {
        const candidate = {...draft.target, id:event.target.value};
        if (trainingTarget(candidate)) setDraft({...draft, target:candidate as PlayerTrainingTarget});
      }}>
        {Object.entries(targetOptions).map(([id,target]) => <option key={id} value={id}>{target.label}</option>)}
      </select></label>
    </div>
    <div className="team-training-slot">
      <label>Individual time <select aria-label="Individual time" value={draft.period}
        onChange={event => setDraft({...draft,period:event.target.value as PlayerTrainingAssignment['period']})}>
        {TRAINING_PERIODS.map(period => <option key={period} value={period}>{period[0].toUpperCase() + period.slice(1)}</option>)}
      </select></label>
      <label>Individual intensity <select aria-label="Individual intensity" value={draft.intensity}
        onChange={event => setDraft({...draft,intensity:event.target.value as PlayerTrainingAssignment['intensity']})}>
        {teamTrainingIntensities.map(intensity => <option key={intensity} value={intensity}>{intensity}</option>)}
      </select></label>
    </div>
    <div className="team-training-slot">
      <button type="button" className="secondary-action" onClick={() => save(draft)}>Save individual assignment</button>
      {assignment && <button type="button" className="secondary-action" onClick={() => save()}>Remove individual assignment</button>}
    </div>
  </fieldset>;
}
