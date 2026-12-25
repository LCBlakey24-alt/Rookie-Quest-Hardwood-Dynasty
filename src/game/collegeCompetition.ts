import { collegeConferences, collegeRegularSchedule, type CollegePlayer, type CollegeTeam } from '../data/collegeTeams';
import { COLLEGE_RULES, seededDrawKey } from './competitionRules';
import { scoutAssessment, type ScoutAssessment } from './scoutAssessment';
import { observeAttributes, regionalAttributeKeys } from './scoutingAttributes';
import { recruitmentScouts } from './recruitment';
import { createSeededRng } from './rng';
import { simulateGame } from './simulateGame';
import type { StaffDepartment } from './staffDepartment';
import type { Fixture, Player } from '../types/basketball';

type Stage = 'nonconference' | 'conference' | 'conference-tourney' | 'opening' | 'national';
export type CollegeFixture = Fixture & { stage: Stage; label?: string };
type Line = [slot:number, minutes:number, points:number, rebounds:number, assists:number, pf:number];
export type CollegeGame = {
  id:string; home:string; away:string; stage:Stage; round:number; score:[number,number];
  halves:[[number,number],[number,number]]; ot?: [number,number][]; homeBox:Line[]; awayBox:Line[];
};
export type CollegeReport = { playerId:string; name:string; author:string; low:number; high:number; reviewedGames:number; assessment?:ScoutAssessment; source?:'college games'|'draft film'|'draft workout' };
export type CollegeSeason = { season:number; games:CollegeGame[]; watch:string[]; reports:CollegeReport[] };
export type CollegeRecap = { season:number; championId:string; watched:number; reports?:CollegeReport[] };
export function recapCollegeSeason(state?: CollegeSeason): CollegeRecap | undefined {
  const final = state?.games?.find(game => game.id === 'col-nat-2-0' && game.score[0] !== game.score[1]);
  if (!state || !final) return undefined;
  const reports = state.reports.filter(report => state.watch.includes(report.playerId)||report.source==='draft film'||report.source==='draft workout').slice(0,12);
  return { season: state.season, championId: collegeWinner(final), watched: state.watch.length,
    ...(reports.length ? { reports } : {}) };
}
export function activeCollegeYear(state: CollegeSeason|undefined, currentSeason: number) {
  return state && Number.isInteger(state.season) && state.season>=1 && state.season<=currentSeason
    ? state.season : currentSeason;
}
export type CollegeCandidate = { player:CollegePlayer; school:CollegeTeam; appearances:number; minutes:number; points:number; rebounds:number; assists:number; tournamentGames:number };
export const emptyCollegeSeason=(season:number):CollegeSeason=>({season,games:[],watch:[],reports:[]});
export const collegeWinner=(game:CollegeGame)=>game.score[0]>game.score[1]?game.home:game.away;
export const collegeSeasonFor=(state:CollegeSeason|undefined,season:number)=>
  state?.season===season&&Array.isArray(state.games)&&Array.isArray(state.watch)&&Array.isArray(state.reports)?state:emptyCollegeSeason(season);

export function collegeTable(teams:CollegeTeam[],games:CollegeGame[], conferenceOnly=false) {
  const records=new Map(teams.map(team=>[team.id,{team,wins:0,played:0,diff:0,opponents:[] as string[]}]));
  for(const game of games){
    if(game.stage!=='conference'&&(conferenceOnly||game.stage!=='nonconference'))continue;
    const home=records.get(game.home),away=records.get(game.away);
    if(!home||!away)continue;
    const diff=game.score[0]-game.score[1];
    home.wins+=Number(diff>0);away.wins+=Number(diff<0);
    home.played++;away.played++;home.diff+=diff;away.diff-=diff;
    home.opponents.push(game.away);away.opponents.push(game.home);
  }
  const pct=(id:string)=> {const r=records.get(id);return r&&r.played?r.wins/r.played:0;};
  return [...records.values()].map(r=>{
    const winRate=r.played?r.wins/r.played:0;
    const sos=r.opponents.length?r.opponents.reduce((sum,id)=>sum+pct(id),0)/r.opponents.length:0;
    return {...r,winRate,sos,selectionScore:.68*winRate+.32*sos};
  }).sort((a,b)=>(conferenceOnly?b.winRate-a.winRate:b.selectionScore-a.selectionScore)||b.diff-a.diff||a.team.id.localeCompare(b.team.id));
}

