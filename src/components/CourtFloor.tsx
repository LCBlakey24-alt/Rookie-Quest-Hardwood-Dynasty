import { memo, useId } from 'react';
import { courtMotifs } from '../data/courtMotifs';
import { arenaLettering } from '../data/clubCulture';
import { leagueForClub, type Competition } from '../data/competitions';
import { clubCrestImage } from '../game/clubCrests';
import { clubTheme } from '../game/clubTheme';
import { courtDesign, courtPartKeys, neutralCourt, type CourtChoice } from '../game/courtDesign';
import { linesFor, paintedLines } from '../game/courtLines';
import { courtPartners, partnersOnWood, type Held } from '../game/kitPlacement';
import { resolveClubCrest } from '../game/resolveClubCrest';
import type { Team } from '../types/basketball';

// Batch the boards by tone. The same floor is used on every frame, with no random calls or per-board elements in the animation tree.
type Boards = { wide: number; high: number; turn?: number; paths: string[]; seams: string };
const tones = 7;
const empty = (wide: number, high: number, turn?: number): Boards => ({ wide, high, turn, paths: Array<string>(tones).fill(''), seams: '' });
function strips() {
  const floor = empty(520, 342);
  for (let row = 0; row < 38; row++) {
    const y = row * 9;
    let x = 0;
    for (let n = 0; x < 520; n++) {
      const span = Math.min(520 - x, (n ? 74 : 18) + (row * 47 + n * 37 + row * n * 5) % 81);
      floor.paths[(row * 13 + n * 5 + (n * row + row * row) % 11) % tones] += `M${x} ${y}h${span}v9h-${span}Z`;
      floor.seams += `M${x} ${y}v9`;
      x += span;
    }
    floor.seams += `M0 ${y}h520`;
  }
  return floor;
}
/** Blocks of four boards, turned one way and then the other. */
function squares() {
  const floor = empty(216, 216);
  for (let block = 0; block < 36; block++) {
    const x = block % 6 * 36, y = Math.floor(block / 6) * 36, flat = (block + Math.floor(block / 6)) % 2;
    for (let n = 0; n < 4; n++) {
      const box = flat ? `M${x} ${y + n * 9}h36v9h-36Z` : `M${x + n * 9} ${y}v36h9v-36Z`;
      floor.paths[(block * 5 + n * 3 + block * n % 4) % tones] += box;
      floor.seams += box;
    }
  }
  return floor;
}
/** Boards meeting end to side. Drawn square on and turned by half a right angle. */
function herringbone() {
  const floor = empty(144, 144, 45);
  for (let n = 0; n < 16; n++) for (let m = 0; m < 2; m++) for (const down of [-144, 0, 144]) for (const over of [-144, 0, 144]) {
    const flat = `M${n * 9 + m * 72 + over} ${n * 9 + down}h36v9h-36Z`, tall = `M${n * 9 + over} ${(n - 7) * 9 + m * 72 + down}h9v36h-9Z`;
    floor.paths[(n * 5 + m * 3) % tones] += flat;
    floor.paths[(n * 3 + m * 5 + 2) % tones] += tall;
    floor.seams += flat + tall;
  }
  return floor;
}
/** Slanting boards that meet in points. */
function chevron() {
  const floor = empty(84, 189);
  for (let n = 0; n < 24; n++) {
    const y = n * 9, up = `M0 ${y}L42 ${y - 21}v9L0 ${y + 9}Z`, down = `M42 ${y - 21}L84 ${y}v9L42 ${y - 12}Z`;
    floor.paths[n % 21 * 5 % tones] += up;
    floor.paths[(n % 21 * 3 + 2) % tones] += down;
    floor.seams += up + down;
  }
  return floor;
}
const lay = { strip: strips, squares, herringbone, chevron };
const laid: Partial<Record<keyof typeof lay, Boards>> = {};

/** The club figure at a size, in place. Every figure is drawn in a box 24 by 24. */
const placed = (x: number, y: number, size: number, turn = 0) => `translate(${x} ${y}) rotate(${turn}) scale(${size / 24}) translate(-12 -12)`;
const around = (count: number) => Array.from({ length: count }, (_, i) => (i + .5) * 360 / count);

type Props = {
  home: Team; neutral?: boolean; competition?: Competition; held?: Held;
  /** The court level the home club has bought. */
  level?: number;
  /** What the GM chose instead of the club's own design. */
  choice?: CourtChoice;
};

