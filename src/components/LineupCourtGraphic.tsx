import { useId } from 'react';
import type { Team } from '../types/basketball';
/** Original vector court built from regulation dimensional facts. FIBA 28 x 15 m and 6.75 m arc;
 * North American 94 x 50 ft and 23 ft 9 in arc. Sources:
 * https://about.fiba.basketball/en/our-sport/official-basketball-rules
 * https://official.nba.com/rule-no-1-court-dimensions-equipment/
 */
import { lineupGeometry } from '../game/lineupGeometry';
export function LineupCourtGraphic({team}:{team:Team}){
 const id=useId().replaceAll(':',''),g=lineupGeometry(team.id),{width:w,height:h,hoop,arc,corner,lane,free,restricted,radius}=g,y=h/2;
 const wood=id+'wood',shade=id+'shade',root=id+'court',lin='#fff7e7',paint=team.primaryColor;
 const a=hoop+Math.sqrt(Math.max(0,arc*arc-(y-corner)**2));
 const near=<g>
  <rect x="0" y={y-lane/2} width={free} height={lane} fill={paint} fillOpacity=".70" stroke={lin}/>
  <path d={`M0 ${corner} H${a} A${arc} ${arc} 0 0 1 ${a} ${h-corner} H0`} stroke={lin} fill="none"/>
  <path d={`M${free} ${y-radius} A${radius} ${radius} 0 0 1 ${free} ${y+radius}`} stroke={lin} fill="none"/>
  <path d={`M${free} ${y-radius} A${radius} ${radius} 0 0 0 ${free} ${y+radius}`} stroke={lin} strokeDasharray=".27 .22" fill="none"/>
  <path d={`M${hoop} ${y-restricted} A${restricted} ${restricted} 0 0 1 ${hoop} ${y+restricted}`} stroke={lin} fill="none"/>
  {[1.2,2.1,3.0,4.0].map(x=><path key={x} d={`M${x} ${y-lane/2}v-.14 M${x} ${y+lane/2}v.14`} stroke={lin}/>)}
  <path d={`M${hoop-.40} ${y-.91} V${y+.91}`} stroke="#f8fafc" strokeWidth=".14"/>
  <circle cx={hoop} cy={y} r=".225" fill="none" stroke="#ff8a38" strokeWidth=".12"/>
 </g>;
 return <svg className="lineup-regulation-court" viewBox={`-.65 -.65 ${w+1.3} ${h+1.3}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={g.north?'North American regulation basketball court':'FIBA regulation basketball court'} data-court-standard={g.north?'NABL':'FIBA'}>
  <defs>
   <pattern id={wood} width="2.2" height=".40" patternUnits="userSpaceOnUse"><rect width="2.2" height=".4" fill="#c9975d"/><path d="M0 .4H2.2M0 0V.4" stroke="#84532f" strokeWidth=".019" opacity=".65"/><path d="M.15 .15h1.7 M.4 .28h1.6" stroke="#f4d29d" strokeWidth=".022" opacity=".5"/></pattern>
   <linearGradient id={shade} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff3ce" stopOpacity=".17"/><stop offset="1" stopColor="#5a2e11" stopOpacity=".16"/></linearGradient>
   <clipPath id={root}><rect width={w} height={h}/></clipPath>
  </defs>
  <rect x="-.62" y="-.62" width={w+1.24} height={h+1.24} rx=".22" fill={paint} stroke="#151821" strokeWidth=".09"/>
  <rect width={w} height={h} fill={`url(#${wood})`}/>
  <rect width={w} height={h} fill={`url(#${shade})`}/>
  <g clipPath={`url(#${root})`} strokeWidth=".06" strokeLinejoin="round">
   {near}<g transform={`translate(${w} 0) scale(-1 1)`}>{near}</g>
   <path d={`M${w/2} 0V${h}`} stroke={lin}/>
   <circle cx={w/2} cy={y} r={radius} stroke={lin} fill={paint} fillOpacity=".65"/>
   {team.miniLogoUrl||team.logoUrl?<image x={w/2-1.05} y={y-1.05} width="2.1" height="2.1" href={team.miniLogoUrl??team.logoUrl} opacity=".96"/>:<text x={w/2} y={y+.17} textAnchor="middle" fill={lin} stroke="none" fontSize=".46" fontWeight="bold">{team.shortName}</text>}
   <text x={w*.24} y={y+.3} fontSize=".75" fontWeight="800" textAnchor="middle" fill={paint} fillOpacity=".45" stroke="none">{team.shortName.toUpperCase()}</text>
  </g>
  <rect width={w} height={h} fill="none" stroke={lin} strokeWidth=".08"/>
 </svg>;
}