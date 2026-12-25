import { createSeasonFixtures } from '../data/fixtures';
import { divisionConferences, collegeEligibilityRemaining, mayEnterDomesticDraft, type DivisionSchool } from '../data/collegeExpansion';
import { collegeTable, collegeCandidates, collegeWinner, simulateCollegeFixture, type CollegeFixture, type CollegeGame } from './collegeCompetition';

export function divisionSchedule(teams:DivisionSchool[], season:number): CollegeFixture[] {
  const groups=divisionConferences.map(c=>teams.filter(t=>t.divisionConferenceId===c.id));
  if(groups.some((g,i)=>g.length!==divisionConferences[i].size)||new Set(teams.map(t=>t.id)).size!==teams.length) throw Error('Invalid division membership');
  const result:CollegeFixture[]=[];
  // Six cross-conference games: three opponents in distinct scheduling slots, then reverse venue.
  // Equal aggregate halves of the conference list allow cross-size/cross-region pairings.
  const a=groups.filter((_,i)=>i%2===0).flat(), b=groups.filter((_,i)=>i%2===1).flat();
  if(a.length!==b.length)throw Error('Unbalanced nonconference schedule');
  for(let d=0;d<3;d++)for(let j=0;j<a.length;j++){
    const right=b[(j+d*37+season)%b.length];
    result.push({id:'div-'+season+'-nc-'+d+'-'+j+'-h',round:2*d+1,stage:'nonconference',homeTeamId:a[j].id,awayTeamId:right.id},
      {id:'div-'+season+'-nc-'+d+'-'+j+'-a',round:2*d+2,stage:'nonconference',homeTeamId:right.id,awayTeamId:a[j].id});
  }
  for(const [i,g] of groups.entries()) for(const f of createSeasonFixtures(g.map(t=>t.id),'div-'+season+'-conf-'+i+'-')){
    result.push({...f,round:f.round+6,stage:'conference'});
  }
  return result.sort((a,b)=>a.round-b.round||a.id.localeCompare(b.id));
}

