import type { Arena } from './arenaOperations';
import type { CourtCamera } from './courtBroadcast';

/** Fictional equipment packages priced in game accounting units, not real quotations.
 * The grade limits are deliberately physical: small halls cannot mount premium rigs. */
export const cameraPackageNames = [
  'Main sideline wide', 'Baseline station', 'Courtside tight shot', 'Basket-side stations',
  'Reverse sideline', 'Regional mounting infrastructure', 'Backboard camera',
  'Major arena production infrastructure', 'Overhead rig', 'Championship production package',
] as const;
const caps=[3,5,7,9,10] as const;
export const cameraCap=(grade: number)=>caps[grade]??0;
export const cameraBasePrice=5400;
export const cameraCost=(from:number,to:number)=>cameraBasePrice*(to*(to-1)-from*(from-1))/2;
export function cameraTerms(from:number,to:number){
  return {cost:cameraCost(from,to),days:3+2*(to-from)+Math.max(0,to-3),confidence:26+3*to};
}
export type CameraProject={stage:'review'|'approved'|'declined'|'installing';from:number;to:number;deadline:number;decision:'approval'|'confidence'|'funds'};
export function validCameraProject(arena:Arena){
  const p=arena.cameraProject;
  return p===undefined||Boolean(p&&arena.site&&Number.isInteger(p.from)&&p.from===arena.levels?.cameras&&Number.isInteger(p.to)&&p.to>p.from&&p.to<=cameraCap(arena.site.grade)&&Number.isSafeInteger(p.deadline)&&p.deadline>=0&&
    ((p.stage==='review'&&['approval','confidence','funds'].includes(p.decision)||p.stage==='declined'&&['confidence','funds'].includes(p.decision))||
      (p.stage==='approved'||p.stage==='installing')&&p.decision==='approval'));
}
/** Resolve at the actual match/calendar date. A paid installation is not visible
 * or usable until completion, and completing it never charges the fund again. */
export function cameraProjectAt<A extends Arena>(arena:A,day:number):A{
  const p=arena.cameraProject;
  if(!p||!validCameraProject(arena)||!Number.isSafeInteger(day)||day<p.deadline)return arena;
  if(p.stage==='review')return {...arena,cameraProject:{...p,stage:p.decision==='approval'?'approved':'declined'}};
  if(p.stage==='installing')return {...arena,cameraProject:undefined,levels:{...arena.levels,cameras:p.to}};
  return arena;
}
export function changeCameraProject(arena:Arena,action:'submit'|'sign'|'withdraw',tier:number,day:number,confidence:number):Arena{
  if(!arena.site||!Number.isSafeInteger(day)||day<0||!Number.isFinite(confidence))return arena;
  const current=cameraProjectAt(arena,day),p=current.cameraProject;
  if(action==='withdraw'&&p&&p.stage!=='installing')return {...current,cameraProject:undefined};
  if(action==='submit'&&!p&&Number.isInteger(tier)&&tier>current.levels.cameras&&tier<=cameraCap(current.site!.grade)){
    const terms=cameraTerms(current.levels.cameras,tier);
    const decision=current.balance<terms.cost?'funds':confidence<terms.confidence?'confidence':'approval';
    return {...current,cameraProject:{stage:'review',from:current.levels.cameras,to:tier,deadline:day+7,decision}};
  }
  if(action==='sign'&&p?.stage==='approved'&&day>=p.deadline){
    const terms=cameraTerms(p.from,p.to);
    if(current.balance>=terms.cost)return {...current,balance:current.balance-terms.cost,cameraProject:{...p,stage:'installing',deadline:day+terms.days}};
  }
  return current;
}

/** Immutable, versioned match-time entitlement. No dependence on today's arena
 * or the visiting club's equipment. Neutral/unknown venues have the basic feed. */
export type CameraCapture={version:1;level:number;source:'home-venue'|'basic-feed'|'legacy'};
const captureLevel=(grade:unknown,level:unknown)=>typeof grade==='number'&&Number.isInteger(grade)&&cameraCap(grade)>0&&typeof level==='number'&&Number.isInteger(level)&&level>=1?Math.min(cameraCap(grade),level):1;
export function captureCameras(grade?:number,level?:number):CameraCapture{
  return {version:1,level:captureLevel(grade,level),source:grade!==undefined&&level!==undefined?'home-venue':'basic-feed'};
}
export function historicalCameraCapture(grade?:number,level?:number,capture?:CameraCapture):CameraCapture{
  if(capture===undefined)return {version:1,level:captureLevel(grade,level),source:'legacy'};
  if(capture?.version===1&&['home-venue','basic-feed','legacy'].includes(capture.source)&&Number.isInteger(capture.level)&&capture.level>=1&&capture.level<=10){
    const max=capture.source==='basic-feed'?1:captureLevel(grade,level);
    return {version:1,level:Math.min(max,capture.level),source:capture.source};
  }
  return {version:1,level:1,source:'legacy'};
}
const angles = [
  ['broadcast',1,'Main sideline wide'],['corner',2,'Baseline corner'],['courtside',3,'Courtside tight'],
  ['basket',4,'Basket-side'],['television',4,'TV director (recorded cameras)'],['reverse',5,'Reverse sideline'],
  ['backboard',7,'Backboard'],['tactical',9,'Overhead rig'],
] as const satisfies readonly (readonly [CourtCamera,number,string])[];
export function recordedCameraChoices(capture:CameraCapture|undefined,solid:boolean):readonly (readonly [CourtCamera,string])[]{
  const level=capture?.version===1&&Number.isInteger(capture.level)&&capture.level>=1&&capture.level<=10?capture.level:1;
  // The 2D tactical diagram is analytical reconstruction, not a physical overhead camera.
  if(!solid)return [...angles.filter(([key,min])=>(key==='broadcast'||key==='corner')&&level>=min).map(([key,,name])=>[key,name] as const),['tactical','Tactical diagram (2D)']];
  return angles.filter(([,min])=>level>=min).map(([key,,name])=>[key,name] as const);
}
export function allowedRecordedCamera(capture:CameraCapture|undefined,solid:boolean,desired:CourtCamera):CourtCamera{
  return recordedCameraChoices(capture,solid).some(([camera])=>camera===desired)?desired:'broadcast';
}
