import { clubTypeface } from '../game/clubTheme';
import { useId, useState } from 'react';
import { clubStrip, kitPatterns, type KitPattern, type KitTeam } from '../game/clubVisuals';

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

export function ClubKits({ team }: { team: KitTeam }) {
  const id = useId();
  const typeface = clubTypeface(team.id, team.brand);
  const letterStyle = { fontFamily: `"${typeface.family}", system-ui, sans-serif`, fontWeight: typeface.weight };
  const [view, setView] = useState<'front' | 'back'>('front');
  return <div className="club-kit-studio">
    <div className="club-kit-perspective" role="group" aria-label="Kit view">
      {(['front', 'back'] as const).map((face) => <button className="option-button" type="button" key={face}
        aria-pressed={view === face} onClick={() => setView(face)}>{face === 'front' ? 'Front' : 'Back'}</button>)}
    </div>
    <div className="club-kits" role="group" aria-label={`${team.name} kits`}>
      {(['home', 'away'] as const).map((side) => {
        const k = clubStrip(team, side);
        const clip = `${id}-${side}`;
        const name = side === 'home' ? 'Home' : 'Away';
        const neckline = view === 'front' ? 'Q50 21 66 1' : 'Q50 10 66 1';
        const jersey = `M12 6 34 1${neckline}L88 6q-5 26 9 36l-4 23 1 16Q50 86 6 81l1-16-4-23Q17 32 12 6Z`;
        const shorts = 'M12 90Q50 87 88 90L96 141Q77 145 58 142L50 115 42 142Q23 145 4 141Z';
        const word = (view === 'front' ? k.wordmark : team.shortName).toUpperCase();
        const textSize = view === 'back' ? 11 : word.length >= 10 ? 10 : word.length >= 8 ? 11 : 13;
        return <figure key={side} data-pattern={k.pattern} data-kit-body={k.body}>
          <svg viewBox="-5 -5 110 154" width="108" height="151" role="img" aria-label={`${name} kit: ${kitPatterns[k.pattern]}, ${view} view`}>
            <defs>
              <clipPath id={clip}><path d={jersey} /></clipPath>
              <clipPath id={`${clip}-shorts`}><path d={shorts} /></clipPath>
              <linearGradient id={`${clip}-shade`} x2="1" y2=".23">
                <stop stopColor="#090d17" stopOpacity=".53"/><stop offset=".27" stopColor="#ffffff" stopOpacity=".15"/>
                <stop offset=".54" stopColor="#ffffff" stopOpacity=".01"/><stop offset="1" stopColor="#080b15" stopOpacity=".45"/>
              </linearGradient>
              <pattern id={`${clip}-fabric`} patternUnits="userSpaceOnUse" width="3" height="3">
                <circle cx="1" cy="1" r=".36" fill="#fff" opacity=".36"/>
              </pattern>
            </defs>
            <path data-kit-garment="jersey" d={jersey} fill={k.body} stroke={k.trim} strokeWidth="1.8"/>
            <g clipPath={`url(#${clip})`}>
              <path d={kitMotifs[k.pattern]} fill={k.motif} opacity=".53"/>
              <path d="M13 34 19 48l-4 35H7l1-17ZM87 34 81 48l4 35h8l-1-17Z" fill={k.motif} opacity=".45"/>
              <path d={jersey} fill={`url(#${clip}-shade)`}/>
              <path d={jersey} fill={`url(#${clip}-fabric)`} opacity=".40"/>
              <path d="M18 46 15 76M82 46l3 30M6 80h88" stroke="#fff" opacity=".30" fill="none" strokeWidth=".7" strokeDasharray="2 1.5"/>
            </g>
            <path d={`M12 7q5 26-9 36M88 7q-5 26 9 36M34 1${neckline}`} stroke={k.trim} strokeWidth="2.3" fill="none" />
            <text x="50" y={view === 'front' ? 41 : 32} className="kit-lettering kit-wordmark" style={letterStyle}
              fontSize={textSize} textLength={word.length >= 8 ? 70 : undefined} lengthAdjust="spacingAndGlyphs"
              textAnchor="middle" fill={k.text} stroke={k.body} strokeWidth="2.5" paintOrder="stroke">{word}</text>
            {k.numberUnderlay && <rect x="28" y={view === 'front' ? 46 : 39} width="44" height={view === 'front' ? 25 : 31} rx="3" fill={k.body}/>}
            <text x="50" y={view === 'front' ? 68 : 67} className="kit-lettering kit-number" style={letterStyle} fontSize={view === 'front' ? '22' : '31'} textAnchor="middle"
              fill={k.number} stroke={k.outline} strokeWidth="2.7" paintOrder="stroke">24</text>
            <path data-kit-garment="shorts" d={shorts} fill={k.body} stroke={k.trim} strokeWidth="1.7" />
            <g clipPath={`url(#${clip}-shorts)`}>
              <path d="M13 89 9 143m78-54 4 54" stroke={k.motif} strokeWidth="8" fill="none"/>
              <path d={shorts} fill={`url(#${clip}-shade)`} />
              <path d="M23 102q-3 16-2 31m56-31q3 16 2 31" stroke="#0c111d" opacity=".25" strokeWidth="1.4" fill="none"/>
              <path d="M7 92q43-4 86 0" stroke={k.trim} strokeWidth="1.6" fill="none"/>
              <path d="M48 95q2 12 2 20M7 137q15 4 36 3m14 0q20 1 36-3" stroke="#fff" opacity=".31" fill="none" strokeDasharray="2 1.5"/>
            </g>
          </svg>
          <figcaption><strong>{name}</strong><span aria-hidden="true" className="kit-swatches">
            {[k.body,k.motif,k.trim].map((color,i) => <i key={i} style={{ backgroundColor: color }}/>)}
          </span></figcaption>
        </figure>;
      })}
    </div>
  </div>;
}
