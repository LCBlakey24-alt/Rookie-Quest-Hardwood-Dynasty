import { scoringPriority, scoringPriorities, selectedScoringIds, tacticOptions, type TacticalSettings } from '../game/tactics';
import type { Player } from '../types/basketball';
export function ScoringPriority({tactics,roster,onChange,brief=false}:{tactics:TacticalSettings;roster:readonly Player[];onChange:(t:TacticalSettings)=>void;brief?:boolean}){
 const priority=scoringPriority(tactics.scoringPriority),ids=selectedScoringIds(tactics.scoringPlayerIds);
 const elig=roster.filter(p=>!p.injury);
 return <section className="scoring-priority" aria-label="Scoring priorities">
 {!brief&&<label>Shot location preference<select aria-label="Shot location preference" value={tactics.offensiveFocus} onChange={e=>onChange({...tactics,offensiveFocus:e.target.value as TacticalSettings['offensiveFocus']})}>{tacticOptions.offensiveFocus.map(v=><option key={v}>{v}</option>)}</select></label>}
 <label>Primary scorers<select aria-label="Primary scorers" value={priority} onChange={e=>onChange({...tactics,scoringPriority:scoringPriority(e.target.value)})}>{scoringPriorities.map(x=><option key={x}>{x}</option>)}</select></label>
 {priority==='Selected players'&&<><label>Add target ({ids.length}/5)<select aria-label="Add scoring target" value="" disabled={ids.length>=5} onChange={e=>onChange({...tactics,scoringPlayerIds:selectedScoringIds([...ids,e.target.value])})}><option value="">Choose player</option>{elig.filter(p=>!ids.includes(p.id)).map(p=><option key={p.id} value={p.id}>{p.name} · {p.position}</option>)}</select></label>
 <div className="option-row">{ids.map(id=><button type="button" className="option-button" key={id} onClick={()=>onChange({...tactics,scoringPlayerIds:ids.filter(x=>x!==id)})} aria-label={'Remove scoring target '+(roster.find(p=>p.id===id)?.name??id)}>{roster.find(p=>p.id===id)?.name??'Unavailable'} ×</button>)}</div></>}
 {!brief&&<small className="muted">Top three ranks available players for your chosen shot location. Selected targets receive more looks when on the floor, but teammates can still shoot when open.</small>}
 </section>
}