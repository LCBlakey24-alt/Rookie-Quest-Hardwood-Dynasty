import { useId } from 'react';
import type { Player } from '../types/basketball';
import { clubTypeface } from '../game/clubTheme';
import { clubStrip, portraitRecipe, portraitTexture, type KitTeam } from '../game/clubVisuals';
import { kitMotifs } from './ClubKits';

const skin = [
  ['#f2c9ac','#c98971'], ['#eab492','#b97558'], ['#d5a17a','#a4684f'], ['#c4865e','#88513c'],
  ['#b3734d','#7b4533'], ['#a56345','#6d392d'], ['#965737','#613527'], ['#814732','#542b22'],
  ['#693b2b','#47271f'], ['#573224','#3b211b'],
] as const;
const hairColor = ['#171622','#2d2221','#4d3126','#634631','#974d34','#b78a52','#ababa6'];
const iris = ['#442c24','#886343','#516c68','#506779'];
const faceShapes = [
  'M34 47Q36 28 60 28T86 47L86 75Q83 88 71 99Q60 105 49 99Q36 89 33 75Z',
  'M31 47Q34 27 60 27T89 47L87 83Q84 96 73 102H47Q35 97 33 83Z',
  'M35 47Q35 28 60 28T85 47L85 73Q82 86 68 102Q60 106 52 102Q38 88 35 73Z',
  'M30 49Q32 30 60 29Q89 30 90 49L87 80Q80 99 60 100Q39 99 33 80Z',
  'M34 46Q37 24 60 25Q82 24 86 46L84 78Q78 94 67 103Q60 107 53 103Q41 94 36 78Z',
];
const hairStyles = [
  '', // shaved
  'M31 65V45Q34 27 59 25Q79 24 88 39L89 63 84 57 82 44Q66 36 40 46L36 62Z',
  'M28 61V39Q31 24 45 24Q52 15 60 20Q66 15 73 21Q89 22 91 40V61L84 56 81 43 39 44 35 58Z',
  'M29 62 27 39 33 28 43 26 49 16 55 25 65 14 68 24 79 17 81 27 92 28 89 63 83 56 81 40Q55 32 40 45L35 59Z',
  'M28 65V42Q24 27 38 23Q38 15 50 17Q63 9 71 16Q83 11 86 23Q100 24 92 43L89 62 83 53 80 43Q64 44 54 37 39 45 35 63Z',
  'M31 63V42Q34 24 55 23L59 38 41 47 36 62ZM62 38 60 23Q85 22 90 43V65L84 61 81 48Z',
  'M28 65 27 40Q30 19 58 18Q79 16 92 35L91 65 84 58 85 43 76 34Q64 37 49 46L38 44 35 64Z',
  'M30 65Q24 54 26 38Q22 26 33 24Q36 16 48 17Q54 9 64 15Q75 10 81 19Q95 17 97 38L91 66 85 59 83 44Q76 39 67 44Q60 37 51 44L39 43 36 62Z',
  'M28 76V46Q27 25 52 24Q77 21 89 38L93 78 84 82 82 49Q67 46 55 33Q51 45 39 48L37 81Z M67 22Q63 10 77 9Q92 11 86 24Z',
  'M30 65 27 44Q30 24 54 22Q79 19 90 38L92 69 85 77 83 44Q64 32 40 43L37 76Z',
];
const beardStyles = [
  '',
  'M44 79Q54 72 59 77Q65 73 76 79L75 82 60 80 45 82Z',
  'M51 88Q60 90 69 88L70 97 60 102 50 96Z',
  'M44 79Q54 72 60 77 66 73 76 79L74 82 61 80 45 82ZM52 88H68L72 95 60 103 48 95Z',
  'M35 69 43 85 52 92H68L77 85 85 69 83 86Q74 103 60 105 46 103 37 86Z',
  'M34 67 40 74 45 85 51 81 59 80 69 82 75 84 80 72 86 67 84 85Q78 109 60 112 42 108 36 85Z',
  'M35 71 42 88 53 98H67L78 88 85 71 83 88 73 100 60 107 47 100 37 87Z',
];
const mouths = ['M51 86Q60 89 69 86','M50 87Q60 84 70 87','M52 87h16','M49 86Q60 92 71 86'];

