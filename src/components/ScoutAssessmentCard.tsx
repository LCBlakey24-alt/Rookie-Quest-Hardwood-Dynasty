import { useState } from 'react';
import type { ScoutAssessment } from '../game/scoutAssessment';
export function ScoutAssessmentCard({assessment,author,stale=false}:{assessment?:ScoutAssessment;author?:string;stale?:boolean}){
 const [tab,setTab]=useState<'Projection'|'Strengths'|'Concerns'>('Projection');
 return <section aria-label="Written scout assessment" className="scout-assessment">
  {!assessment?<p className="muted">No written verdict recorded yet. Request a new scouting assessment.</p>:<>
   <p><strong>{author??'Scouting staff'}</strong> · {assessment.confidence} confidence {stale&&'· Previous season (stale)'}</p>
   <nav className="option-row" aria-label="Assessment sections">{(['Projection','Strengths','Concerns'] as const).map(x=><button key={x} type="button" className="option-button" aria-pressed={tab===x} onClick={()=>setTab(x)}>{x}</button>)}</nav>
   {tab==='Projection'?<><p>{assessment.projection}</p>{assessment.comparison&&<p>{assessment.comparison}</p>}</>:<ul>{(tab==='Strengths'?assessment.strengths:assessment.concerns).length?(tab==='Strengths'?assessment.strengths:assessment.concerns).map(x=><li key={x}>{x}</li>):<li>No clear {tab==='Strengths'?'strengths':'concerns'} established from this evidence.</li>}</ul>}
   <small className="muted">A scouting opinion, not a guaranteed outcome.</small>
  </>}
 </section>;
}