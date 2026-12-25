import { useMemo,useRef,useState } from 'react';
import { Film } from 'lucide-react';
import type { PlayerBoxScore,SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import type { CourtGame } from './TacticalCourt';
import { playerMoments,playerMomentLabels,playerMomentTitles,type PlayerMomentKind } from '../game/playerMoments';
import { livePeriodLabel } from '../game/liveCoaching';
import { Replay,type PlayerMomentReel } from './CourtReplay';
import { TeamBoxScorePanel } from './TeamBoxScorePanel';
import '../styles/player-moments.css';

const playerKey=(row:PlayerBoxScore)=>JSON.stringify([row.teamId,row.playerId]);

export function PlayerBoxReport({game,home,away,recording,id}:{game:SimulatedGameResult;home:Team;away:Team;recording?:CourtGame;id?:string}){
 const homeBox=game.homeBoxScore??game.topPerformers.filter(row=>row.teamId===home.id);
 const awayBox=game.awayBoxScore??game.topPerformers.filter(row=>row.teamId===away.id);
 const rows=[...homeBox,...awayBox];
 const initial=rows.find(row=>row.points>0)??rows[0];
 const [selected,setSelected]=useState(initial?playerKey(initial):'');
 const row=rows.find(row=>playerKey(row)===selected)??initial;
 const [category,setCategory]=useState<PlayerMomentKind|'all'>('all');
 const [requestedStart,setRequestedStart]=useState<number>();
 const [reel,setReel]=useState<PlayerMomentReel>();
 const selector=useRef<HTMLSelectElement>(null);
 const launch=useRef<HTMLButtonElement>(null);
 const side=row?.teamId===home.id?'home':'away';
 const available=useMemo(()=>recording&&row?playerMoments(recording.frames,side,row.playerId):[],[recording,row,side]);
 const filtered=category==='all'?available:available.filter(moment=>moment.kind===category);
 const start=filtered.some(moment=>moment.position===requestedStart)?requestedStart:filtered[0]?.position;
 function choose(player:string,focus?:boolean){
  setSelected(player);setCategory('all');setRequestedStart(undefined);
  if(focus)requestAnimationFrame(()=>selector.current?.focus());
 }
 const selectRow=(player:PlayerBoxScore)=>choose(playerKey(player),true);
 return <section className="result-report-section player-box-report" aria-label="Player box scores" id={id} tabIndex={id?-1:undefined}>
  <article className="panel player-moments-panel" aria-label="Player moments">
   <h3>Player moments</h3>
   <p className="muted">Review recorded plays alongside the player’s saved match stats. 3D or 2D, with the replay’s available camera views.</p>
   {row?<><div className="player-moments-controls">
    <label>Player in this match <select ref={selector} value={playerKey(row)} onChange={event=>choose(event.target.value)}>
     {([[home,homeBox],[away,awayBox]] as const).map(([team,players])=><optgroup key={team.id} label={team.name}>
      {players.map(player=><option key={playerKey(player)} value={playerKey(player)}>{player.playerName}</option>)}</optgroup>)}
    </select></label>
    <dl className="player-moments-stats" aria-label="Saved match statistics">
     {([['Minutes',row.minutes],['PTS',row.points],['REB',row.rebounds],['AST',row.assists],['PF',row.personalFouls]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??'—'}</dd></div>)}
    </dl>
   </div>
   {recording?<><div className="player-moments-controls">
    <label>Moment type <select value={category} onChange={event=>{setCategory(event.target.value as typeof category);setRequestedStart(undefined)}}>
     <option value="all">All recorded moments ({available.length})</option>
     {Object.entries(playerMomentLabels).map(([kind,label])=>{
      const count=available.filter(moment=>moment.kind===kind).length;
      return <option value={kind} key={kind}>{label} ({count})</option>;
     })}
    </select></label>
    {!!filtered.length&&<label>Starting moment <select value={start} onChange={event=>setRequestedStart(Number(event.target.value))}>
     {filtered.map(moment=>{
      const frame=recording.frames[moment.position];
      const time=recording.lines[frame.index]?.split(' · ')[1];
      return <option value={moment.position} key={moment.position}>{livePeriodLabel(frame.period,recording.rules)} · {time??'Clock unavailable'} · {playerMomentTitles[moment.kind]} · Play {moment.position+1}</option>;
     })}
    </select></label>}
    <button className="secondary-action" type="button" ref={launch} disabled={!filtered.length||start===undefined} aria-haspopup="dialog" onClick={()=>{
     if(start!==undefined&&filtered.length)setReel({player:row,moments:filtered,start});
    }}><Film size={16} aria-hidden="true"/> Watch {filtered.length} recorded {filtered.length===1?'moment':'moments'}</button>
   </div>
   <p role="status">{available.length?filtered.length+' recorded '+(filtered.length===1?'moment':'moments')+' in this selection. Counts are from the available recording, not necessarily the full box score.':'No moments were recorded for this player.'}</p>
   </>:<p role="status">Recorded court moments are unavailable for this match. Saved player statistics are shown instead.</p>}</>:<p>No saved player statistics or recorded player moments are available for this match.</p>}
  </article>
  <div className="result-grid">
   <TeamBoxScorePanel team={home} partial={!game.homeBoxScore} boxScore={homeBox} onMoments={selectRow} />
   <TeamBoxScorePanel team={away} partial={!game.awayBoxScore} boxScore={awayBox} onMoments={selectRow} />
  </div>
  {recording&&reel&&<Replay game={recording} momentReel={reel} close={()=>{setReel(undefined);requestAnimationFrame(()=>launch.current?.focus({preventScroll:true}))}}/>}
 </section>;
}
