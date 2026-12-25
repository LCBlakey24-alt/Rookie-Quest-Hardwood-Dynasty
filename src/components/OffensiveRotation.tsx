import { offensiveRotation, offensiveRotations, type OffensiveRotation as Rotation } from '../game/tactics';
import '../styles/play-frequency.css';
const details:Record<Rotation,{description:string;source:string;link:string}>={
 'Balanced read & react':{description:'Players adapt spacing, screens and cuts to the defence.',source:'USA Basketball: team decision-making',link:'https://www.usab.com/news/2014/01/4-steps-to-a-smothering-defense'},
 '5-Out Pass, Cut & Replace':{description:'Five perimeter spots. Pass, basket cut, fill the empty positions and keep the lane clear.',source:'Jr. NBA: half-court spacing',link:'https://jr.nba.com/basketball-practice-plans/mvp/page/6/'},
 '5-Out Screen Away':{description:'Pass to one side, screen on the opposite side, then fill the open spot.',source:'USA Basketball: pass and screen away',link:'https://www.usab.com/videos/2014/12/3-on-0-pass-and-screen-away-layup'},
 '4-Out 1-In Motion':{description:'Four players exchange perimeter spots while a big shifts between low-post positions.',source:'Jr. NBA: perimeter and post shell drill',link:'https://jr.nba.com/basketball-practice-plans/all-star/page/6/'},
 'Continuity Ball Screen':{description:'Run a wing ball screen, reverse the ball and use a second screen on the far side.',source:'Jr. NBA: ball-screen reads',link:'https://jr.nba.com/basketball-practice-plans/mvp/page/9/'},
};
export function OffensiveRotation({value,onChange,brief=false}:{value?:Rotation;onChange:(v:Rotation)=>void;brief?:boolean}){
 const chosen=offensiveRotation(value),note=details[chosen];
 return <div className="offensive-rotation">
 <label>Default offensive rotation<select aria-label="Default offensive rotation" value={chosen} onChange={e=>onChange(offensiveRotation(e.target.value))}>{offensiveRotations.map(x=><option key={x}>{x}</option>)}</select></label>
 {!brief&&<small className="muted">{note.description} Use against man-to-man when a set isn't called; react to zone, press and transition separately. <a href={note.link} target="_blank" rel="noreferrer">{note.source}</a>.</small>}
 </div>;
}