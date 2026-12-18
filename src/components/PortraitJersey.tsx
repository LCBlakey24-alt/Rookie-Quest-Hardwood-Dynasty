import { clubTypeface } from '../game/clubTheme';
import { clubStrip, hasRoundCollar, type KitSide, type KitTeam } from '../game/clubVisuals';
import { kitMotifs, makerMark, shirtEmblem } from './ClubKits';
import { UniformImage } from './UniformImage';

type Props = {
  id: string;
  radius: number;
  compact: boolean;
  team?: KitTeam;
  side: KitSide;
  jersey: Pick<ReturnType<typeof clubStrip>, 'body' | 'trim' | 'motif' | 'text' | 'pattern' | 'wordmark' | 'font'>;
};

// The neck and deltoids sit behind both bindings. The front of the vest
// covers the lower cutout, with enough overlap for compact plate rounding.
export function PortraitShoulders({ id, radius }: Pick<Props, 'id' | 'radius'>) {
  return <path d={`M${62-radius} 79 Q${61-radius} 90 ${55-radius} 93
    C18 100 0 97 -9 118 V148H129V118 C120 97 102 100 ${65+radius} 93
    Q${59+radius} 90 ${58+radius} 79Z`} fill={`url(#${id}-neck)`}/>;
}

const binding = 'M9 101 Q9 123 -3 146 M111 101 Q111 123 123 146';

export function PortraitJersey({ id, radius, compact, team, side, jersey }: Props) {
  const typeface = clubTypeface(team?.id ?? '', jersey.font ? { base: '', font: jersey.font } : team?.brand);
  const half = Math.max(19, Math.min(26, radius + 1.6));
  const l = 60 - half, r = 60 + half;
  const scoop = hasRoundCollar(jersey.pattern)
    ? `C${l+1} 106 47 114 60 114 S${r-1} 106 ${r} 93`
    : `C${l+1} 104 48 110 60 116 C72 110 ${r-1} 104 ${r} 93`;
  const collar = `M${l} 93${scoop}`;
  const shape = `${collar} Q${r+6} 94 111 101 Q111 123 123 146 H-3 Q9 123 9 101 Q${l-6} 94 ${l} 93Z`;
  const topEdge = `M0 105L9 101Q${l-6} 94 ${l} 92L60 84L${r} 92Q${r+6} 94 111 101L120 105V144H0Z`;
  const words = jersey.wordmark.toUpperCase();

  return <g data-portrait-layer="jersey">
    <defs>
      <clipPath id={id+'-bindings'}><path d={topEdge}/></clipPath>
      <clipPath id={id+'-jersey'}><path d={shape}/></clipPath>
      <linearGradient id={id+'-fabric'} x2="1" y2=".08">
        <stop stopColor="#090e18" stopOpacity=".64"/>
        <stop offset=".11" stopColor="#fff" stopOpacity=".19"/>
        <stop offset=".22" stopColor="#0c1020" stopOpacity=".17"/>
        <stop offset=".43" stopColor="#fff" stopOpacity=".04"/>
        <stop offset=".72" stopColor="#141222" stopOpacity=".12"/>
        <stop offset=".88" stopColor="#eef3fa" stopOpacity=".09"/>
        <stop offset="1" stopColor="#060916" stopOpacity=".65"/>
      </linearGradient>
      <linearGradient id={id+'-throat'} x2="0" y2="1">
        <stop stopColor="#27170d" stopOpacity="0"/>
        <stop offset=".68" stopColor="#200e04" stopOpacity=".09"/>
        <stop offset="1" stopColor="#100702" stopOpacity=".45"/>
      </linearGradient>
      {!compact && <pattern id={id+'-mesh'} patternUnits="userSpaceOnUse" width="1.3" height="1.8">
        <path d="M.33 .2v.36m.65.54v.36" stroke="#060a10" strokeWidth=".42" strokeLinecap="round"/>
        <path d="M.33 .65v.14m.65.76v.14" stroke="#fff" strokeWidth=".33" />
      </pattern>}
    </defs>
    <path d={`${collar} Q60 91 ${l} 93Z`} fill={`url(#${id}-throat)`}/>
    <path d={`M${l} 92Q${l+5} 104 57 108 L60 111 63 108Q${r-5} 104 ${r} 92`}
      stroke="#2a130b" strokeWidth="2.5" opacity=".055" fill="none"/>
    <path d={shape} fill={jersey.body}/>
    <g clipPath={`url(#${id}-jersey)`}>
      <path d={kitMotifs[jersey.pattern]} fill={jersey.motif} opacity=".78" transform="translate(0 94) scale(1.2 .75)"/>
      {/* Sample the chest, below the catalogue neckline. Both shirt sizes
          share the same print coordinates as the editable uniform. */}
      {team && <svg x="0" y="92" width="120" height="53" viewBox="62 86 156 75" preserveAspectRatio="none">
        <UniformImage team={team} side={side} small={compact} />
      </svg>}
      <path d={shape} fill={`url(#${id}-fabric)`}/>
      {!compact && <path d={shape} fill={`url(#${id}-mesh)`} opacity=".21"/>}
      <path d={`M9 101Q${l-6} 94 ${l} 92M${r} 92Q${r+6} 94 111 101`} stroke="#fff" strokeOpacity=".27" strokeWidth="1.5" fill="none"/>
      <path d="M10 100Q16 117 6 146L19 146Q15 113 10 100M110 100Q106 119 114 146H103Q106 133 110 100" fill="#15101c" opacity=".24"/>
      <path d="M10 102Q20 119 19 146L22 146Q21 117 10 102M110 102Q103 121 102 146H99Q101 116 110 102" fill="#fff" opacity=".11"/>
      {team && !compact && <g aria-hidden="true" data-layer="crest" transform="translate(89 105) scale(.51)">{shirtEmblem(team)}</g>}
      {team && team.kit?.maker !== 'none' && <path data-layer="manufacturer" d={makerMark}
        transform="translate(20 107) scale(.51)" fill={jersey.text} />}
      {words && <text x="60" y="138" textAnchor="middle" fill={jersey.text} stroke={jersey.body} strokeWidth="1.4" paintOrder="stroke"
        fontSize="12.6" fontWeight={typeface.weight} letterSpacing={typeface.tracking} fontFamily={`"${typeface.family}", system-ui, sans-serif`}
        textLength={Math.min(78, words.length * 7.6)} lengthAdjust="spacingAndGlyphs">{words}</text>}
    </g>
    <g fill="none" strokeLinejoin="round" strokeLinecap="round" clipPath={`url(#${id}-bindings)`}>
      <path d={collar} stroke="#180e09" strokeOpacity=".35" strokeWidth="5"/>
      <path d={binding} stroke="#0c0c12" strokeOpacity=".5" strokeWidth="5"/>
      <path d={collar+' '+binding} stroke={jersey.trim} strokeWidth="4"/>
      <path d={collar+' '+binding} stroke={jersey.body} strokeWidth=".92"/>
      <path d={collar+' '+binding} stroke={`url(#${id}-fabric)`} strokeWidth="4" opacity=".8"/>
      <path d={collar} stroke="#fff" strokeWidth=".65" opacity=".4" transform="translate(0 -1.65)"/>
      <path d={collar} stroke="#070912" strokeWidth=".75" opacity=".35" transform="translate(0 1.85)"/>
      {!compact && <path d={collar} stroke={jersey.text} strokeDasharray=".7 .65" strokeWidth=".43" opacity=".66" transform="translate(0 3.7)"/>}
    </g>
  </g>;
}
