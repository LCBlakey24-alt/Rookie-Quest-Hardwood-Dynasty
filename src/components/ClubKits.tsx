import { sponsorFor } from '../data/sponsors';
import { resolveClubCrest } from '../game/resolveClubCrest';
import { clubCrestImage } from '../game/clubCrests';
import { clubTypeface } from '../game/clubTheme';
import { useId, useState } from 'react';
import { clubStrip, hasRoundCollar, kitPatterns, kitSides, type KitPattern, type KitTeam } from '../game/clubVisuals';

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
  const source = resolveClubCrest(team.id, team, saved, 'small') ?? clubCrestImage(team, 'small');
  return <image href={source} width="24" height="24" />;
}

const shorts = 'M15 91q35-4 70 0l7 48-2 3q-17 3-32-1l-8-24-8 24q-14 4-32 1l-2-3Z';
const arms = 'M19 8q2 18-10 28m72-28q-2 18 10 28';
const sideInserts = 'M8 34q6 8 13 10l-4 39-8-3 4-29Zm84 0q-6 8-13 10l4 39 8-3-4-29Z';
const shortPiping = 'M19 95q-1 21-9 45m71-45q1 21 9 45';
const upperHem = 'M12 78q38 4 76 0';
const shortHem = 'M9 138q15 4 33 .2m16 0q17 3.8 33-.2';

