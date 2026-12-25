import fs from 'node:fs';
import { createServer } from 'vite';
const v=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},
 server:{middlewareMode:true,watch:null,ws:false}});
try{
 const mod=f=>v.ssrLoadModule('/src/'+f+'.ts');
 const {competitions,fixturesForLeague}=await mod('data/competitions');
 const {scheduledRoundDay}=await mod('game/fixtureCalendar');
 const {argentineCupDays}=await mod('game/argentineCup');
 const {createEmptyCareerHistory}=await mod('types/careerSave');
 const {makeLocalSeasonSave,encodeLocalSeasonSave}=await mod('game/localSave');
 const {defaultTactics}=await mod('game/tactics');
 const {defaultRoutine}=await mod('game/managerRoutine');
 const {createDefaultRotation}=await mod('game/rotation');
 const {teams,id}=competitions.APL;
 const team=[...teams].sort((a,b)=>a.id.localeCompare(b.id))[0];
 const season=1, day=argentineCupDays(season).semifinal;
 const results=fixturesForLeague('APL',season).filter(f=>scheduledRoundDay('APL',season,f.round)<day).map(f=>{
  const winner=[f.homeTeamId,f.awayTeamId].sort()[0];
  return {fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,homeScore:f.homeTeamId===winner?87:79,
   awayScore:f.awayTeamId===winner?87:79,winnerTeamId:winner,topPerformers:[],summary:'Synthetic pre-cup test fixture',matchupLabel:'Test fixture'};
 });
 const path=process.env.ARGENTINE_CUP_FIXTURE_DIR??'/tmp/argentine-cup-fixtures';fs.mkdirSync(path,{recursive:true});
 for(const enabled of [true,false]){
  const h={...createEmptyCareerHistory(),competitionRulesId:id,...(enabled?{argentineCupVersion:1}:{})};
  const save=makeLocalSeasonSave(results,defaultTactics,[],team.id,'Balanced',createDefaultRotation(team),team,[],[],438,0,
    {currentSeason:season,careerPhase:'Regular Season',careerHistory:h},defaultRoutine);
  fs.writeFileSync(path+(enabled?'/new-cup.json':'/legacy.json'),encodeLocalSeasonSave(save));
 }
 fs.writeFileSync(path+'/metadata.json',JSON.stringify({clubId:team.id,clubName:team.name,regularCount:results.length}));
}finally{await v.close();}
