import { useId } from 'react';
import type { OfficeScene } from '../game/officeScene';

// Original 2D room illustration; independent from the existing rendered office photographs.
const homeScene = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1254 624"><defs><linearGradient id="wall" x2="1" y2="1"><stop stop-color="#ded3bf"/><stop offset="1" stop-color="#877d70"/></linearGradient><linearGradient id="wood" x2="0" y2="1"><stop stop-color="#a77a4a"/><stop offset="1" stop-color="#56402c"/></linearGradient></defs><path fill="url(#wall)" d="M0 0h1254v624H0z"/><path fill="#c0b6a6" d="M0 0h1254v26H0z"/><rect x="382" y="50" width="490" height="355" rx="3" fill="#5d5550"/><rect x="394" y="62" width="466" height="330" fill="#d1e0df"/><path fill="#e2d9ca" d="M375 399h505v14H375z"/><path fill="#b3a795" d="M0 464h1254v160H0z"/><rect x="34" y="80" width="261" height="210" rx="3" fill="#8c6c4a"/><rect x="45" y="91" width="239" height="188" fill="#a58a68"/><g fill="#f3ead8" stroke="#776859"><rect x="61" y="111" width="91" height="74" transform="rotate(-5 61 111)"/><rect x="164" y="127" width="94" height="99" transform="rotate(4 164 127)"/></g><path stroke="#6e7f83" stroke-width="2" d="M75 144h60m-60 12h50m100 20h-60m0 13h60m-60 13h48"/><path fill="#53616a" d="M520 416q0-42 38-42h138q30 0 30 44v86H520z"/><rect x="918" y="95" width="278" height="172" rx="3" fill="#f7f3e7" stroke="#777" stroke-width="8"/><g fill="none" stroke="#7a827b" stroke-width="3"><path d="M932 110h250v142H932zM1057 110v142M932 145h51v72h-51M1182 145h-51v72h51"/><circle cx="1057" cy="181" r="27"/></g><path d="M80 481L1168 481 1254 558V624H0v-66z" fill="url(#wood)"/><path d="M84 482h1084l45 40H38z" fill="#b58f60"/><path d="M130 489l-21-148q-1-11 11-13h193l37 161z" fill="#29353f"/><path d="M135 478l-18-141h192l30 141z" fill="#526d85"/><path d="M129 489h215l58 45H94z" fill="#69767d"/><rect x="464" y="489" width="180" height="58" rx="3" fill="#ece7dd" transform="rotate(-4 464 489)"/><path d="M485 505h139m-139 12h100m-100 12h114" stroke="#aaa59a" stroke-width="2"/><rect x="720" y="505" width="67" height="35" rx="5" fill="#263542"/><path d="M1030 495h87l-12-10h-62z" fill="#3c4341"/><path d="M1076 485v-102l-63-55" stroke="#4b5351" stroke-width="9" fill="none"/><path d="M979 329q15-40 45 0z" fill="#66716e"/><path d="M979 330h45" stroke="#ffe6ad" stroke-width="4"/><circle cx="932" cy="490" r="31" fill="#bd713f" stroke="#5c3b27" stroke-width="3"/><path d="M902 490h60m-30-30v60m-22-50q42 20 42 40" stroke="#5c3b27" fill="none" stroke-width="2"/></svg>`);