export function ClubKits({ team, player }: { team: KitTeam; player?: { name: string; number: string } }) {
  const id = useId();
  const [view, setView] = useState<'front' | 'back'>('front');
  const emblem = shirtEmblem(team);
  const sponsor = sponsorFor(team.id);
  const isFront = view === 'front';
  return <div className="club-kit-studio">
    <div className="club-kit-perspective" role="group" aria-label="Kit view">
      {(['front', 'back'] as const).map((face) => <button className="option-button" type="button" key={face}
        aria-pressed={view === face} onClick={() => setView(face)}>{face === 'front' ? 'Front' : 'Back'}</button>)}
    </div>
    <div className="club-kits" role="group" aria-label={`${team.name} kits`}>
      {kitSides.map((side) => {
        const k = clubStrip(team, side);
        const roundNeck = hasRoundCollar(k.pattern);
        const neckline = isFront ? (roundNeck ? 'C38 20 62 20 67 3' : 'Q37 12 42 15l8 5 8-5q6-3 9-12') : 'Q50 11 67 3';
        const collar = `M33 3${neckline}`;
        const jersey = `M19 8 33 3${neckline}L81 8q-2 18 10 28l-4 20 1 24q-38 6-76 0l1-24-4-20Q21 26 19 8Z`;
        const clip = `${id}-${side}`;
        const name = side[0].toUpperCase() + side.slice(1);
        const typeface = clubTypeface(team.id, k.font ? { base: '', font: k.font } : team.brand);
        const letterStyle = { fontFamily: `"${typeface.family}", system-ui, sans-serif`, fontWeight: typeface.weight, letterSpacing: typeface.tracking };
        const backName = player?.name.trim().split(/\s+/).at(-1) ?? team.shortName;
        const word = (isFront ? k.wordmark : backName).toUpperCase();
        const textSize = word.length >= 8 ? 11 : 13;
        return <figure key={side} data-pattern={k.pattern} data-kit-body={k.body}>
          <svg viewBox="-2 -3 104 151" width="130" height="189" role="img" aria-label={`${name} kit: ${kitPatterns[k.pattern]}, ${view} view`}>
            <defs>
              <clipPath id={clip}><path d={jersey}/></clipPath>
              <clipPath id={`${clip}-shorts`}><path d={shorts}/></clipPath>
              <linearGradient id={`${clip}-shade`} x1=".02" y1=".15" x2="1" y2=".29">
                <stop stopColor="#0b1119" stopOpacity=".59"/><stop offset=".14" stopColor="#0b1119" stopOpacity=".13"/>
                <stop offset=".28" stopColor="#fff" stopOpacity=".16"/><stop offset=".42" stopColor="#fff" stopOpacity="0"/>
                <stop offset=".71" stopColor="#fff" stopOpacity=".09"/><stop offset=".88" stopColor="#0a1017" stopOpacity=".24"/>
                <stop offset="1" stopColor="#0a1017" stopOpacity=".54"/>
              </linearGradient>
              <pattern id={`${clip}-mesh`} patternUnits="userSpaceOnUse" width="2.2" height="2.2">
                <path d="m.4.6.65.75m.4-.05.45-.55" stroke="#101622" opacity=".52" fill="none" strokeWidth=".34"/>
                <path d="m.45.35.45.5" stroke="#fff" opacity=".68" strokeWidth=".29"/>
              </pattern>
            </defs>
            <path data-kit-garment="jersey" d={jersey} fill={k.body} stroke={k.trim} strokeWidth="1"/>
            <g clipPath={`url(#${clip})`}>
              <path d={kitMotifs[k.pattern]} fill={k.motif} opacity=".81"/>
              <path d={sideInserts} fill={k.motif}/>
              <path d="M18 11 34 5m32 0 16 6M16 13 32 7m36 0 14 6" stroke={k.trim} fill="none" strokeWidth=".65" opacity=".88"/>
              <path d="m10 35 11 9-4 35m73-44-11 9 4 35" stroke={k.trim} strokeWidth="1.4" fill="none"/>
              <path d="m18 48 5 15-5 14 2-13Zm60 3-5 14 4 12-1-12ZM36 76l-6 7h-4Zm32 2 8 4-5 1Z" fill="#0c1320" opacity=".14"/>
              <path d={jersey} fill={`url(#${clip}-shade)`}/>
              <path d={jersey} fill={`url(#${clip}-mesh)`} opacity=".61"/>
              <g fill="none" strokeWidth=".65">
                <path d={upperHem} stroke="#192332" opacity=".57"/>
                <path d={upperHem} transform="translate(0 1.4)" stroke="#fff" strokeDasharray="1 .95" opacity=".6"/>
              </g>
            </g>
            <g fill="none" strokeLinejoin="round">
              <path d={arms} stroke={k.trim} strokeWidth="3.3"/><path d={collar} stroke={k.trim} strokeWidth="3.6"/>
              <path d={arms} stroke={k.body} strokeWidth=".78"/><path d={collar} stroke={k.body} strokeWidth=".83"/>
            </g>
            {isFront && <svg x="26" y="20" width="8" height="8" viewBox="0 0 46 49" overflow="hidden" aria-hidden="true">
              <rect width="46" height="49" rx="7" fill="#111923" />
              <image href={sponsor.artwork} width="196" height="49" />
            </svg>}
            {isFront && <g transform="translate(65 20) scale(.29)" color={k.text}>{emblem}</g>}
            <text x="50" y={isFront ? 43 : 31} className="kit-lettering kit-wordmark" style={letterStyle}
              fontSize={textSize} textLength={word.length >= 7 ? 62 : undefined} lengthAdjust="spacingAndGlyphs"
              textAnchor="middle" fill={k.text} stroke={k.body} strokeWidth="2" paintOrder="stroke">{word}</text>
            <text x="50" y={isFront ? 69 : 67} className="kit-lettering kit-number" style={letterStyle} fontSize={isFront ? 26 : 35} textAnchor="middle"
              fill={k.number} stroke={k.outline} strokeWidth="2" paintOrder="stroke">{player?.number ?? 24}</text>
            <path data-kit-garment="shorts" d={shorts} fill={k.body} stroke={k.trim} strokeWidth="1"/>
            <g clipPath={`url(#${clip}-shorts)`}>
              <path d="M8 93h12q0 25-8 45l6 4-11 2Zm84 0H80q0 25 8 45l-6 4 11 2Z" fill={k.motif}/>
              <path d={kitMotifs[k.pattern]} transform="translate(0 90) scale(1 .57)" fill={k.motif} opacity=".48"/>
              <path d={shortPiping} fill="none" stroke={k.trim} strokeWidth="1.7"/>
              <path d="M22 98q1 18-5 34l8-15-2-11Zm51 0q-1 10 1 14l5 18-3-23Zm-23 4-4 10 3 14 2-8 4-6Z" fill="#0a1017" opacity=".19"/>
              <path d={shorts} fill={`url(#${clip}-shade)`}/>
              <path d={shorts} fill={`url(#${clip}-mesh)`} opacity=".57"/>
              <path d="M12 90q38-5 76 0l1 7q-39-4-78 0Z" fill={k.motif}/>
              <path d="M13 92q37-4.5 74 0m-74 3q37-4.5 74 0" fill="none" stroke={k.trim} strokeWidth=".7"/>
              <path d="M13 93.5q37-4.5 74 0" fill="none" stroke="#131b25" strokeWidth="3.7" strokeDasharray=".5 1.35" opacity=".43"/>
              <path d={shortHem} stroke={k.trim} strokeWidth=".95" fill="none"/>
              <path d={shortHem} transform="translate(0 1.5)" stroke="#fff" opacity=".53" strokeWidth=".52" strokeDasharray="1 .95" fill="none"/>
            </g>
            {isFront && <g aria-hidden="true" transform="translate(20 72)">
              <rect width="10" height="4.7" rx=".45" fill="#dedacb" stroke="#38382e" strokeWidth=".35"/>
              <path d="M1 1.2h8m-8 1h4m1 0h3m-8 1h6" stroke="#4b504c" strokeWidth=".4"/>
            </g>}
            {isFront && <g transform="translate(68 124) scale(.32)" color={k.text}>{emblem}</g>}
          </svg>
          <figcaption><strong>{name}</strong><span aria-hidden="true" className="kit-swatches">
            {[k.body,k.motif,k.trim].map((color,i) => <i key={i} style={{ backgroundColor: color }}/>)}
          </span></figcaption>
        </figure>;
      })}
    </div>
  </div>;
}
