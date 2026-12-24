import { memo, useId } from 'react';
import { arenaLettering } from '../data/clubCulture';
import { leagueForClub, type Competition } from '../data/competitions';
import { clubCrestImage } from '../game/clubCrests';
import { blend, clubTheme } from '../game/clubTheme';
import { linesFor, paintedLines } from '../game/courtLines';
import { courtPartners, partnersOnWood, type Held } from '../game/kitPlacement';
import { resolveClubCrest } from '../game/resolveClubCrest';
import type { Team } from '../types/basketball';

// Batch the staggered maple boards by stain. The same floor is used on every
// frame, with no random calls or per-board elements in the animation tree.
const maple = ['#c99257', '#d29a5d', '#d7a46a', '#dca971', '#e3b27a', '#e9ba85', '#edbf8a'];
function parquet() {
  const paths = maple.map(() => '');
  let seams = '';
  for (let row = 0; row < 38; row++) {
    const y = row * 9;
    let x = 0;
    for (let n = 0; x < 520; n++) {
      const span = Math.min(520 - x, (n ? 74 : 18) + (row * 47 + n * 37 + row * n * 5) % 81);
      const tint = (row * 13 + n * 5 + (n * row + row * row) % 11) % maple.length;
      paths[tint] += `M${x} ${y}h${span}v9h-${span}Z`;
      seams += `M${x} ${y}v9`;
      x += span;
    }
    seams += `M0 ${y}h520`;
  }
  return { paths, seams };
}
const boards = parquet();

type Props = { home: Team; neutral?: boolean; competition?: Competition; held?: Held; venueGrade?:number };

