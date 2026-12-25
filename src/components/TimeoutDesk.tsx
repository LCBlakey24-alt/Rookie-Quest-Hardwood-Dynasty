import { useLayoutEffect, useRef, useState } from 'react';
import { eligibleLivePlayers, livePeriodLabel, liveTime, selectLiveFive, setLiveFive, type LiveCoaching } from '../game/liveCoaching';
import { availableTimeouts } from '../game/liveTimeouts';
import { setPlays, tacticOptions, type TacticalSettings } from '../game/tactics';
import { playbookCall } from '../game/playbook';
import { PlayFrequency } from './PlayFrequency';
import { ScoringPriority } from './ScoringPriority';
import { OffensiveRotation } from './OffensiveRotation';
import type { MatchAtBreak } from '../game/simulateGame';
import './interval-team-talk.css';
import './timeout-desk.css';

export function TimeoutDesk({match,live,onTactics,onFive,onEnd,exportSave}:{
  match:MatchAtBreak; live:LiveCoaching; onTactics:(value:TacticalSettings)=>void;
  onFive:(five:string[]|null)=>void; onEnd:()=>void; exportSave:()=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const first=useRef<HTMLButtonElement>(null);
  const [tab,setTab]=useState<'plan'|'lineup'>('plan');
  const [slot,setSlot]=useState(0);
  const time=liveTime(live);
  const grant=live.timeouts?.grants.at(-1);
  const five=selectLiveFive(match,live,live.sides);
  const candidates=eligibleLivePlayers(match,live);
  const left=live.timeouts?availableTimeouts(time,live.timeouts.grants):0;
  const name=(id:string)=>match[live.sides].team.roster.find(p=>p.id===id)?.name??id;
  useLayoutEffect(()=>{dialog.current?.showModal();first.current?.focus()},[]);
  if(!grant)return null;
  return <dialog ref={dialog} className="interval-talk-dialog timeout-desk" data-controller-required aria-labelledby="timeout-heading" onCancel={e=>e.preventDefault()}>
    <header><h2 id="timeout-heading">Charged timeout · {livePeriodLabel(grant.period,live.rules)} {grant.remaining}:00</h2>
      <p>{match.home.team.shortName} {time.home}–{time.away} {match.away.team.shortName} · {left} left this window</p>
      <p>Granted after {grant.reason}. The game clock is stopped. {live.strain?'One minute of recovery applied.':'60-second timeout recorded.'}</p></header>
    <nav aria-label="Timeout controls" className="timeout-tabs">
      <button ref={first} type="button" className="secondary-action" aria-pressed={tab==='plan'} onClick={()=>setTab('plan')}>Tactics</button>
      <button type="button" className="secondary-action" aria-pressed={tab==='lineup'} onClick={()=>setTab('lineup')}>Substitutions</button>
    </nav>
    <div className="interval-talk-content">
      {tab==='plan'?<section className="timeout-plan" aria-label="Timeout tactics">
        <label>Pace<select aria-label="Timeout pace" value={live.tactics.pace} onChange={e=>onTactics({...live.tactics,pace:e.target.value as TacticalSettings['pace']})}>{tacticOptions.pace.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Offence<select aria-label="Timeout offence" value={live.tactics.offensiveFocus} onChange={e=>onTactics({...live.tactics,offensiveFocus:e.target.value as TacticalSettings['offensiveFocus']})}>{tacticOptions.offensiveFocus.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Defence<select aria-label="Timeout defence" value={live.tactics.defensiveStyle} onChange={e=>onTactics({...live.tactics,defensiveStyle:e.target.value as TacticalSettings['defensiveStyle']})}>{tacticOptions.defensiveStyle.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Rebounding<select aria-label="Timeout rebounding" value={live.tactics.reboundingFocus} onChange={e=>onTactics({...live.tactics,reboundingFocus:e.target.value as TacticalSettings['reboundingFocus']})}>{tacticOptions.reboundingFocus.map(x=><option key={x}>{x}</option>)}</select></label>
        {match.playbookEnabled&&<label>Set play<select aria-label="Timeout set play" value={live.tactics.setPlay??''} onChange={e=>onTactics({...live.tactics,setPlay:playbookCall(e.target.value)})}><option value="">No set play</option>{setPlays.map(x=><option key={x}>{x}</option>)}</select></label>}
      {match.playbookEnabled&&<ScoringPriority brief tactics={live.tactics} roster={match[live.sides].team.roster} onChange={onTactics}/>}
        {match.playbookEnabled&&<OffensiveRotation brief value={live.tactics.offensiveRotation} onChange={offensiveRotation=>onTactics({...live.tactics,offensiveRotation})}/>}
        {match.playbookEnabled&&<PlayFrequency value={live.tactics.setPlayFrequency} disabled={!live.tactics.setPlay} onChange={setPlayFrequency=>onTactics({...live.tactics,setPlayFrequency})}/>}
      </section>:<section aria-label="Timeout substitutions">
        <p>Next five: {five.map(name).join(', ') || 'No eligible lineup'}</p>
        <div className="timeout-plan">
          <label>Replace<select aria-label="Timeout replace player" value={slot} onChange={e=>setSlot(Number(e.target.value))}>{five.map((id,index)=><option value={index} key={id}>{name(id)}</option>)}</select></label>
          <label>With<select aria-label="Timeout substitute" value="" onChange={e=>onFive(five.map((id,index)=>index===slot?e.target.value:id))}><option value="">Choose eligible teammate</option>{candidates.filter(p=>!five.includes(p.id)).map(p=><option key={p.id} value={p.id} disabled={setLiveFive(match,live,five.map((id,index)=>index===slot?p.id:id))===live}>{p.name} · {p.position}</option>)}</select></label>
        </div>
        <button type="button" className="secondary-action" disabled={!live.manualFive} onClick={()=>onFive(null)}>Use Auto-Rotation</button>
      </section>}
    </div>
    <footer><button type="button" className="secondary-action" onClick={exportSave}>Export Save</button>
      <button type="button" className="primary-action" onClick={onEnd}>End timeout</button></footer>
  </dialog>
}
