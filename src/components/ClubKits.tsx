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
        const neckline = view === 'front' ? 'Q50 23 66 0' : 'Q50 10 66 0';
        const jersey = `M12 5 34 0${neckline}L88 5q-5 26 10 35L93 66l1 17H6l1-17-5-26Q17 31 12 5Z`;
        const shorts = 'M12 89H88L98 114H57L50 107l-7 7H2Z';
        return <figure key={side} data-pattern={k.pattern} data-kit-body={k.body}>
          <svg viewBox="-5 -5 110 124" width="94" height="106" role="img" aria-label={`${name} kit: ${kitPatterns[k.pattern]}, ${view} view`}>
            <defs>
              <clipPath id={clip}><path d={jersey} /></clipPath>
              <linearGradient id={`${clip}-shade`} x2="1" y2=".23">
                <stop stopColor="#090d17" stopOpacity=".53"/><stop offset=".27" stopColor="#ffffff" stopOpacity=".15"/>
                <stop offset=".54" stopColor="#ffffff" stopOpacity=".01"/><stop offset="1" stopColor="#080b15" stopOpacity=".45"/>
              </linearGradient>
              <pattern id={`${clip}-fabric`} patternUnits="userSpaceOnUse" width="3" height="3">
                <circle cx="1" cy="1" r=".36" fill="#fff" opacity=".36"/>
              </pattern>
            </defs>
            <path d={jersey} fill={k.body} stroke={k.trim} strokeWidth="1.8"/>
            <g clipPath={`url(#${clip})`}>
              <path d={kitMotifs[k.pattern]} fill={k.motif} opacity=".53"/>
              <path d="M13 34 19 48l-4 35H7l1-17ZM87 34 81 48l4 35h8l-1-17Z" fill={k.motif} opacity=".45"/>
              <path d={jersey} fill={`url(#${clip}-shade)`}/>
              <path d={jersey} fill={`url(#${clip}-fabric)`} opacity=".40"/>
              <path d="M18 46 15 76M82 46l3 30M6 80h88" stroke="#fff" opacity=".30" fill="none" strokeWidth=".7" strokeDasharray="2 1.5"/>
            </g>
            <path d={`M12 7q5 26-9 36M88 7q-5 26 9 36M34 0${neckline}`} stroke={k.trim} strokeWidth="2.3" fill="none" />
            <text x="50" y={view === 'front' ? 42 : 33} className="kit-lettering" fontSize={view === 'front' ? '14' : '12'} textAnchor="middle"
              fill={k.text} stroke={k.body} strokeWidth="3" paintOrder="stroke">{team.shortName}</text>
            <text x="50" y={view === 'front' ? 68 : 67} className="kit-lettering" fontSize={view === 'front' ? '22' : '31'} textAnchor="middle"
              fill={k.text} stroke={k.body} strokeWidth="3" paintOrder="stroke">24</text>
            <path d={shorts} fill={k.body} stroke={k.trim} strokeWidth="1.7" />
            <path d={shorts} fill={`url(#${clip}-shade)`}/>
            <path d="m14 90-8 22m80-22 8 22M12 92h76" stroke={k.motif} strokeWidth="2.8" fill="none"/>
            <path d="M47 94q3 7 3 13M8 111h33m18 0h33" stroke="#fff" opacity=".27" fill="none" strokeDasharray="2 1.5" />
          </svg>
          <figcaption><strong>{name}</strong><span aria-hidden="true" className="kit-swatches">
            {[k.body,k.motif,k.trim].map((color,i) => <i key={i} style={{ backgroundColor: color }}/>)}
          </span></figcaption>
        </figure>;
      })}
    </div>
  </div>;
}