export function PlayerPortrait({ player, team, decorative = false }: { player: Player; team: KitTeam; decorative?: boolean }) {
  const id = useId();
  const a = portraitRecipe(player);
  const detail = portraitTexture(player);
  const jersey = clubStrip(team, 'home');
  const typeface = clubTypeface(team.id, jersey.font ? { base: '', font: jersey.font } : team.brand);
  const [light, shade] = skin[a.skin];
  const hair = hairColor[a.hairColor];
  const collar = 'M41 110Q60 129 79 110l22 8q16 5 19 20v6H0v-6q4-15 19-20Z';
  const mouth = mouths[a.mouth];
  const open = [2.65, 1.85, 3.05, 2.35][a.eyes];
  const headScale = [1, 1.045, .96, 1.06, .975][a.face];
  const faceShift = 60 * (1 - headScale);
  const earSize = [1, .89, 1.06, .95, 1.12][a.face] + (detail.ear - 1.5) * .035;
  return <svg viewBox="0 0 120 144" className="player-portrait" role={decorative ? undefined : "img"} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : `Portrait of ${player.name}`}
    data-face-recipe={Object.values(a).join('-')} data-face-detail={Object.values(detail).join('-')} data-kit-body={jersey.body}>
    <defs>
      <linearGradient id={`${id}-sky`} x2="1" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#33445e"/><stop offset="1" stopColor="#141c2b"/>
      </linearGradient>
      <linearGradient id={`${id}-skin`} x2="1" y2=".45" gradientUnits="objectBoundingBox">
        <stop stopColor={light}/><stop offset=".56" stopColor={light}/><stop offset="1" stopColor={shade}/>
      </linearGradient>
      <radialGradient id={`${id}-studio`} cx=".39" cy=".35" r=".65">
        <stop stopColor="#a2c1e3" stopOpacity=".26"/><stop offset="1" stopColor="#172339" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={`${id}-fabric`} x2="1" y2=".24">
        <stop stopColor="#10101b" stopOpacity=".44"/><stop offset=".27" stopColor="#fff" stopOpacity=".18"/>
        <stop offset=".59" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#05060b" stopOpacity=".46"/>
      </linearGradient>
      <clipPath id={`${id}-head`}><path d={faceShapes[a.face]}/></clipPath>
      <clipPath id={`${id}-hair`}><path d={hairStyles[a.hair] || 'M0 0Z'}/></clipPath>
      <clipPath id={`${id}-jersey`}><path d={collar}/></clipPath>
    </defs>
    <path d="M0 0h120v144H0Z" fill={`url(#${id}-sky)`}/>
    <rect width="120" height="144" fill={`url(#${id}-studio)`}/>
    <path d="M0 107 120 60M0 122 120 75M0 137 120 90" stroke="#ffffff" opacity=".1" strokeWidth="1"/>
    <ellipse cx="60" cy="61" rx="44" ry="49" fill="#f0f7ff" opacity=".05"/>
    <path d="M43 91v13q-5 8-12 11l29 16 29-16q-8-4-12-11V91Z" fill={shade}/>
    <path d="M47 102q16 7 28-1v14q-13 14-28-1Z" fill={light} opacity=".53"/>
    <path d={collar} fill={jersey.body}/>
    <g clipPath={`url(#${id}-jersey)`}>
      <path d={kitMotifs[jersey.pattern]} fill={jersey.motif} opacity=".64" transform="translate(-11 108) scale(1.42 .43)"/>
      <path d={collar} fill={`url(#${id}-fabric)`}/>
      <path d="M23 120Q18 133 20 144M97 120q5 13 3 24" stroke="#15151e" strokeOpacity=".42" strokeWidth="1" fill="none"/>
      <path d="M18 118 29 144M103 118 92 144" stroke={jersey.trim} strokeWidth="4"/>
      <text x="60" y="141" textAnchor="middle" fill={jersey.text} stroke={jersey.body} strokeWidth="2" paintOrder="stroke"
        fontSize="9" fontWeight={typeface.weight} fontFamily={`${typeface.family},system-ui,sans-serif`}>{team.shortName}</text>
    </g>
    <path d="M41 110Q60 129 79 110" stroke={jersey.trim} strokeWidth="3" fill="none"/>
    <g transform={`translate(${faceShift} 0) scale(${headScale} 1)`}>
    <g transform={`translate(0 ${70*(1-earSize)}) scale(1 ${earSize})`}>
      <path d="M35 62Q24 57 27 70Q28 80 37 79M85 62Q96 57 93 70Q92 80 83 79" fill={shade} stroke={shade} strokeWidth="2"/>
      <path d="M29 65q4-2 6 7M91 65q-4-2-6 7" stroke={light} strokeOpacity=".48" strokeWidth="1.35" strokeLinecap="round" fill="none"/>
      <path d="M33 68q-4 1-1.4 5.5m55.4-5.5q4 1 1.4 5.5" stroke="#41241f" strokeOpacity=".36" strokeWidth="1" strokeLinecap="round" fill="none"/>
    </g>
    <path d={faceShapes[a.face]} fill={`url(#${id}-skin)`} stroke={shade} strokeWidth="1.2"/>
    <g clipPath={`url(#${id}-head)`}>
      <path d="M60 29Q51 45 59 55Q62 58 60 68L65 73 64 79Q66 89 66 102L103 108V25Z" fill={shade} opacity=".25"/>
      <path d="M41 67Q46 76 54 77L48 82Q41 79 40 73ZM65 68q9 10 19 2l-4 10-13-2Z" fill={light} opacity=".24"/>
      <path d={`M39 70Q46 ${65 + detail.cheek} 52 ${71 + detail.cheek}M68 ${71 + detail.cheek}Q76 ${65 + detail.cheek} 83 70`}
        fill="none" stroke="#ffdbbd" strokeOpacity=".24" strokeWidth="2.1" strokeLinecap="round"/>
      <path d="M38 79Q44 90 51 93M82 80Q76 91 70 94" fill="none" stroke="#471c22" strokeOpacity={.13 + detail.cheek * .027} strokeWidth="3" strokeLinecap="round"/>
      {detail.freckles && <g fill="#632d26" opacity=".51">
        {[[43,72],[45,75],[48,71],[51,73],[54,72],[57,71],[61,72],[65,71],[70,71],[74,73],[76,75],[79,72]].map(([x,y],i) =>
          <circle key={i} cx={x} cy={y} r={i%3===0 ? '.74' : '.5'}/>)}
      </g>}
      {detail.likeness === 0 && <circle cx="73.5" cy="79" r=".95" fill="#482b28" opacity=".7"/>}
      {detail.likeness === 1 && <path d="m42 70 3 6" stroke="#efbdb4" opacity=".62" strokeWidth=".95" strokeLinecap="round"/>}
      <path d="M59 62l-3 12 4 2" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="1.3" strokeLinecap="round"/>
    </g>
    <path d="M39 73q9 7 14 16l-13-4ZM79 71l-8 17 12-8Z" fill={shade} opacity=".35"/>
    <path d="M41 47Q53 36 68 40" fill="none" stroke="#fff" opacity=".14" strokeWidth="2" strokeLinecap="round"/>
    {hairStyles[a.hair] && <path d={hairStyles[a.hair]} fill={hair} stroke="#130e12" strokeOpacity=".42" strokeWidth="1.4"/>}
    {a.hair > 0 && <g clipPath={`url(#${id}-hair)`} fill="none" stroke="#fff" strokeLinecap="round">
      {a.hair === 4 || a.hair === 7
        ? Array.from({ length: 15 }, (_, i) => <path key={i} d={`M${31 + (i%5)*12} ${25+Math.floor(i/5)*8}q3-4 6 0`} strokeOpacity={.11 + (i%3)*.033} strokeWidth="1.2"/>)
        : Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${31+i*5} ${47-i*3}q13-16 30-15`} strokeOpacity={i%2 ? '.13' : '.22'} strokeWidth={a.hair===1 ? '.65' : '1.15'}/>)
      }
    </g>}
    {a.hair === 0 && detail.stubble && <g fill={shade} opacity=".43">
      {Array.from({length:21},(_,i) => <circle key={i} cx={39+i*2.06} cy={34 + (i-10)**2*.062 + (i%3)*.67} r=".68"/>)}
    </g>}
    {a.hair > 0 && <g clipPath={`url(#${id}-hair)`} fill="none" stroke={shade} opacity=".32">
      <path d={`M33 50Q44 ${36-detail.hairline} 62 40T89 51`} strokeWidth="2.4"/>
      <path d="M35 46q1 8-3 14m56-14q-1 8 1 14" strokeWidth="1.3"/>
    </g>}
    <path d={`M40 58q7 ${-a.brow-2} 15 -1M65 57q8 ${-a.brow-1} 14 1`} stroke={hair} strokeOpacity=".88" strokeWidth="2.1" fill="none" strokeLinecap="round"/>
    {[47.5,72.5].map((x) => <g key={x}>
      <ellipse cx={x} cy="64" rx="5.8" ry={open} fill="#f8ece0"/>
      <ellipse cx={x+(a.eyes%2 ? .6 : -.5)} cy="64" rx="2.35" ry="2.4" fill={iris[a.iris]}/>
      <circle cx={x} cy="64" r="1.05" fill="#161520"/><circle cx={x+.8} cy="62.8" r=".6" fill="#fff"/>
      <path d={`M${x-6.3} 64q6-6 12.6 0`} stroke={shade} strokeWidth="1" fill="none"/>
      <path d={`M${x-4.6} 68q4.6 2.3 9.2 0`} stroke={shade} strokeOpacity=".46" strokeWidth=".66" fill="none"/>
    </g>)}
    <path d={`M60 62q-1 7 ${-3-a.nose} 13q4 4 ${8+1.3*a.nose} 0`} stroke={shade} strokeWidth="1.6" strokeLinecap="round" fill="none"/>
    {beardStyles[a.beard] && <path d={beardStyles[a.beard]} fill={hair} opacity={a.beard===4 ? '.62' : '.92'}/>}
    {detail.stubble && a.beard < 4 && <g fill={hair} opacity=".24">
      {Array.from({length:22},(_,i) => <circle key={i} cx={42+(i%11)*3.57} cy={88+Math.floor(i/11)*3.3+(1-Math.abs(i%11-5)/5)*5.8} r=".65"/>)}
    </g>}
    <path d="M54 89Q60 93 66 89" stroke="#f2b3a1" strokeOpacity=".29" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
    <path d={mouth} stroke={a.beard>=5 ? light : shade} strokeWidth="1.5" strokeLinecap="round" fill="none"/>
    <path d="M55 94q5 1 10 0" stroke={shade} strokeWidth="1.2" fill="none" opacity=".64"/>
    </g>
  </svg>;
}
