import { formatForNationalKey, type NationalKey, type SeriesLength } from '../data/nationalFormats';
import { nationalClubLists, nationalDivision } from '../data/nationalClubs';
import type { LeagueEdition } from '../data/leagueEdition';
import type { Fixture, Standing } from '../types/basketball';
import type { SeriesPostseason, SeriesRow } from './europePostseason';
import type { PlayoffSeed } from './playoffs';
import type { SimulatedGameResult } from './simulateGame';

export function nationalPlayoffField(key: NationalKey, standings: Standing[]) {
  if (key !== 'JPL') return standings;
  const east = standings.filter((row) => nationalDivision(row.teamId) === 'East');
  const west = standings.filter((row) => nationalDivision(row.teamId) === 'West');
  const ranked = (level: number) => [east[level],west[level]].filter(Boolean)
    .sort((a,b) => standings.indexOf(a)-standings.indexOf(b));
  const direct = [0,1,2].flatMap(ranked);
  return [...direct, ...standings.filter((row) => !direct.includes(row)).slice(0,2)];
}

export function nationalPostseason(key: NationalKey, standings: Standing[], results: SimulatedGameResult[], edition: LeagueEdition = 2): SeriesPostseason {
  const format = formatForNationalKey(key, edition), tag = key.toLowerCase();
  const next: Fixture[] = [], series: SeriesRow[] = [];
  let round = 'Awaiting final standings', currentRound=1;
  const pending = () => ({next, round, series, champion:null, runnerUp:null});
  if(standings.length!==nationalClubLists[key].length || standings.some(s=>s.played!==format.games)) return pending();
  const games = new Map(results.map((game) => [game.fixtureId,game]));
  const seeds = nationalPlayoffField(key,standings).map((standing,i)=>({seed:i+1,standing}));
  const ordered = (a:PlayoffSeed,b:PlayoffSeed): [PlayoffSeed,PlayoffSeed] => a.seed<b.seed?[a,b]:[b,a];
  function pair(id:string,home:PlayoffSeed,away:PlayoffSeed,bestOf:SeriesLength|1) {
    const entry:SeriesRow={id,label:round,home,away,wins:[0,0],bestOf};
    series.push(entry);
    const hosts = bestOf===7 ? [true,true,false,false,true,false,true]
      : format.venues==='japan' && bestOf===3 ? [true,true,true]
      // Brazil opens at the higher seed, spends two games at the lower seed's hall, then goes back.
      : key==='BPL' && edition===2 ? [true,false,false,true,true]
      : bestOf===5 && format.venues!=='alternating' ? [true,true,false,false,true]
      : [true,false,true,false,true];
    for(let i=0;i<bestOf;i++) {
      const fixtureId=`${tag}-post-${id}-${i+1}`;
      const [h,a]=hosts[i]?[home,away]:[away,home],r=games.get(fixtureId);
      if(!r || r.homeTeamId!==h.standing.teamId || r.awayTeamId!==a.standing.teamId || ![r.homeTeamId,r.awayTeamId].includes(r.winnerTeamId)){
        next.push({id:fixtureId,round:currentRound,homeTeamId:h.standing.teamId,awayTeamId:a.standing.teamId});break;
      }
      const ix=r.winnerTeamId===home.standing.teamId?0:1;
      if(++entry.wins[ix]>=Math.ceil(bestOf/2)){entry.winner=ix?away:home;break;}
    }
    return entry;
  }
  function playIn(offset:number) {
    round='Play-In · Opening games';
    const top=pair('pi-upper',seeds[offset],seeds[offset+1],1);
    const bottom=pair('pi-lower',seeds[offset+2],seeds[offset+3],1);
    if(next.length)return null;
    round='Play-In · Final seed';currentRound++;
    const last=pair('pi-final',top.winner===top.home?top.away:top.home,bottom.winner!,1);
    if(next.length)return null;
    return [{...top.winner!,seed:offset+1},{...last.winner!,seed:offset+2}];
  }
  let field=seeds.slice(0,8), lengths=[...format.lengths];
  if(format.entry==='six-plus-four'){
    const winners=playIn(6); if(!winners)return pending();
    field=[...seeds.slice(0,6),...winners];currentRound++;
  }
  if(format.entry==='oceania'){
    const winners=playIn(2); if(!winners)return pending();
    field=[seeds[0],seeds[1],...winners];currentRound++;
  }
  if(format.entry==='top-six'){
    round='First round';
    const a=pair('first-0',seeds[2],seeds[5],lengths[0]),b=pair('first-1',seeds[3],seeds[4],lengths[0]);
    if(next.length)return pending();
    field=[seeds[0],seeds[1],a.winner!,b.winner!];lengths=lengths.slice(1);currentRound++;
  }
  if(format.entry==='top-twelve'){
    round='First round';
    const first=[4,5,6,7].map((a,i)=>pair(`first-${i}`,seeds[a],seeds[15-a],lengths[0]));
    if(next.length)return pending();
    // Winners occupy the bracket slot, while their regular-season rank still determines home court.
    field=[...seeds.slice(0,4),...first.map(x=>x.winner!)];lengths=lengths.slice(1);currentRound++;
  }
  if(format.entry==='top-sixteen')field=seeds.slice(0,16);
  const slots:Record<number,number[]>={
    4:[0,3,1,2],8:[0,7,3,4,1,6,2,5],16:[0,15,7,8,3,12,4,11,1,14,6,9,2,13,5,10],
  };
  let route=slots[field.length].map(i=>field[i]);
  while(route.length>2){
    const width=route.length;
    round=width===16?'Round of 16':width===8?'Quarterfinals':'Semifinals';
    const stage=Array.from({length:width/2},(_,i)=>pair(`field-${width}-${i}`,...ordered(route[2*i],route[2*i+1]),lengths[0]));
    if(next.length)return pending();
    route=stage.map(x=>x.winner!);lengths=lengths.slice(1);currentRound++;
  }
  round=`${key} Finals`;
  const finalists = format.entry === 'oceania' ? [...route].sort((a,b) => standings.indexOf(a.standing)-standings.indexOf(b.standing)) : ordered(route[0],route[1]);
  const final=pair('final',finalists[0],finalists[1],lengths[0]);
  return {next,round,series,champion:final.winner??null,runnerUp:final.winner?(final.winner===final.home?final.away:final.home):null};
}
