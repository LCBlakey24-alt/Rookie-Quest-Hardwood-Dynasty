import {useState} from 'react';
import type {LeagueCommand,LeagueView,BasicTactics} from '../game/sharedLeagueClient';
import {tacticOptions,defaultTactics} from '../game/tactics';
type Fixture=NonNullable<LeagueView['liveFixtures']>[number];
const basic=(v=defaultTactics):BasicTactics=>({pace:v.pace,offensiveFocus:v.offensiveFocus,defensiveStyle:v.defensiveStyle,reboundingFocus:v.reboundingFocus,usageFocus:v.usageFocus});
const labels:Record<keyof BasicTactics,string>={pace:'Pace',offensiveFocus:'Offense',defensiveStyle:'Defense',reboundingFocus:'Rebounding',usageFocus:'Player usage'};
export function PrivateFixturePanel({fixture,matchup,names,canAct,actionsAvailable=true,onAction}:{fixture:Fixture;matchup?:LeagueView['fixtures'][number];names:Map<string,string>;canAct:boolean;actionsAvailable?:boolean;onAction:(command:LeagueCommand)=>void}){
 const [five,setFive]=useState(fixture.own?.five??[]);
 const [tactics,setTactics]=useState(basic(fixture.own?.tactics));
 const [panel,setPanel]=useState<'lineup'|'tactics'>('lineup');
 const selfReady=fixture.ready[fixture.side],otherReady=fixture.ready[fixture.side==='home'?'away':'home'];
 const canEdit=canAct&&fixture.phase==='paused'&&!selfReady;
 return <section aria-label="Your live fixture">
   <h2>{names.get(matchup?.homeTeamId??'')??'Home'} vs {names.get(matchup?.awayTeamId??'')??'Away'}</h2>
   <p role="status">{fixture.phase==='waiting'?'Awaiting both managers':fixture.phase==='paused'?'Fixture paused':fixture.phase==='complete'?'Final score':'In play'} · You {selfReady?'ready':'waiting'} · Opponent {otherReady?'ready':'waiting'}</p>
   <p>Server score: <strong>{fixture.clock?.home??0} : {fixture.clock?.away??0}</strong> · {fixture.clock?.total??0} game minutes elapsed{fixture.clock&&' · Period '+(fixture.clock.index+1)+', '+fixture.clock.remaining+':00 remaining'}</p>
   {fixture.phase==='waiting'&&<button disabled={!canAct||selfReady} onClick={()=>onAction({kind:'fixture-ready',fixture:fixture.fixture})}>{selfReady?'Waiting for opponent':'Ready for tip-off'}</button>}
   {fixture.phase==='playing'&&<div className="private-actions">{fixture.nextStepAt===undefined&&<button disabled={!canAct} onClick={()=>onAction({kind:'fixture-step',fixture:fixture.fixture})}>Play next game minute</button>}<button disabled={!canAct||fixture.pauseRemaining===0} onClick={()=>onAction({kind:'fixture-pause',fixture:fixture.fixture})}>Pause fixture ({fixture.pauseRemaining} left)</button></div>}
   {fixture.phase==='paused'&&<>
     <nav aria-label="Paused coaching controls" className="private-actions"><button aria-pressed={panel==='lineup'} onClick={()=>setPanel('lineup')}>Lineup</button><button aria-pressed={panel==='tactics'} onClick={()=>setPanel('tactics')}>Tactics</button></nav>
     {panel==='lineup'?<><div className="private-tactics private-fixture-controls">{five.map((id,i)=><label key={i}>On court {i+1}<select aria-label={'On court '+(i+1)} disabled={!canEdit} value={id} onChange={e=>setFive(five.map((p,j)=>j===i?e.target.value:p))}>{fixture.own?.eligible.map(p=><option value={p.id} key={p.id} disabled={p.id!==id&&five.includes(p.id)}>{p.name} · {p.position}</option>)}</select></label>)}</div><button disabled={!canEdit||five.length!==5||new Set(five).size!==5} onClick={()=>onAction({kind:'fixture-five',fixture:fixture.fixture,five})}>Save fixture lineup</button></>:<><div className="private-tactics private-fixture-controls">{(Object.keys(tactics) as (keyof BasicTactics)[]).map(key=><label key={key}>{labels[key]}<select aria-label={labels[key]} disabled={!canEdit} value={tactics[key]} onChange={e=>setTactics({...tactics,[key]:e.target.value})}>{tacticOptions[key].map(x=><option key={x}>{x}</option>)}</select></label>)}</div><button disabled={!canEdit} onClick={()=>onAction({kind:'fixture-tactics',fixture:fixture.fixture,tactics})}>Save fixture tactics</button></>}
     <button disabled={!canAct||selfReady} onClick={()=>onAction({kind:'fixture-resume',fixture:fixture.fixture})}>{selfReady?'Waiting for opponent to resume':'Ready to resume'}</button>
   </>}
   <p className="private-note">{!actionsAvailable?'Read-only maintenance: fixture clock and decisions are stopped.':fixture.nextStepAt===undefined?'This legacy private match advances on request.':'The server advances the clock automatically while either manager has this campaign open. If both disconnect, it resumes at the next minute on reconnect; paused matches still require both managers.'} Other fixtures are not paused. Your opponent cannot see your coaching choices.</p>
 </section>;
}