export const CourtFloor = memo(function CourtFloor({ home, neutral, competition = leagueForClub(home.id), held, level, choice }: Props) {
  const id = useId(), url = (name: string) => `url(#${id}${name})`;
  const theme = clubTheme(home), design = neutral ? neutralCourt : courtDesign(home, level, choice), { colours } = design;
  const painted = design.surround !== 'bare', wreath = design.centre.endsWith('Wreath'), centreStyle = design.centre.replace('Wreath', ''), figured = design.arc.endsWith('Figures'), tone = design.arc.replace('Figures', '');
  const crown = design.detail === 'crown' || design.detail === 'both', inlay = design.detail === 'figure' || design.detail === 'both';
  const boards = laid[design.laying] ??= lay[design.laying]();
  const markSize = neutral ? 78 : 94;
  const mark = neutral ? import.meta.env.BASE_URL + 'branding/hardwood-dynasty/hardwood-dynasty-mark.svg'
    : resolveClubCrest(home.id, home, home.logoUrl ?? home.miniLogoUrl, 'badge') ?? clubCrestImage(home);
  const name = home.name.toUpperCase(), nameLength = neutral ? 0 : Math.min(377, name.length * 15);
  // The ground's name and its partners face the main camera. The rules say whether a partner may go on the wood.
  const arena = neutral ? '' : arenaLettering(home, competition), onWood = partnersOnWood(competition);
  const { centre, corners, apron } = courtPartners(home, competition, neutral, held);
  // Local partners come with the first painted surround. A company with a contract gets its place on any floor.
  const sticks = (spot: 'centre' | 'corners' | 'apron') => design.names || Boolean(held?.[spot]);
  // Clear of the substitutes' box in the NABL and of the coaches' boxes in the college game.
  const [besideTable, wide] = competition === 'NABL' ? [100, 80] : competition === 'college' ? [40, 70] : [70, 84];
  const signs: [partner: typeof centre[number], x: number, y: number, width: number][] = onWood
    ? [...(sticks('centre') ? [[centre[0], 377, 273, 104], [centre[1], 623, 273, 104]] as const : []), ...(sticks('corners') ? [[corners[0], 650, 59, 124], [corners[1], 350, 487, 124]] as const : [])].map(sign => [...sign])
    : sticks('apron') ? [[apron[0], 500 - besideTable, 13, wide], [apron[1], 500 + besideTable, 13, wide], [apron[2], 430, 533, 84], [apron[3], 570, 533, 84]] : [];
  const book = linesFor(competition), lines = paintedLines(book), { box } = lines, ring = lines.circles[0];
  const figure = (key: string | number, x: number, y: number, size: number, turn = 0) => <use key={key} href={'#' + id + 'figure'} transform={placed(x, y, size, turn)}/>;
  // Along the surround the figure runs in from the corners, clear of the scorer's table and the partners in the middle.
  const reach = design.figures === 'two' ? 168 : design.figures === 'all' ? 322 : 232, runs: [x: number, y: number][] = design.figures === 'two' ? [[0, 0], [1000 - reach, 520]] : [[0, 0], [1000 - reach, 0], [0, 520], [1000 - reach, 520]];
  const inlaid = (100 + box.x + box.width) / 2;
  return <g data-floor="" data-court-level={neutral ? undefined : level ?? 1} data-design={courtPartKeys.map(part => design[part]).join(' ')} aria-hidden="true" pointerEvents="none">
    <defs>
      <pattern id={id + 'maple'} patternUnits="userSpaceOnUse" width={boards.wide} height={boards.high} patternTransform={boards.turn && `rotate(${boards.turn})`}>
        <rect width={boards.wide} height={boards.high} fill={colours.boards[3]}/>
        {boards.paths.map((d, i) => <path key={i} d={d} fill={colours.boards[i]}/>)}
        <path d={boards.seams} fill="none" stroke="#5c3416" strokeWidth=".65" opacity=".37"/>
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
      <path id={id + 'figure'} d={courtMotifs[design.motif].path} fillRule="evenodd"/>
      {([['run', .66, 0, 5.2, colours.figure], ['row', .95, -269, -11.4, colours.figure], ['rows', 5.6, 500, 0, colours.stain], ['small', 1.7, 88, 273, colours.stain]] as const).map(([key, size, x, y, fill]) =>
        <pattern key={key} id={id + key} patternUnits="userSpaceOnUse" width="24" height="24" patternTransform={`translate(${x} ${y}) scale(${size})`}>
          <use href={'#' + id + 'figure'} fill={fill}/>
        </pattern>)}
      <linearGradient id={id + 'fade'}><stop stopColor={colours.key}/><stop offset=".45" stopColor={colours.key}/><stop offset="1" stopColor={colours.key} stopOpacity=".3"/></linearGradient>
      <clipPath id={id + 'wood'}><rect x="36" y="26" width="928" height="494"/></clipPath>
      <g id={id + 'end'}>
        {tone !== 'bare' && <path d={lines.inside} fill={tone === 'light' ? '#ffebbf' : tone === 'dark' ? '#5a3012' : colours.key} fillOpacity={tone === 'light' ? .23 : tone === 'dark' ? .26 : .34}/>}
        {figured && <path d={lines.inside} fill={url('small')} opacity=".16"/>}
        {design.key === 'frame' ? <path fillRule="evenodd" fill={colours.key} fillOpacity=".92"
          d={`M${box.x} ${box.y}h${box.width}v${box.height}h${-box.width}ZM${box.x} ${box.y + 13}v${box.height - 26}h${box.width - 13}v${26 - box.height}Z`}/>
          : design.key !== 'bare' && <path d={lines.paint} fill={design.key === 'fade' ? url('fade') : colours.key} fillOpacity=".9"/>}
        {design.key === 'bars' && [1, 3].map(bar => <rect key={bar} x={box.x + bar * box.width / 5} y={box.y} width={box.width / 5} height={box.height} fill={colours.second} fillOpacity=".9"/>)}
        {design.key === 'halves' && <rect x={box.x} y={box.y + box.height / 2} width={box.width} height={box.height / 2} fill={colours.second} fillOpacity=".9"/>}
        {crown && <path d={lines.crown} fill={design.key === 'frame' || design.key === 'bare' ? colours.key : colours.second} fillOpacity=".88"/>}
        {inlay && <g fill={design.key === 'frame' || design.key === 'bare' ? colours.key : colours.rim} opacity={design.key === 'frame' || design.key === 'bare' ? .8 : .5}>{figure('inlay', inlaid, 273, Math.min(96, box.height - 44), -90)}</g>}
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

    {painted ? <rect width="1000" height="546" fill={colours.surround}/> : <><rect width="1000" height="546" fill={url('maple')}/><rect width="1000" height="546" fill={url('grain')}/></>}
    {design.edge === 'slash' && <path d="M0 0H354L348 3.5H0ZM1000 546H646L652 542.5H1000ZM0 546H354L348 542.5H0ZM1000 0H646L652 3.5H1000Z" fill={colours.trim}/>}
    {design.edge === 'double' && <path d="M0 2.2H330M670 2.2H1000M0 543.8H330M670 543.8H1000M0 24H330M670 24H1000M0 522H330M670 522H1000" stroke={colours.trim} strokeWidth="1.6" opacity=".85"/>}
    {design.edge === 'blocks' && <path d={runs.map(([x, y]) => `M${x} ${y}h${reach}v26h${-reach}Z`).join('')} fill={colours.panel}/>}
    {design.figures !== 'none' && <g fill={colours.figure} data-figure={design.motif}>
      {runs.map(([x, y]) => <g key={[x, y].join()} transform={`translate(${x} ${y})`}><rect x={x ? 0 : 5} y="5.2" width={reach - 5} height="15.8" fill={url('run')}/></g>)}
      {design.figures === 'all' && [-90, 90].map(angle => <g key={angle} transform={`translate(${angle < 0 ? 17 : 983} 273) rotate(${angle})`}>
        {[-243, nameLength / 2 + 16].map(x => <rect key={x} x={x} y="-11.4" width={227 - nameLength / 2} height="22.8" fill={url('row')}/>)}</g>)}
    </g>}
    {!neutral && design.names && <g fill={colours.lettering} fontFamily={theme.family} fontWeight={theme.weight}
      fontSize="22" letterSpacing="2" textAnchor="middle">
      {[-90, 90].map(angle => <text key={angle} transform={`translate(${angle < 0 ? 17 : 983} 273) rotate(${angle})`}
        y="7" textLength={nameLength} lengthAdjust="spacingAndGlyphs">{name}</text>)}
    </g>}

    <rect x="36" y="26" width="928" height="494" fill={url('maple')}/>
    <rect x="36" y="26" width="928" height="494" fill={url('grain')}/>
    {design.art !== 'none' && <g fill={colours.stain} opacity=".17" clipPath={url('wood')} data-art={design.art}>
      {design.art === 'sides' && [0, 180].map(turn => <g key={turn} transform={`rotate(${turn} 500 273) translate(0 385.6)`}><rect x="0" y="0" width="1000" height="134.4" fill={url('rows')}/></g>)}
      {design.art === 'sweep' && <g transform="rotate(-27 500 273) translate(0 205.8)"><rect x="-100" width="1200" height="134.4" fill={url('rows')}/><path d="M-100 -16h1200v8H-100ZM-100 142.4h1200v8H-100Z"/></g>}
      {design.art === 'ring' && around(12).map(turn => <g key={turn} transform={`rotate(${turn} 500 273)`}>{figure('', 500, 103, 84)}</g>)}
      {design.art === 'giants' && [0, 180].map(turn => <g key={turn} transform={`rotate(${turn} 500 273)`}>{figure('', 336, 273, 300, -90)}</g>)}
    </g>}
    <use href={'#' + id + 'end'}/>
    <use href={'#' + id + 'end'} transform="translate(1000 0) scale(-1 1)"/>
    {wreath && <g fill={colours.key} opacity=".88">
      {around(16).filter(turn => !onWood || Math.abs(Math.cos(turn * Math.PI / 180)) > .3).map(turn => <g key={turn} transform={`rotate(${turn} 500 273)`}>{figure('', 500, 273 - ring - 17, 23)}</g>)}
    </g>}
    {(centreStyle === 'disc' || centreStyle === 'halves') && <circle cx="500" cy="273" r={ring} fill={colours.surround}/>}
    {centreStyle === 'halves' && <path d={`M500 ${273 - ring}a${ring} ${ring} 0 0 1 0 ${2 * ring}Z`} fill={colours.surround === colours.key ? colours.second : colours.key}/>}
    {centreStyle === 'ring' ? <circle cx="500" cy="273" r={ring - 6} stroke={colours.key} fill="none" strokeWidth="12"/>
      : (centreStyle === 'disc' || centreStyle === 'halves') && <circle cx="500" cy="273" r={ring - 5} stroke={colours.rim} fill="none" strokeWidth="2"/>}
    <path d={lines.halfway} stroke="#fffaf0" strokeWidth="2"/>
    {lines.circles.map(r => <circle key={r} cx="500" cy="273" r={r} fill="none" stroke="#fffbf1" strokeWidth="2"/>)}
    <rect x="36" y="26" width="928" height="494" fill={url('lacquer')}/>
    <rect x="36" y="26" width="928" height="494" fill={url('edges')} stroke="#fffdf3" strokeWidth="3"/>
    {arena && design.names && (book.ticks.some(tick => tick.inside) ? [[356, 76], [644, 484]] : [[350, 66], [650, 494]]).map(([x, y]) => <text key={x} data-arena-name="" x={x} y={y} fontSize="20" letterSpacing="1" textAnchor="middle"
      fontFamily={theme.family} fontWeight={theme.weight} fill={colours.ground} opacity=".9" textLength={Math.min(236, arena.length * 12)} lengthAdjust="spacingAndGlyphs">{arena}</text>)}
    {signs.map(([{ name: partner, artwork }, x, y, width]) => <g key={[x, y].join()} data-partner={partner}>
      {(onWood || !painted || colours.surround !== colours.plate) && <rect x={x - width / 2 - 5} y={y - width / 8 - (onWood ? 3 : 1)} width={width + 10} height={width / 4 + (onWood ? 6 : 2)} rx="3" fill={colours.plate}/>}
      <image href={artwork} x={x - width / 2} y={y - width / 8} width={width} height={width / 4}/>
    </g>)}
    {design.centre !== 'bare' && <image data-crest="" href={mark} x={500 - markSize / 2} y={273 - markSize / 2} width={markSize} height={markSize}
      onError={e => {
        if (!neutral) {
          const fallback = clubCrestImage(home);
          if (e.currentTarget.getAttribute('href') !== fallback) e.currentTarget.setAttribute('href', fallback);
        }
      }}/>}
    <use href={'#' + id + 'basket'}/>
    <use href={'#' + id + 'basket'} transform="translate(1000 0) scale(-1 1)"/>
  </g>;
});
