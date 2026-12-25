import { useEffect, useState } from 'react';
import { matchdayListLimit, selectFixtureRotation } from '../game/matchdayList';
import type { CompetitionRulesId } from '../game/competitionRules';
import { RotationPlanner } from './RotationPlanner';
import { balanceManualMinutes,advisedRotation } from '../game/rotationTimeline';
import { LineupCourt } from './LineupCourt';
import { PlayerPortrait } from './PlayerPortrait';
import { setPlays, tacticOptions, type TacticalSettings } from '../game/tactics';
import { PlaybookPanel } from './PlaybookPanel';
import { PlayerRolesPanel } from './PlayerRolesPanel';
import { PlayFrequency } from './PlayFrequency';
import { ScoringPriority } from './ScoringPriority';
import { OffensiveRotation } from './OffensiveRotation';
import { findPlayPair, playbookCall, playNotes, usesPlayPair, type CoachPlayProfile } from '../game/playbook';
import {
  getRotationEntry,
  getRotationWarnings,
  getSortedRotationPlayers,
  getTotalRotationMinutes,
  normaliseRotation,
  STARTER_COUNT,
  regulationRotationMinutes,
  updateRotationStarter,
} from '../game/rotation';
import type { RotationPlan, Team } from '../types/basketball';

type TacticsScreenProps = {
  team: Team;
  rules?: CompetitionRulesId;
  playCoach?: CoachPlayProfile;
  tactics: TacticalSettings;
  rotationPlan: RotationPlan;
  onRotationChange: (nextRotation: RotationPlan) => void;
  onTacticsChange: (nextTactics: TacticalSettings) => void;
};

const tacticalGroups = [
  {
    key: 'pace',
    label: 'Pace',
    helper: 'Controls how quickly your team looks to attack after winning possession.',
  },
  {
    key: 'offensiveFocus',
    label: 'Offensive Focus',
    helper: 'Decides where your best scoring chances should come from.',
  },
  {
    key: 'defensiveStyle',
    label: 'Defensive Style',
    helper: 'Choose how your team defends: match up player to player, defend areas of the floor, or press.',
  },
  {
    key: 'reboundingFocus',
    label: 'Rebounding Focus',
    helper: 'Balances transition defence against extra offensive rebound chances.',
  },
  {
    key: 'usageFocus',
    label: 'Usage Focus',
    helper: 'Controls who receives the most offensive possessions.',
  },
] as const;

