import { getStockMark } from '../data/teamLogos';
import { clubCrestImage, clubCrestPrefix } from '../game/clubCrests';
import { createPlaceholderCrest } from '../game/clubIdentity';
import { clubTypeface } from '../game/clubTheme';
import { useId, useState } from 'react';
import type { Player } from '../types/basketball';
import { clubStrip, kitPatterns, kitSides, type KitPattern, type KitTeam } from '../game/clubVisuals';

export const kitMotifs: Record<KitPattern, string> = {
  breakwater: 'M-8 31 3 16l110 64-14 17Z',
  crown: 'M0 36H100V55H0Z',
  pillars: 'M16 8H27V100H16ZM73 8H84V100H73Z',
  flare: 'M0 18 50 55 100 18V31L50 70 0 31Z',
  rivets: 'M0 9 12 9 36 100H25ZM88 9H100L75 100H64Z',
  herald: 'M50 0H100V100H50Z',
  bolt: 'M63 -10 33 46H55L33 100 74 36H54L78-10Z',
  outlaw: 'M19 4H22V100H19ZM34 4H37V100H34ZM49 4H52V100H49ZM64 4H67V100H64ZM79 4H82V100H79Z',
  fox: 'M0 1H100V31L50 42 0 31Z',
  tide: 'M0 53C31 25 57 76 100 46V65C69 85 32 49 0 71Z',
  dragon: 'M-8 73 105 14V29L-8 89ZM-8 94 105 35V43L-8 101Z',
  glacier: 'M39 3H61V100H39Z',
};

// Place the club's simplified mark as a sewn patch. A custom upload keeps its own colours.
function shirtEmblem(team: KitTeam) {
  const saved = team.miniLogoUrl ?? team.logoUrl;
  if (saved) {
    const generated = saved.startsWith(clubCrestPrefix) ||
      saved === createPlaceholderCrest(team.shortName, team.primaryColor, team.secondaryColor);
    return <image href={generated ? clubCrestImage(team, 'small') : saved} width="24" height="24"/>;
  }
  const mark = getStockMark(team.id);
  return mark ? <path d={mark.path} fill="currentColor" fillRule="evenodd"/> :
    <image href={clubCrestImage(team, 'small')} width="24" height="24"/>;
}

const shorts = 'M15 91q35-4 70 0l7 48-2 3q-17 3-32-1l-8-24-8 24q-14 4-32 1l-2-3Z';
const arms = 'M19 8q2 18-10 28m72-28q-2 18 10 28';
const sideInserts = 'M8 34q6 8 13 10l-4 39-8-3 4-29Zm84 0q-6 8-13 10l4 39 8-3-4-29Z';
const shortPiping = 'M19 95q-1 21-9 45m71-45q1 21 9 45';
const upperHem = 'M12 78q38 4 76 0';
// Stock Bristol's new cut puts the diagonal accent in side/hem panels, not under the type.
const bristolShorts = 'M15 91Q50 86 85 91L91 138Q80 143 59 143L50 116 41 143Q20 143 9 138Z';
const bristolPanels = 'M7 35 19 29Q15 51 19 69L23 83 12 86ZM93 35 81 29Q85 49 79 62L67 82 88 86Z';
const bristolSash = 'M50 85 89 66 90 71 62 85Z';
const bristolShortPanel = 'M78 93 85 90 92 140 78 143Q82 119 75 103Z';
const bristolShortAccent = 'M78 120 90 112 91 117 78 126Z';
const bristolArms = 'M21 8Q23 25 11 38M79 8Q77 25 89 38';
const shortHem = 'M9 138q15 4 33 .2m16 0q17 3.8 33-.2';

type PreviewTeam = KitTeam & { roster?: readonly Pick<Player, 'id' | 'name'>[] };

