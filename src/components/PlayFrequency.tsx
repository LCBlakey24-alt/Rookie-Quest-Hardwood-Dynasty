import { validPlayFrequency } from '../game/tactics';
import '../styles/play-frequency.css';
export function PlayFrequency({value,disabled,onChange}:{value?:number;disabled?:boolean;onChange:(value:number|undefined)=>void}){
 const frequency=validPlayFrequency(value);
 return <div className="play-frequency">
  <label>Set-play frequency <span className="chip">{frequency===undefined?'Auto':frequency+'%'}</span>
   <input aria-label="Set-play frequency" type="range" min={0} max={100} step={5} value={frequency??40} disabled={disabled} onChange={event=>onChange(Number(event.target.value))}/>
  </label>
  <div className="play-frequency-scale"><small>0 · Read & react</small><button type="button" className="option-button" disabled={disabled||frequency===undefined} onClick={()=>onChange(undefined)}>Auto</button><small>100 · Call whenever viable</small></div>
  <small className="muted">Target chance of a featured call per possession. Transition, rebounds and defence can override it.</small>
 </div>
}