export function collegeOverview(teams:CollegeTeam[],schedule:CollegeFixture[],games:CollegeGame[]) {
  const seen=new Map(games.map(g=>[g.id,g]));
  const bids:string[]=[];
  const natural=collegeTable(teams,games);
  const conference=collegeTable(teams,games,true);
  const eligible=schedule.filter(g=>!seen.has(g.id));
  const finish=(next:CollegeFixture[],phase:string, champion:string|null=null, field:string[]=[], direct:string[]=[])=>
    ({next,phase,champion,field,direct,bids,natural,conference});
  if(eligible.length)return finish(eligible.filter(g=>g.round===eligible[0].round),'Regular season');
  const cup:CollegeFixture[]=[];
  function stage(pool:CollegeFixture[],id:string,homeTeamId:string,awayTeamId:string,stage:Stage,round:number,label:string) {
    const g=seen.get(id);
    if(g&&g.home===homeTeamId&&g.away===awayTeamId&&!Number.isNaN(g.score[0]-g.score[1])&&g.score[0]!==g.score[1])return collegeWinner(g);
    pool.push({id,stage,round,label,neutralVenue:true,homeTeamId,awayTeamId});
    return null;
  }
  // All sixteen conference tournament winners get automatic bids, including upsets.
  collegeConferences.forEach((name,i)=>{
    const ids=conference.filter(row=>row.team.conference===name).slice(0,4).map(r=>r.team.id);
    const a=stage(cup,`col-cup-${i}-0`,ids[0],ids[3],'conference-tourney',1,`${name} semifinal`);
    const b=stage(cup,`col-cup-${i}-1`,ids[1],ids[2],'conference-tourney',1,`${name} semifinal`);
    if(a&&b){
      const winner=stage(cup,`col-cup-${i}-final`,a,b,'conference-tourney',2,`${name} final`);
      if(winner)bids.push(winner);
    }
  });
  if(cup.length)return finish(cup,'Conference tournaments');
  const rank=new Map(natural.map(({team},i)=>[team.id,i]));
  const higher=(a:string,b:string)=>rank.get(a)!-rank.get(b)!;
  const automatic=[...bids].sort(higher);
  const atLarge=natural.filter(x=>!bids.includes(x.team.id)).slice(0,60).map(x=>x.team.id);
  const field=[...automatic,...atLarge].sort(higher);
  const direct=[...automatic.slice(0,-12),...atLarge.slice(0,-12)];
  const opening:CollegeFixture[]=[];
  const winners:string[]=[];
  for(const [group,slots] of [['auto',automatic.slice(-12)],['atlarge',atLarge.slice(-12)]] as const){
    for(let i=0;i<slots.length;i+=2){
      const winner=stage(opening,`col-open-${group}-${i/2}`,slots[i],slots[i+1],'opening',1,'National opening round');
      if(winner)winners.push(winner);
    }
  }
  if(opening.length)return finish(opening,'National opening round',null,field,direct);
  const seeds=[...direct,...winners].sort(higher);
  // Four regions, with the same 1–16, 8–9, 4–13, 5–12 bracket relationships in each.
  const bracketOrder=[0,15,7,8,3,12,4,11,1,14,6,9,2,13,5,10];
  const regions=Array.from({length:4},(_,region)=>bracketOrder.map(i=>seeds[i*4+(i%2===0?region:3-region)]));
  let remaining=regions.flat(), size=64;
  const labels:Record<number,string>={64:'Round of 64',32:'Round of 32',16:'Regional semifinals',8:'Regional finals',4:'National semifinals',2:'National final'};
  while(size>1){
    const next:CollegeFixture[]=[], advance:string[]=[];
    for(let i=0;i<size;i+=2){
      const winner=stage(next,`col-nat-${size}-${i/2}`,remaining[i],remaining[i+1],'national',7-Math.log2(size),labels[size]);
      if(winner)advance.push(winner);
    }
    if(next.length)return finish(next,labels[size],null,field,direct);
    remaining=advance;size/=2;
  }
  return finish([],'Season complete',remaining[0],field,direct);
}

export function simulateCollegeFixture(teams:ReadonlyMap<string,CollegeTeam>,fixture:CollegeFixture,seed:number,season:number):CollegeGame {
  const home=teams.get(fixture.homeTeamId)!,away=teams.get(fixture.awayTeamId)!;
  const game=simulateGame(home,away,{rng:createSeededRng(seededDrawKey(`${seed}:${season}`,fixture.id)),
    competitionRulesId:COLLEGE_RULES.id,neutralVenue:fixture.neutralVenue,collectShotQuality:false});
  const box=(team:CollegeTeam,rows:typeof game.homeBoxScore):Line[]=>{
    const saved:Line[]=[];
    team.roster.forEach(({id},slot)=>{
      const p=rows?.find(r=>r.playerId===id);
      if(p&&(p.minutes>0||p.appeared))saved.push([slot,p.minutes,p.points,p.rebounds,p.assists,p.personalFouls??0]);
    });
    return saved;
  };
  return {id:fixture.id,home:home.id,away:away.id,stage:fixture.stage,round:fixture.round,score:[game.homeScore,game.awayScore],
    halves:[[game.firstHalf!.homeScore,game.firstHalf!.awayScore],[game.secondHalf!.homeScore,game.secondHalf!.awayScore]],
    ...(game.overtimePeriods?.length?{ot:game.overtimePeriods.map(x=>[x.homeScore,x.awayScore])}:{}),
    homeBox:box(home,game.homeBoxScore),awayBox:box(away,game.awayBoxScore)};
}