export function ClubKits({ team }: { team: PreviewTeam }) {
  const id = useId();
  const [view, setView] = useState<'front' | 'back'>('front');
  const [playerId, setPlayerId] = useState('');
  const stockBristol = team.id === 'bristol-breakers' && team.name === 'Bristol Breakers' && !team.kit && !team.brand?.font;
  const previewRoster = team.roster?.filter(player => player.name.trim()) ?? [];
  const chosenPlayer = previewRoster.find(player => player.id === playerId) ?? previewRoster[0];
  const surname = chosenPlayer?.name.trim().split(/\s+/u).at(-1)?.toUpperCase() || 'MERCER';
  const emblem = shirtEmblem(team);
  const isFront = view === 'front';
  const neckline = isFront ? 'Q37 12 42 15l8 4 8-4q6-3 9-12' : 'Q50 11 67 3';
  const collar = `M33 3${neckline}`;
  const classicJersey = `M19 8 33 3${neckline}L81 8q-2 18 10 28l-4 20 1 24q-38 6-76 0l1-24-4-20Q21 26 19 8Z`;
  return <div className="club-kit-studio">
    <div className="club-kit-perspective" role="group" aria-label="Kit view">
      {(['front', 'back'] as const).map((face) => <button className="option-button" type="button" key={face}
        aria-pressed={view === face} onClick={() => setView(face)}>{face === 'front' ? 'Front' : 'Back'}</button>)}
      {stockBristol && !isFront && previewRoster.length > 0 && <label className="kit-player-picker">
        <span>Preview surname</span>
        <select value={chosenPlayer?.id ?? ''} onChange={event => setPlayerId(event.target.value)}>
          {previewRoster.map(player => <option value={player.id} key={player.id}>{player.name}</option>)}
        </select>
      </label>}
    </div>
    <div className="club-kits" role="group" aria-label={`${team.name} kits`}>
      {kitSides.map((side) => {
        const k = clubStrip(team, side);
        // Do not override edited kits, the alternate, or any other club's visual identity.
        const tailored = stockBristol && side !== 'alternate';
        const newNeck = isFront ? 'Q41 12 50 17Q59 12 65 3' : 'Q50 10 65 3';
        const jersey = tailored ? `M21 8 35 3${newNeck}L79 8Q77 26 89 38L85 61 87 81Q50 87 13 81L15 61 11 38Q23 26 21 8Z` : classicJersey;
        const legShape = tailored ? bristolShorts : shorts;
        const collarLine = tailored ? `M35 3${newNeck}` : collar;
        const armLine = tailored ? bristolArms : arms;
        const clip = `${id}-${side}`;
        const name = side[0].toUpperCase() + side.slice(1);
        const typeface = clubTypeface(team.id, k.font ? { base: '', font: k.font } : team.brand);
        const letterStyle = { fontFamily: `"${typeface.family}", system-ui, sans-serif`, fontWeight: typeface.weight, letterSpacing: typeface.tracking };
        const word = (isFront ? k.wordmark : team.shortName).toUpperCase();
        const letters = Array.from(surname).length;
        const backNameSize = Math.min(11, 96 / letters);
        const textSize = tailored ? 12.5 : word.length >= 8 ? 11 : 13;
        const nameStyle = tailored ? { fontFamily: '"Bristol Kit Serati", sans-serif', fontWeight: 400, fontStyle: 'italic' } : letterStyle;
        const numberStyle = tailored ? { fontFamily: '"Bristol Kit Fulbo", sans-serif', fontWeight: 400, letterSpacing: '.015em' } : letterStyle;
        const numberFill = tailored && side === 'home' ? '#fff0d5' : k.number;
        const numberOutline = tailored ? '#111827' : k.outline;
        return <figure key={side} data-pattern={k.pattern} data-kit-body={k.body} data-tailored-kit={tailored ? "bristol" : undefined}>
          <svg viewBox="-2 -3 104 151" width="130" height="189" role="img" aria-label={`${name} kit: ${tailored ? "Breakwater side panels" : kitPatterns[k.pattern]}, ${view} view${tailored && !isFront ? `, ${surname}` : ""}`}>
            <defs>
              {tailored && !isFront && <path id={`${clip}-surname`} d="M20 31Q50 20 80 31"/>}
              <clipPath id={clip}><path d={jersey}/></clipPath>
              <clipPath id={`${clip}-shorts`}><path d={legShape}/></clipPath>
              <linearGradient id={`${clip}-shade`} x1=".02" y1=".15" x2="1" y2=".29">
                <stop stopColor="#0b1119" stopOpacity={tailored ? ".29" : ".59"}/><stop offset=".14" stopColor="#0b1119" stopOpacity=".13"/>
                <stop offset=".28" stopColor="#fff" stopOpacity={tailored ? ".08" : ".16"}/><stop offset=".42" stopColor="#fff" stopOpacity="0"/>
                <stop offset=".71" stopColor="#fff" stopOpacity=".09"/><stop offset=".88" stopColor="#0a1017" stopOpacity=".24"/>
                <stop offset="1" stopColor="#0a1017" stopOpacity={tailored ? ".27" : ".54"}/>
              </linearGradient>
              <pattern id={`${clip}-mesh`} patternUnits="userSpaceOnUse" width="2.2" height="2.2">
                <path d="m.4.6.65.75m.4-.05.45-.55" stroke="#101622" opacity=".52" fill="none" strokeWidth=".34"/>
                <path d="m.45.35.45.5" stroke="#fff" opacity=".68" strokeWidth=".29"/>
              </pattern>
            </defs>
            <path data-kit-garment="jersey" d={jersey} fill={k.body} stroke={k.trim} strokeWidth="1"/>
            <g clipPath={`url(#${clip})`}>
              {tailored
                ? <g data-kit-accent="side-hem"><path d={bristolPanels} fill={k.motif}/><path d={bristolSash} fill={k.trim} opacity=".8"/></g>
                : <path d={kitMotifs[k.pattern]} fill={k.motif} opacity=".81"/>}
              {!tailored && <path d={sideInserts} fill={k.motif}/>}
              <path d={tailored ? "M15 40Q20 52 17 76M85 43Q78 64 70 78" : "m10 35 11 9-4 35m73-44-11 9 4 35"} stroke={k.trim} strokeWidth={tailored ? ".65" : "1.4"} fill="none" opacity={tailored ? ".69" : "1"}/>
              <path d="m18 48 5 15-5 14 2-13Zm60 3-5 14 4 12-1-12ZM36 76l-6 7h-4Zm32 2 8 4-5 1Z" fill="#0c1320" opacity=".14"/>
              <path d={jersey} fill={`url(#${clip}-shade)`}/>
              <path d={jersey} fill={`url(#${clip}-mesh)`} opacity={tailored ? ".12" : ".61"}/>
              <g fill="none" strokeWidth=".65">
                <path d={upperHem} stroke="#192332" opacity=".57"/>
                <path d={upperHem} transform="translate(0 1.4)" stroke="#fff" strokeDasharray="1 .95" opacity=".6"/>
              </g>
            </g>
            <g fill="none" strokeLinejoin="round">
              <path d={armLine} stroke={k.trim} strokeWidth={tailored ? "2.0" : "3.3"}/><path d={collarLine} stroke={k.trim} strokeWidth={tailored ? "2.2" : "3.6"}/>
              <path d={armLine} stroke={k.body} strokeWidth=".78"/><path d={collarLine} stroke={k.body} strokeWidth=".83"/>
            </g>
            {isFront && <g data-kit-crest="chest" transform={tailored ? "translate(66 17) scale(.29)" : "translate(65 20) scale(.29)"} color={k.text}>{emblem}</g>}
            {tailored && !isFront
              ? <text className="kit-lettering kit-wordmark" fontSize={backNameSize} style={nameStyle}
                  textAnchor="middle" fill={k.text} data-kit-surname>
                  <textPath href={`#${clip}-surname`} startOffset="50%">{surname}</textPath>
                </text>
              : <text x="50" y={tailored ? 39 : (isFront ? 43 : 31)} className="kit-lettering kit-wordmark" style={nameStyle}
              fontSize={textSize} textLength={word.length >= 7 ? (tailored ? 55 : 62) : undefined} lengthAdjust="spacingAndGlyphs"
              textAnchor="middle" fill={k.text} stroke={k.body} strokeWidth={tailored ? ".7" : "2"} paintOrder="stroke">{word}</text>}
            <text x="50" y={tailored ? 73 : isFront ? 69 : 67} className="kit-lettering kit-number" style={numberStyle} fontSize={tailored ? (isFront ? 30 : 37) : (isFront ? 26 : 35)} textAnchor="middle"
              fill={numberFill} stroke={numberOutline} strokeWidth={tailored ? "1.6" : "2"} paintOrder="stroke">24</text>
            <path data-kit-garment="shorts" d={legShape} fill={k.body} stroke={k.trim} strokeWidth="1"/>
            <g clipPath={`url(#${clip}-shorts)`}>
              {tailored ? <g data-kit-short-panel>
                <path d={bristolShortPanel} fill={k.motif}/><path d={bristolShortAccent} fill={k.trim} opacity=".8"/>
                <path d="M77 97Q82 116 78 140" stroke={k.trim} strokeWidth=".65" fill="none" opacity=".7"/>
              </g> : <path d="M8 93h12q0 25-8 45l6 4-11 2Zm84 0H80q0 25 8 45l-6 4 11 2Z" fill={k.motif}/>}
              {!tailored && <path d={shortPiping} fill="none" stroke={k.trim} strokeWidth="1.7"/>}
              <path d="M22 98q1 18-5 34l8-15-2-11Zm51 0q-1 10 1 14l5 18-3-23Zm-23 4-4 10 3 14 2-8 4-6Z" fill="#0a1017" opacity=".19"/>
              <path d={legShape} fill={`url(#${clip}-shade)`}/>
              <path d={legShape} fill={`url(#${clip}-mesh)`} opacity={tailored ? ".16" : ".57"}/>
              <path d="M12 90q38-5 76 0l1 7q-39-4-78 0Z" fill={k.motif}/>
              <path d="M13 92q37-4.5 74 0m-74 3q37-4.5 74 0" fill="none" stroke={k.trim} strokeWidth=".7"/>
              <path d="M13 93.5q37-4.5 74 0" fill="none" stroke="#131b25" strokeWidth={tailored ? "1" : "3.7"} strokeDasharray=".5 1.35" opacity=".43"/>
              <path d={shortHem} stroke={k.trim} strokeWidth=".95" fill="none"/>
              <path d={shortHem} transform="translate(0 1.5)" stroke="#fff" opacity=".53" strokeWidth=".52" strokeDasharray="1 .95" fill="none"/>
            </g>
            {isFront && (tailored ? <g data-kit-woven-patch>
              <rect x="23" y="122" width="9" height="9" rx="1.3" fill={k.body} stroke={k.text} strokeWidth=".32" opacity=".9"/>
              <rect x="23.6" y="122.6" width="7.8" height="7.8" rx="1" fill="none" stroke={k.text} strokeWidth=".3" strokeDasharray=".6 .5" opacity=".6"/>
              <g transform="translate(24.6 123.6) scale(.24)" color={k.text}>{emblem}</g>
            </g> : <g transform="translate(68 124) scale(.32)" color={k.text}>{emblem}</g>)}
          </svg>
          <figcaption><strong>{name}</strong><span aria-hidden="true" className="kit-swatches">
            {[k.body,k.motif,k.trim].map((color,i) => <i key={i} style={{ backgroundColor: color }}/>)}
          </span></figcaption>
        </figure>;
      })}
    </div>
  </div>;
}