export const CourtFloor = memo(function CourtFloor({ home, neutral, competition = leagueForClub(home.id), held, venueGrade }: Props) {
  const id = useId();
  const theme = clubTheme(home);
  const sharedHall = !neutral && competition==='BSBL' && (venueGrade===0 || venueGrade===1);
  const ink = neutral ? '#0a1730' : blend(theme.secondary, '#081424', .76);
  const paint = neutral ? '#304766' : blend(theme.primary, ink, .26);
  const trim = neutral ? '#fdb802' : theme.accent;
  const markSize = neutral ? 78 : 94;
  const mark = neutral ? import.meta.env.BASE_URL + 'branding/hardwood-dynasty/hardwood-dynasty-mark.svg'
    : resolveClubCrest(home.id, home, home.logoUrl ?? home.miniLogoUrl, 'badge') ?? clubCrestImage(home);
  const name = home.name.toUpperCase();
  // The ground's name and its partners face the main camera. The rules say whether a partner may go on the wood.
  const arena = neutral ? '' : arenaLettering(home, competition);
  const { centre, corners, apron } = courtPartners(home, competition, neutral, held);
  // Clear of the substitutes' box in the NABL and of the coaches' boxes in the college game.
  const [besideTable, wide] = competition === 'NABL' ? [100, 80] : competition === 'college' ? [40, 70] : [70, 84];
  const signs: [partner: typeof centre[number], x: number, y: number, width: number][] = partnersOnWood(competition)
    ? [[centre[0], 377, 273, 104], [centre[1], 623, 273, 104], [corners[0], 650, 59, 124], [corners[1], 350, 487, 124]]
    : [[apron[0], 500 - besideTable, 13, wide], [apron[1], 500 + besideTable, 13, wide], [apron[2], 430, 533, 84], [apron[3], 570, 533, 84]];
  const book = linesFor(competition), lines = paintedLines(book);
  return <g data-floor="" aria-hidden="true" pointerEvents="none">
    <defs>
      <pattern id={id + 'maple'} patternUnits="userSpaceOnUse" width="520" height="342">
        <rect width="520" height="342" fill="#dca971"/>
        {boards.paths.map((d, i) => <path key={i} d={d} fill={maple[i]}/>)}
        <path d={boards.seams} stroke="#764b29" strokeWidth=".65" opacity=".37"/>
      </pattern>
      <pattern id={id + 'grain'} patternUnits="userSpaceOnUse" width="207" height="36">
        <path fill="#84451d" opacity=".17" d="M0 2q50 4 97 1T207 2Q105 2 81 4T0 2M37 7Q110 6 164 7Q121 5 37 7M41 13Q76 9 161 14Q86 11 41 13M0 16Q31 14 54 15Q25 15 0 17M0 21Q84 22 135 20L207 22Q118 21 88 23T0 21M46 25Q75 22 114 25Q87 24 46 25M9 31Q106 26 200 31Q106 28 9 31M80 33Q114 30 163 34Q98 32 80 33"/>
        <path stroke="#fff2cb" strokeWidth=".7" opacity=".32" d="M12 5H53M99 3H189M5 10H127M122 16H203M23 24H51M91 25H180M66 28H110M4 34H86"/>
      </pattern>
      <linearGradient id={id + 'lacquer'} x2="1" y2=".22">
        <stop stopColor="#261507" stopOpacity=".13"/>
        <stop offset=".19" stopColor="#fff5de" stopOpacity=".13"/>
        <stop offset=".27" stopColor="#fff9ef" stopOpacity=".22"/>
        <stop offset=".32" stopColor="#fff5de" stopOpacity=".05"/>
        <stop offset=".55" stopColor="#fff5de" stopOpacity=".13"/>
        <stop offset=".59" stopColor="#fff5de" stopOpacity=".02"/>
        <stop offset=".76" stopColor="#fff9ef" stopOpacity=".21"/>
        <stop offset="1" stopColor="#261507" stopOpacity=".1"/>
      </linearGradient>
      <linearGradient id={id + 'edges'} x2="0" y2="1">
        <stop stopColor="#281307" stopOpacity=".26"/>
        <stop offset=".13" stopColor="#4d2f12" stopOpacity="0"/>
        <stop offset=".79" stopColor="#4d2f12" stopOpacity="0"/>
        <stop offset="1" stopColor="#281307" stopOpacity=".31"/>
      </linearGradient>
      <g id={id + 'end'}>
        <path d={lines.inside} fill="#ffebbf" fillOpacity=".23"/>
        <path d={lines.paint} fill={paint} fillOpacity={sharedHall ? .28 : .88}/>
        <path d={lines.marks} fill="#fffcf1"/>
        <path d={lines.arc + lines.lane + lines.small + lines.ticks} fill="none" stroke="#fffcf1" strokeWidth="2"/>
        {lines.dashes && <path d={lines.dashes} fill="none" stroke="#fffcf1" strokeWidth="2" strokeDasharray={lines.dash}/>}
      </g>
      <g id={id + 'basket'}>
        <path d="M36 267H74V279H36ZM72 245h5v62h-5Z" fill="#040c16" opacity=".36" transform="translate(5 7)"/>
        <path d="M36 268H75V278H36Z" fill="#233242"/>
        <path d="M36 270H75M50 268l23-17M50 278l23 17" stroke="#b4c3ca" strokeWidth="2.2"/>
        <path d="M74 243v60" stroke="#132330" strokeWidth="6"/>
        <path d="M75 244v58" stroke="#f7faff" strokeWidth="3"/>
        <path d="M75 271h6v4h-6Z" fill="#c43f12"/>
        <circle cx="88" cy="273" r="8.2" fill="none" stroke="#0c1824" strokeWidth="4"/>
        <circle cx="88" cy="273" r="6" fill="#2b1b0f" fillOpacity=".48" stroke="#fff" strokeDasharray="2 1.8" strokeWidth="3.8"/>
        <circle cx="88" cy="273" r="8.2" fill="none" stroke="#ff6426" strokeWidth="2.8"/>
      </g>
    </defs>

    <rect width="1000" height="546" fill={ink}/>
    <path d="M0 0H354L338 8H0ZM1000 546H646L662 538H1000ZM0 546H354L338 538H0ZM1000 0H646L662 8H1000Z" fill={trim}/>
    <path d="M0 13H322M678 13H1000M0 533H322M678 533H1000" stroke={trim} strokeWidth="2" opacity=".7"/>
    {!neutral && <g fill="#fff8e5" fontFamily={theme.family} fontWeight={theme.weight}
      fontSize="22" letterSpacing="2" textAnchor="middle">
      {[-90, 90].map(angle => <text key={angle} transform={`translate(${angle < 0 ? 17 : 983} 273) rotate(${angle})`}
        y="7" textLength={Math.min(377, name.length * 15)} lengthAdjust="spacingAndGlyphs">{name}</text>)}
    </g>}

    <rect x="36" y="26" width="928" height="494" fill={`url(#${id}maple)`}/>
    <rect x="36" y="26" width="928" height="494" fill={`url(#${id}grain)`}/>
    {/* Three transverse badminton courts on a fictional shared sports hall floor.
        Decorative only: official basketball lines, dimensions and shot logic are unchanged. */}
    {sharedHall&&<g data-shared-hall-markings="" fill="none" stroke="#395e87" strokeWidth="1.5" opacity=".68">
      {(venueGrade===0?[222,500,778]:[310,690]).map(x=><g key={x}>
        <rect x={x-101} y="51" width="202" height="444"/>
        <path d={`M${x-84} 51V495 M${x+84} 51V495 M${x-101} 76H${x+101} M${x-101} 470H${x+101} M${x-101} 207H${x+101} M${x-101} 339H${x+101} M${x} 51V207 M${x} 339V495`}/>
      </g>)}
    </g>}

    <use href={'#' + id + 'end'}/>
    <use href={'#' + id + 'end'} transform="translate(1000 0) scale(-1 1)"/>
    <circle cx="500" cy="273" r={lines.circles[0]} fill={sharedHall?'none':ink}/>
    <circle cx="500" cy="273" r={lines.circles[0] - 5} stroke={trim} fill="none" strokeWidth="2"/>
    <path d={lines.halfway} stroke="#fffaf0" strokeWidth="2"/>
    {lines.circles.map(r => <circle key={r} cx="500" cy="273" r={r} fill="none" stroke="#fffbf1" strokeWidth="2"/>)}
    <rect x="36" y="26" width="928" height="494" fill={`url(#${id}lacquer)`}/>
    <rect x="36" y="26" width="928" height="494" fill={`url(#${id}edges)`} stroke="#fffdf3" strokeWidth="3"/>
    {arena && (book.ticks.some(tick => tick.inside) ? [[356, 76], [644, 484]] : [[350, 66], [650, 494]]).map(([x, y]) => <text key={x} data-arena-name="" x={x} y={y} fontSize="20" letterSpacing="1" textAnchor="middle"
      fontFamily={theme.family} fontWeight={theme.weight} fill={ink} opacity=".86" textLength={Math.min(236, arena.length * 12)} lengthAdjust="spacingAndGlyphs">{arena}</text>)}
    {signs.map(([{ name: partner, artwork }, x, y, width]) => <g key={[x, y].join()} data-partner={partner}>
      {partnersOnWood(competition) && <rect x={x - width / 2 - 5} y={y - width / 8 - 3} width={width + 10} height={width / 4 + 6} rx="3" fill={ink}/>}
      <image href={artwork} x={x - width / 2} y={y - width / 8} width={width} height={width / 4}/>
    </g>)}
    <image data-crest="" href={mark} x={500 - markSize / 2} y={273 - markSize / 2} width={markSize} height={markSize}
      onError={e => {
        if (!neutral) {
          const fallback = clubCrestImage(home);
          if (e.currentTarget.getAttribute('href') !== fallback) e.currentTarget.setAttribute('href', fallback);
        }
      }}/>
    <use href={'#' + id + 'basket'}/>
    <use href={'#' + id + 'basket'} transform="translate(1000 0) scale(-1 1)"/>
  </g>;
});
