import { useEffect, useMemo, useRef } from 'react';
import { CourtView } from '../court3d/view';
import { squadNumber } from '../court3d/looks';
import { competitions, leagueForClub } from '../data/competitions';
import { regulationPeriods } from '../game/competitionRules';
import { clubStrip } from '../game/clubVisuals';
import { linesFor } from '../game/courtLines';
import { transition } from '../game/courtMotion';
import { hangs, stageAt, type Stage, type StagePlan } from '../game/courtStage';
import { titlePractice } from '../game/titlePractice';
import type { Team } from '../types/basketball';
import { CourtFloor } from './CourtFloor';
import type { PracticeVenue } from './PracticeMenuBackground';

export default function PracticeBackdrop3D({team,venue,onReady,onFail}:{team:Team;venue:PracticeVenue;onReady:()=>void;onFail:()=>void}) {
  const surface=useRef<HTMLDivElement>(null), canvas=useRef<HTMLCanvasElement>(null), floor=useRef<SVGSVGElement>(null);
  const callbacks=useRef({onReady,onFail});
  useEffect(()=>{callbacks.current={onReady,onFail};},[onReady,onFail]);
  const choreography=useMemo(()=>titlePractice(team,venue.rotation),[team,venue.rotation]);
  const competition=leagueForClub(team.id), rules=competitions[competition].id;
  const {baskets,lighting,seating,cameras}=venue.fittings??{};
  const grade=venue.grade;
  useEffect(()=>{
    if(!surface.current||!canvas.current||!floor.current||!choreography.frames.length){callbacks.current.onFail();return;}
    const host=surface.current, screen=canvas.current, wood=floor.current;
    let view:CourtView|undefined, raf=0, stopped=false, dressed=false, last=0, elapsed=0, total=0, index=0, slow=0;
    let plan:StagePlan|undefined, stage:Stage|undefined;
    const names=new Map(team.roster.map(p=>[p.id,p.name]));
    const books=linesFor(competition);
    const colours:[string,string]=[clubStrip(team,'home').body,clubStrip(team,'away').body];
    function begin(next:number) {
      index=next;elapsed=0;
      const move=transition(choreography.frames,index,index===0?-1:index-1,choreography,regulationPeriods(rules)/2,books);
      plan=view!.plan(move.from,move.scene,move.cut?undefined:stage);
      if(move.cut||index===0)view!.cut();
    }
    function draw(dt:number) {
      if(!view||!plan)return;
      const duration=Math.max(3.5,Math.min(7.5,plan.clock.seconds));
      elapsed+=dt;total+=dt;
      if(elapsed>=duration){begin((index+1)%choreography.frames.length);}
      const current=plan!;
      stage=stageAt(current,Math.min(1,elapsed/Math.max(3.5,Math.min(7.5,current.clock.seconds))));
      view.render(stage,{camera:'broadcast',follow:false},total,dt,{name:id=>names.get(id)??'',ring:'#fff',joy:[0,0],crew:[],hangs:hangs(current)});
    }
    function fail(){ if(!stopped)callbacks.current.onFail(); }
    function tick(now:number) {
      raf=0;if(stopped||!dressed||document.hidden)return;
      if(!last)last=now;
      const dt=(now-last)/1000;
      if(dt>=1/24){
        last=now;
        try {draw(Math.min(.15,dt));} catch {fail();return;}
        slow=dt>.18?slow+1:Math.max(0,slow-1);
        if(slow>20){fail();return;}
      }
      raf=requestAnimationFrame(tick);
    }
    function resize(){if(!view||!host.clientWidth||!host.clientHeight)return;view.resize(host.clientWidth,host.clientHeight);if(dressed&&!document.hidden){try{view.cut();draw(0);}catch{fail();}}}
    const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(resize);
    const lost=(event:Event)=>{event.preventDefault();fail();};
    screen.addEventListener('webglcontextlost',lost);
    observer?.observe(host);window.addEventListener('resize',resize);
    async function start(){
      try{
        // Same floor, club branding, equipment and player renderer as the match;
        // the Lite path never loads the crowd. No scoreboard points are saved.
        view=new CourtView(screen,true,true);
        const ok=await view.dress({home:team,away:team,kits:{home:'home',away:'away'},grade,
          competition, fittings:{baskets,lighting,seating,cameras,filled:0},
          crew:{seed:'title-practice:'+team.id,rules,number:(_side,id)=>squadNumber(team,id)},floor:wood});
        if(!ok||stopped)return;
        view.scoreline({home:'STARTERS',away:'BENCH',period:'PRACTICE'},colours);
        dressed=true;begin(0);resize();draw(0);callbacks.current.onReady();
        if(!document.hidden)raf=requestAnimationFrame(tick);
      }catch{fail();}
    }
    void start();
    return()=>{stopped=true;cancelAnimationFrame(raf);observer?.disconnect();window.removeEventListener('resize',resize);screen.removeEventListener('webglcontextlost',lost);view?.dispose();};
  },[team,choreography,competition,rules,grade,baskets,lighting,seating,cameras]);
  return <div className="hd-practice-3d" ref={surface} data-home={choreography.home.join(',')} data-away={choreography.away.join(',')}>
    <svg className="hd-practice-floor" viewBox="0 0 1000 546" ref={floor} aria-hidden="true">
      <CourtFloor home={team} competition={competition} venueGrade={grade}/>
    </svg>
    <canvas ref={canvas} aria-hidden="true"/>
  </div>;
}