export function TacticsScreen({ team, rules, tactics, rotationPlan, onRotationChange, onTacticsChange, playCoach }: TacticsScreenProps) {
  const rotation = normaliseRotation(team, rotationPlan);
  const [tab,setTab]=useState<'Lineup'|'Manual minutes'|'Instructions'|'Game-day list'|'Playbook'|'Scoring'|'Timeline'|'Player roles'|'Club controls'>('Lineup');
  const [minutesPage,setMinutesPage]=useState(0);
  const [pageSize,setPageSize]=useState(()=>typeof window!=='undefined'&&window.innerHeight<500?2:window.innerHeight<850?4:5);
  useEffect(()=>{const resize=()=>setPageSize(window.innerHeight<500?2:window.innerHeight<850?4:5);window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
  const advice=playCoach?advisedRotation(team,rotation,playCoach.knowledge):undefined;
  const rows=getSortedRotationPlayers(team,rotation);
  const lastPage=Math.max(0,Math.ceil(rows.length/pageSize)-1),page=Math.min(minutesPage,lastPage);
  const warnings = getRotationWarnings(team, rotation);
  const maxMinutes = regulationRotationMinutes(team);
  const targetTeamMinutes = maxMinutes * STARTER_COUNT;
  const totalMinutes = getTotalRotationMinutes(rotation);
  const listLimit = matchdayListLimit(rules);
  const preview = selectFixtureRotation(team, rotation, rules);
  const dressedIds = new Set(preview.map(row => row.playerId));
  const omitted = team.roster.filter(p => !dressedIds.has(p.id));
  const play = playbookCall(tactics.setPlay);
  const pair = play && findPlayPair(play, team.roster, tactics, rotation, true);

  function clearTimeline(){if(tactics.rotationTimeline)onTacticsChange({...tactics,rotationTimeline:undefined});}
  function changeMinutes(next:RotationPlan){clearTimeline();onRotationChange(next);}
  function handleStarterToggle(playerId: string, shouldStart: boolean) {
    changeMinutes(updateRotationStarter(team, rotation, playerId, shouldStart));
  }

  function handleMinutesChange(playerId: string, minutes: number) {
    changeMinutes(balanceManualMinutes(team, rotation, playerId, minutes));
  }

  return (
    <section className="tactics-screen" data-tactics-focus={(['Playbook','Scoring','Player roles','Lineup','Manual minutes','Timeline'].includes(tab)) || undefined}>
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Tactical Setup</p>
          <h3>{team.name} game plan</h3>
        </div>
        <span className="chip">{team.playStyle}</span>
      </div>

      <nav className="tactics-view-tabs" aria-label="Tactics tabs">{(['Lineup','Manual minutes','Instructions','Playbook','Scoring','Timeline','Player roles','Club controls',...(listLimit === undefined ? [] : ['Game-day list'] as const)] as const).map(name=><button type="button" className={tab===name?'option-button active':'option-button'} key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>{name}</button>)}</nav>
      {tab==='Club controls'&&<article className="panel" aria-label="Club controls"><p>Use the club calendar, Advance, inbox and contacts above. Return to a tactics tab to manage your team.</p></article>}
      {tab==='Player roles'&&<PlayerRolesPanel team={team} tactics={tactics} onChange={onTacticsChange}/>}
      {tab==='Scoring'&&<article className="panel tactics-scoring"><h3>Scoring priorities</h3><ScoringPriority tactics={tactics} roster={team.roster} onChange={onTacticsChange}/></article>}
       {tab==='Playbook'&&<PlaybookPanel rotation={tactics.offensiveRotation} onRotation={offensiveRotation=>onTacticsChange({...tactics,offensiveRotation})} play={play} frequency={tactics.setPlayFrequency} onFrequency={setPlayFrequency=>onTacticsChange({...tactics,setPlayFrequency})} onChoose={setPlay=>{const next={...tactics};if(setPlay)next.setPlay=setPlay;else delete next.setPlay;onTacticsChange(next);}}/>}
      {tab==='Lineup'&&<LineupCourt team={team} rotation={rotation} onChange={changeMinutes}/>}
      {tab==='Timeline'&&<RotationPlanner team={team} plan={rotation} fixture={preview} timeline={tactics.rotationTimeline} onClear={clearTimeline} onSave={(rotationTimeline,p)=>{onRotationChange(p);onTacticsChange({...tactics,rotationTimeline});}}/>}
      {tab==='Game-day list' && listLimit !== undefined && <article className="panel" aria-label="Fixture list preview">
        <div className="panel-header"><div><p className="eyebrow">Provisional game-day list</p><h3>{preview.length}/{listLimit} places · {omitted.length} not dressed</h3></div><span className="chip">{team.roster.length} current squad</span></div>
        <p>For new fixtures in this fictional competition. This limit applies to the game-day list, not your contracted roster. Staff selection, injury and workload are finalised at tip-off.</p>
        {omitted.length > 0 ? <ul>{omitted.map(p => <li key={p.id}>{p.name} · not in this provisional game-day list</li>)}</ul> : <p>All current squad members fit the provisional game-day list.</p>}
        <p>Players not dressed cannot come off the bench. Rank the bench, adjust minutes or swap the starting lineup to change the provisional list. Zero-minute dressed players provide emergency cover.</p>
        <p className="muted">Nationality, licence quotas and other federation approvals are not modelled here.</p>
        <button type="button" className="secondary-action" onClick={()=>setTab('Lineup')}>Back to lineup</button>
      </article>}
      {tab==='Manual minutes'&&<article className="panel tactics-panel manual-rotation-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Rotation Manager</p>
            <h3>Minutes and starters</h3>
          </div>
          <span className={totalMinutes === targetTeamMinutes ? 'chip' : 'chip warning'}>{totalMinutes}/{targetTeamMinutes} minutes</span>
        </div>

        {warnings.length > 0 && (
          <div className="assistant-notes" style={{ marginBottom: '1rem' }}>
            {warnings.map((warning) => (
              <div className="assistant-note" key={warning}>
                <strong>Rotation warning</strong>
                <span>{warning}</span>
              </div>
            ))}
          </div>
        )}

        <div className="roster-table rotation-manager-table">
          <div className="roster-row roster-row-header">
            <span>Player</span>
            <span>Squad role</span>
            <span>Starter</span>
            <span>Minutes</span>
            <span>Fatigue</span>
          </div>

          {rows.slice(page*pageSize,page*pageSize+pageSize).map((player) => {
            const entry = getRotationEntry(rotation, player.id)!;
            return (
              <div className="roster-row" key={player.id}>
                <div className="rotation-player-id">
                  <PlayerPortrait player={player} team={team} compact decorative />
                  <div><strong>{player.name}</strong><small>{player.position} · {player.archetype}</small></div>
                </div>
                <span className={`role-pill role-${player.role.toLowerCase()}`}>{player.role}</span>
                <button
                  type="button"
                  aria-label={`${entry.isStarter ? 'Starter' : 'Bench'} · ${player.name}`}
                  aria-pressed={entry.isStarter}
                  className={entry.isStarter ? 'option-button active' : 'option-button'}
                  onClick={() => handleStarterToggle(player.id, !entry.isStarter)}
                >
                  {entry.isStarter ? 'Starter' : 'Bench'}
                </button>
                <label className="rotation-manager-minutes"><span>Minutes</span><input
                  aria-label={`${player.name} expected minutes`}
                  className="minutes-input"
                  max={maxMinutes}
                  min={0}
                  onChange={(event) => handleMinutesChange(player.id, Number(event.target.value))}
                  type="number"
                  value={entry.minutes}
                />{advice&&<small>Coach: {getRotationEntry(advice,player.id)?.minutes??0} min</small>}</label>
                <div className="rotation-manager-fatigue"><span>Fatigue</span><Meter value={player.fatigue ?? 0} /></div>
              </div>
            );
          })}
        </div>
        <div className="option-row"><button type="button" className="option-button" disabled={page===0} onClick={()=>setMinutesPage(page-1)}>Previous players</button><span>{page+1}/{lastPage+1}</span><button type="button" className="option-button" disabled={page>=lastPage} onClick={()=>setMinutesPage(page+1)}>Next players</button>{advice&&<button type="button" className="option-button" onClick={()=>changeMinutes(advice)}>Apply {playCoach?.name}'s advice</button>}</div>
        {playCoach&&<small className="muted">{playCoach.name} recommends minutes from skill, form, fatigue and role. The plan stays within {targetTeamMinutes} player-minutes.</small>}
      </article>}

      {tab==='Instructions'&&<><article className="panel tactics-panel" aria-label="Set-play plan">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Offensive Playbook</p>
            <h3>Featured set play</h3>
          </div>
        </div>
        <label>Set play <select aria-label="Set play" value={play ?? ''} onChange={(event) => {
          const setPlay = playbookCall(event.target.value);
          const next = { ...tactics };
          if (setPlay) next.setPlay = setPlay;
          else delete next.setPlay;
          onTacticsChange(next);
        }}>
          <option value="">No set play</option>
          {setPlays.map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <OffensiveRotation value={tactics.offensiveRotation} onChange={offensiveRotation=>onTacticsChange({...tactics,offensiveRotation})}/>
        <PlayFrequency value={tactics.setPlayFrequency} disabled={!play} onChange={setPlayFrequency=>onTacticsChange({...tactics,setPlayFrequency})}/>
        <p className="muted">{play ? `${playNotes[play].description} Best fit: ${playNotes[play].fit}.`
          : 'No set play leaves your normal offensive instructions in control.'}</p>
        {playCoach && <p className="muted"><strong>{playCoach.name}</strong> · {playCoach.style} · favours {playCoach.preferredPlay}.</p>}
        {play && usesPlayPair(play) && <p className="muted">{pair ? `Planned rotation fit: ${pair.handler.name} → ${pair.receiver.name}. They must share the floor to link up in Coach Live.`
          : 'No healthy handler-and-receiver fit in the planned rotation. The set still influences shot choices, but there is no matching combination shown.'}
          {playCoach?.preferredPlay === play && pair ? ' Coach and player styles match for the intended shot.' : ''}</p>}
      </article>

      <section className="tactics-grid tactics-grid-wide">
        <article className="panel tactics-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Tactical Controls</p>
              <h3>Match instructions</h3>
            </div>
            <span className="chip">Live modifiers</span>
          </div>

          <div className="tactical-control-list">
            {tacticalGroups.map((group) => (
              <div className="tactical-control" key={group.key}>
                <div>
                  <strong>{group.label}</strong>
                  <span>{group.helper}</span>
                </div>
                <div className="option-row">
                  {tacticOptions[group.key].map((option) => (
                    <button
                      className={option === tactics[group.key] ? 'option-button active' : 'option-button'}
                      key={option}
                      onClick={() => onTacticsChange({ ...tactics, [group.key]: option })}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="panel tactics-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Expected Effects</p>
              <h3>Pre-game preview</h3>
            </div>
            <span className="chip">Forecast</span>
          </div>
          <div className="assistant-notes">
            <Note title="Expected Pace" body={getExpectedPace(tactics.pace)} />
            <Note title="Variance" body={getExpectedVariance(tactics.offensiveFocus, tactics.defensiveStyle)} />
            <Note title="Fatigue Pressure" body={getFatiguePressure(tactics.pace, totalMinutes, targetTeamMinutes)} />
            <Note title="Rebounding Tradeoff" body={tactics.reboundingFocus === 'Crash Boards' ? 'More second-chance boards, weaker transition cover.' : 'Safer transition shape, fewer extra boards.'} />
          </div>
        </article>

      </section></>}
    </section>
  );
}

type MeterProps = {
  value: number;
};

function Meter({ value }: MeterProps) {
  return (
    <div className="meter-cell" aria-label={`${value} out of 100`}>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${value}%` }} />
      </div>
      <span>{value}</span>
    </div>
  );
}

function getExpectedPace(pace: TacticalSettings['pace']) {
  if (pace === 'Fast') return 'High-possession game with quicker shots and transitions.';
  if (pace === 'Slow') return 'Controlled tempo with fewer possessions and lower score volatility.';
  return 'Balanced pace with moderate possession count.';
}

function getExpectedVariance(offense: TacticalSettings['offensiveFocus'], defense: TacticalSettings['defensiveStyle']) {
  if (offense === 'Three-Point Heavy' || defense === 'Press') return 'Higher swing outcomes; hot/cold stretches are more likely.';
  if (offense === 'Inside' && defense === 'Zone') return 'Moderate variance; efficiency depends on paint control.';
  return 'Stable variance profile with fewer extreme score swings.';
}

function getFatiguePressure(pace: TacticalSettings['pace'], totalMinutes: number, targetTeamMinutes: number) {
  if (pace === 'Fast' && totalMinutes < targetTeamMinutes - 6) return 'High fatigue risk from fast pace and short rotation.';
  if (pace === 'Fast') return 'Moderate-high fatigue pressure; monitor heavy-minute players.';
  if (pace === 'Slow') return 'Lower fatigue pressure and steadier workloads.';
  return 'Moderate fatigue pressure.';
}

type NoteProps = {
  title: string;
  body: string;
};

function Note({ title, body }: NoteProps) {
  return (
    <div className="assistant-note">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}