// Pixel-space openings from the existing three room images. Shapes exclude window frames and furniture.
// They are scaled with the base picture as one 2D composition; never edit the source photographs.
const openings = {
 home:{w:1254,h:624,path:'M394 62H860V392H723Q720 374 696 374H558Q532 374 525 392H394Z',box:[394,62,466,330]},
 club:{w:1254,h:624,path:'M427 125H549V429H427ZM568 125H731V429H568ZM750 125H879V429H750Z',box:[427,125,452,304]},
 regional:{w:1254,h:624,path:'M427 49H549V394H427ZM566 49H730V350H566ZM749 49H879V394H771L749 359ZM427 407H491V449H427ZM771 407H879V449H771Z',box:[427,49,452,400]},
 executive:{w:1881,h:836,path:'M656 51H846V478H825L802 491L774 529H656ZM868 51H1142V474H868ZM1163 51H1342V531H1170L1163 505ZM656 554H764V613H656ZM1176 554H1342V613H1176Z',box:[656,51,686,562]},
} as const;
function Skyline({scene,id}:{scene:OfficeScene;id:string}) {
 const water=scene.view==='waterfront'||scene.view==='river', hills=scene.view==='hills', tall=scene.view==='urban';
 let cursor=0;
 const random=(k:number)=>((scene.seed>>>((k%4)*8))&255)/255;
 const structures=Array.from({length:17},(_,i)=>{
   const w=21+random(i+3)*14, x=cursor;cursor+=w+2;
   const h=tall?35+random(i)*104:water?20+random(i)*63:18+random(i)*36;
   return {x,w,h: h*(.7+.3*((i*7%11)/10)), color:['#667886','#8c9999','#a9aaa0','#566b78','#927e70'][i%5]};
 });
 return <>
   <defs><linearGradient id={id+'sky'} x1="0" x2="0" y1="0" y2="1"><stop stopColor="#708ea8"/><stop offset=".62" stopColor="#e1c5aa"/><stop offset="1" stopColor="#d9d2bb"/></linearGradient>
     <linearGradient id={id+'ground'} x1="0" x2="0" y1="0" y2="1"><stop stopColor={water?'#75969e':'#829281'}/><stop offset="1" stopColor={water?'#456675':'#56695c'}/></linearGradient></defs>
   <rect width="480" height="320" fill={'url(#'+id+'sky)'}/>
   <path d="M-15 85 Q65 58 140 86 T330 70 T515 74M-10 124 Q70 103 150 124T360 108T520 115" stroke="#eee4d7" strokeOpacity=".45" strokeWidth="8" fill="none"/>
   {hills?<path d="M0 199L68 147 100 158 163 110 221 157 275 130 374 184 431 139 480 181V240H0z" fill="#82918f"/>:<path d="M0 215Q70 195 125 209T290 197T480 211V249H0z" fill="#9bada8"/>}
   <rect y="242" width="480" height="78" fill={'url(#'+id+'ground)'}/>
   {structures.map((b,i)=><g key={i}><rect x={b.x} y={242-b.h} width={b.w} height={b.h} fill={b.color}/>
     {!tall&&i%3===0&&<path d={`M${b.x-2} ${242-b.h} l${b.w/2+2} -9 l${b.w/2+2} 9z`} fill="#556772"/>}
     {Array.from({length:Math.floor(b.h/13)},(_,j)=><path key={j} d={`M${b.x+4} ${249-b.h+j*13}h${b.w-8}`} stroke="#ece0bd" strokeWidth="2" strokeOpacity=".67" strokeDasharray="4 5"/>)}
   </g>)}
   {water?<><path d="M0 251h480M51 277h120m32 14h175M8 310h85m202-46h149" stroke="#e2cbb4" strokeOpacity=".5" strokeWidth="3"/>{scene.view==='river'&&<path d="M0 268h480m-430 0q32-37 64 0m115 0q32-37 64 0m120 0q32-37 64 0" fill="none" stroke="#697a7d" strokeWidth="5"/>}</>:<><path d="M0 300Q150 275 480 293V320H0z" fill="#9a9690"/>{[18,90,216,354,447].map((x,i)=><g key={x}><path d={`M${x} 285v-28`} stroke="#605d52" strokeWidth="3"/><ellipse cx={x} cy={252+i%2*8} rx="12" ry="20" fill="#637e72"/></g>)}</>}
   <rect width="480" height="320" fill="#d2d7d3" opacity=".08"/>
 </>;
}
export function OfficeSceneArt({scene}:{scene:OfficeScene}) {
 const id='office'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const {w,h,path,box}=openings[scene.room];
 const [x,y,width,height]=box;
 return <div className="office-scene-composition" data-scene-version={scene.version} data-window-view={scene.view} data-office-installed={scene.installedOffice?'yes':'no'}>
   <img src={scene.room==='home'?homeScene:import.meta.env.BASE_URL+'art/office/'+scene.room+'.webp'} alt=""/>
   <svg aria-hidden="true" className="office-scene-window" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
     <defs><clipPath id={id+'clip'}><path d={path}/></clipPath></defs>
     <g clipPath={'url(#'+id+'clip)'}><svg x={x} y={y} width={width} height={height} viewBox="0 0 480 320" preserveAspectRatio="none"><Skyline scene={scene} id={id}/></svg></g>
     {scene.room==='home'&&<path stroke="#635e57" strokeWidth="8" d="M627 62V393M394 224H860"/>}
   </svg>
 </div>;
}