export function collegeCandidates(teams:CollegeTeam[],games:CollegeGame[]) {
  const schools=new Map(teams.map(team=>[team.id,team]));
  const rows=new Map(teams.flatMap(school=>school.roster.map(player=>[player.id,{school,player,appearances:0,
    points:0,rebounds:0,assists:0,minutes:0,tournamentGames:0} satisfies CollegeCandidate] as const)));
  for(const game of games)for(const side of ['home','away'] as const){
    const school=schools.get(game[side]);if(!school)continue;
    for(const [slot,min,pts,reb,ast] of side==='home'?game.homeBox:game.awayBox){
      const row=rows.get(school.roster[slot]?.id);
      if(!row)continue;
      row.appearances++;row.points+=pts;row.rebounds+=reb;row.assists+=ast;row.minutes+=min;
      if(game.stage==='opening'||game.stage==='national')row.tournamentGames++;
    }
  }
  return [...rows.values()].sort((a,b)=>(b.points+.6*b.rebounds+.8*b.assists)/Math.max(1,b.appearances)
    -(a.points+.6*a.rebounds+.8*a.assists)/Math.max(1,a.appearances)||a.player.name.localeCompare(b.player.name));
}

export function toggleCollegeWatch(state:CollegeSeason,id:string,teams:CollegeTeam[]) {
  if(!teams.some(t=>t.roster.some(p=>p.id===id)))return state;
  const watch=state.watch.includes(id)?state.watch.filter(x=>x!==id):state.watch.length<12?[...state.watch,id]:state.watch;
  return {...state,watch};
}

export function reportCollegeProspect(state:CollegeSeason, candidate:CollegeCandidate, scoutId:string, department?:StaffDepartment, comparisonRoster:readonly Player[]=[]) {
  const scout=recruitmentScouts(department).find(s=>s.id===scoutId);
  if(!scout||!candidate.appearances||!state.watch.includes(candidate.player.id))return state;
  const radius=Math.max(4,Math.round((100-scout.scouting)/4))+Math.max(0,5-candidate.appearances);
  const drift=Math.max(1,Math.round((100-scout.evaluation)/12));
  const midpoint=candidate.player.potential+(seededDrawKey(candidate.player.id,scout.id)%(2*drift+1)-drift);
  const low=Math.max(35,midpoint-radius),high=Math.min(99,midpoint+radius);
  const quality=Math.round((scout.scouting+scout.evaluation)/2);
  const attributes=observeAttributes(candidate.player,regionalAttributeKeys(candidate.player,candidate.appearances>=5&&quality>=65?8:2),radius+2,candidate.player.id+':'+scout.id+':'+state.season);
  const assessment=scoutAssessment(attributes,quality,{low,high},comparisonRoster,candidate.player,candidate.appearances);
  const report:CollegeReport={playerId:candidate.player.id,name:candidate.player.name,author:scout.name,low,high,reviewedGames:candidate.appearances,assessment,source:'college games'};
  return {...state,reports:[...state.reports.filter(x=>x.playerId!==candidate.player.id),report].slice(-12)};
}

export const collegeScheduleFor = (teams:CollegeTeam[],season:number):CollegeFixture[]=>collegeRegularSchedule(teams,season);

/** Draft-day review uses recorded matches where available, otherwise a limited workout estimate.
 * It does not manufacture college game appearances or overwrite an existing scouting report. */
export function reportDraftProspect(state:CollegeSeason, candidate:{player:Player;appearances:number}, scoutId:string, department?:StaffDepartment, comparisonRoster:readonly Player[]=[]){
 const scout=recruitmentScouts(department).find(s=>s.id===scoutId);
 if(!scout||state.reports.length>=12||state.reports.some(r=>r.playerId===candidate.player.id))return state;
 const film=candidate.appearances>0,quality=Math.round((scout.scouting+scout.evaluation)/2),effective=film?quality:Math.min(64,quality);
 const radius=Math.max(5,Math.round((100-scout.scouting)/4))+Math.max(0,5-candidate.appearances)+(film?0:7);
 const drift=Math.max(1,Math.round((100-scout.evaluation)/12));
 const midpoint=candidate.player.potential+(seededDrawKey(candidate.player.id,scout.id)%(2*drift+1)-drift);
 const low=Math.max(35,midpoint-radius),high=Math.min(99,midpoint+radius);
 const attrs=observeAttributes(candidate.player,regionalAttributeKeys(candidate.player,film&&candidate.appearances>=5&&quality>=65?8:2),radius+2,candidate.player.id+':'+scout.id+':draft:'+state.season);
 const assessment=scoutAssessment(attrs,effective,{low,high},comparisonRoster,candidate.player,candidate.appearances);
 const report:CollegeReport={playerId:candidate.player.id,name:candidate.player.name,author:scout.name,low,high,reviewedGames:candidate.appearances,assessment,source:film?'draft film':'draft workout'};
 return {...state,reports:[...state.reports,report]};
}
