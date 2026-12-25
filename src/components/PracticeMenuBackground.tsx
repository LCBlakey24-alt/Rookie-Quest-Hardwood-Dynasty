import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import type { Fittings } from '../game/arenaFittings';
import type { RotationPlan, Team } from '../types/basketball';
import { canDraw3D } from './courtDimension';
import { venueImage } from './venueArt';

export type PracticeVenue = { rotation: RotationPlan; grade: number; fittings?: Partial<Fittings> };
const Practice3D=lazy(()=>import('./PracticeBackdrop3D'));
class PracticeFallback extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?null:this.props.children;}
}
export function PracticeMenuBackground({ team, venue, preference, quiet }: {
  team:Team; venue:PracticeVenue; preference:'Auto'|'3D'|'Static'; quiet:boolean;
}) {
  const [enable,setEnable]=useState(false), [ready,setReady]=useState(false), [failed,setFailed]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer=0;
    const schedule=()=>{
      window.clearTimeout(timer);
      if(quiet||preference==='Static'||media.matches||document.hidden){setEnable(false);setReady(false);return;}
      timer=window.setTimeout(()=>setEnable(canDraw3D(preference==='Auto')),900);
    };
    schedule(); media.addEventListener('change',schedule);document.addEventListener('visibilitychange',schedule);
    return()=>{window.clearTimeout(timer);media.removeEventListener('change',schedule);document.removeEventListener('visibilitychange',schedule);};
  },[quiet,preference]);
  return <div className="hd-practice-menu" aria-hidden="true" data-club={team.id} data-grade={venue.grade}
    data-practice-mode={enable&&ready&&!failed&&!quiet?'3d':'static'}>
    <img className="hd-practice-still" src={venueImage(venue.grade)} alt="" />
    {enable&&!failed&&!quiet&&<PracticeFallback><Suspense fallback={null}>
      <Practice3D key={team.id+'-'+venue.grade} team={team} venue={venue} onReady={()=>setReady(true)} onFail={()=>{setReady(false);setFailed(true);}} />
    </Suspense></PracticeFallback>}
  </div>;
}