export function divisionOverview(teams:DivisionSchool[], schedule:CollegeFixture[], games:CollegeGame[]){
  const seen=new Map(games.map(g=>[g.id,g]));
  const confTable=collegeTable(teams,games,true), ranking=collegeTable(teams,games);
  const rank=new Map(ranking.map((x,i)=>[x.team.id,i]));
  const compare=(a:string,b:string)=>rank.get(a)!-rank.get(b)!;
  const next:CollegeFixture[]=[];
  const auto:string[]=[];
  const atLarge:string[]=[];
  const field:string[]=[];
  const openingSlots:{id:string;pair:[string,string];rank:number}[]=[];
  const fixedSlots:{id:string;rank:number}[]=[];
  function report(phase:string,champion:string|null=null){return {phase,champion,next,auto,atLarge,field,openingSlots};}
  function match(id:string,a:string,b:string, stage:CollegeFixture['stage'],round:number,label:string) {
    const g=seen.get(id);
    if(g&&g.home===a&&g.away===b&&g.stage===stage&&g.score.every(Number.isFinite)&&g.score[0]!==g.score[1]) return collegeWinner(g);
    next.push({id,round,stage,homeTeamId:a,awayTeamId:b,neutralVenue:true,label});return null;
  }
  const missing=schedule.filter(f=>!seen.has(f.id));
  if(missing.length){next.push(...missing.filter(f=>f.round===missing[0].round));return report('Regular season');}
  // Every conference member makes its own bracket. Byes are seeded; no imaginary automatic bids.
  for(const c of divisionConferences){
    const seeds=confTable.filter(row=>(row.team as DivisionSchool).divisionConferenceId===c.id).map(r=>r.team.id);
    if(seeds.length!==c.size)throw Error('Incomplete conference');
    let size=2**Math.ceil(Math.log2(seeds.length));
    let order=[0,1];
    for(let n=4;n<=size;n*=2)order=order.flatMap(x=>[x,n-1-x]);
    let surviving:(string|null)[]=order.map(i=>seeds[i]??null);
    while(size>1){
      const advanced:(string|null)[]=[];
      const before=next.length;
      for(let i=0;i<size;i+=2){
        const a=surviving[i],b=surviving[i+1];
        advanced.push(a&&b?match('div-cup-'+c.id+'-'+size+'-'+i/2,a,b,'conference-tourney',1+Math.log2(16/size),c.label+' tournament'):a??b);
      }
      if(next.length>before)break;
      surviving=advanced;size/=2;
    }
    if(size===1&&surviving[0])auto.push(surviving[0]);
  }
  if(next.length)return report('Conference tournaments');
  if(auto.length!==32||new Set(auto).size!==32)throw Error('Invalid automatic bids');
  auto.sort(compare);
  atLarge.push(...ranking.filter(r=>!auto.includes(r.team.id)).slice(0,44).map(r=>r.team.id));
  field.push(...auto,...atLarge);field.sort(compare);
  if(field.length!==76)throw Error('Incomplete national field');
  // 12 lowest at-large and 12 lowest automatic qualifiers play 6+6 opening games.
  // The winners occupy precommitted bracket slots; winning never reseeds the field.
  for(const [label,ids] of [['auto',auto],['atlarge',atLarge]] as const){
    fixedSlots.push(...ids.slice(0,-12).map(id=>({id,rank:rank.get(id)!})));
    const pairs=ids.slice(-12);
    for(let i=0;i<12;i+=2)openingSlots.push({id:'div-opening-'+label+'-'+i/2,pair:[pairs[i],pairs[i+1]],rank:rank.get(pairs[i])!});
  }
  const slots:{id:string;rank:number;pair?:[string,string]}[]=[...fixedSlots,...openingSlots].sort((a,b)=>a.rank-b.rank);
  if(slots.length!==64)throw Error('Invalid national bracket');
  const resolved=slots.map(s=>s.pair?match(s.id,s.pair[0],s.pair[1],'opening',1,'National opening round'):s.id);
  if(next.length)return report('National opening round');
  const bracketOrder=[0,15,7,8,3,12,4,11,1,14,6,9,2,13,5,10];
  let remaining=Array.from({length:4},(_,region)=>bracketOrder.map(i=>resolved[i*4+(i%2===0?region:3-region)]!)).flat();
  for(let size=64;size>1;size/=2){
    const advance:string[]=[];
    for(let i=0;i<size;i+=2){
      const winner=match('div-national-'+size+'-'+i/2,remaining[i],remaining[i+1],'national',7-Math.log2(size),'National round of '+size);
      if(winner)advance.push(winner);
    }
    if(next.length)return report('National round of '+size);
    remaining=advance;
  }
  return report('Season complete',remaining[0]);
}

export function settleDivisionBatch(teams:DivisionSchool[], schedule:CollegeFixture[], games:CollegeGame[], seed:number, season:number) {
  const overview=divisionOverview(teams,schedule,games);
  if(overview.champion)return games;
  if(!overview.next.length)throw Error('Missing schedule');
  const schools=new Map(teams.map(t=>[t.id,t]));
  return [...games,...overview.next.map(f=>simulateCollegeFixture(schools,f,seed,season))];
}

/** Actual settled film and eligibility only. A separate, explicit declaration can become a
 * departure; the live draft board/rights/rookie salary callers are NOT changed. */
export function divisionDraftCandidates(teams:DivisionSchool[], schedule:CollegeFixture[], games:CollegeGame[],season:number, declaredIds:readonly string[]){
  if(!divisionOverview(teams,schedule,games).champion)throw Error('Complete the college season first');
  const draftYear=2026+season;
  const byId=new Map(teams.flatMap(s=>s.roster.map(p=>[p.id,p] as const)));
  const declared=new Set(declaredIds);
  if(declared.size!==declaredIds.length||declaredIds.some(id=>!byId.has(id)||!mayEnterDomesticDraft(byId.get(id)!,draftYear)))throw Error('Ineligible draft declaration');
  return collegeCandidates(teams,games).filter(c=>{
    const p=byId.get(c.player.id)!;
    return c.appearances>0&&mayEnterDomesticDraft(p,draftYear)&&
      (declared.has(p.id)||collegeEligibilityRemaining({...p,seasonsUsed:p.seasonsUsed+1},draftYear)===0);
  }).map(c=>({...c,departure:{playerId:c.player.id,season}}));
}
