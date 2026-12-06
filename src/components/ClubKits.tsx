import { useId } from 'react';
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
  return <div className="club-kits" role="group" aria-label={`${team.name} kits`}>
    {(['home', 'away'] as const).map((side) => {
      const k = clubStrip(team, side);
      const clip = `${id}-${side}`;
      const jersey = 'M12 5 34 0Q50 23 66 0L88 5q-5 26 10 35L93 66l1 17H6l1-17-5-26Q17 31 12 5Z';
      return <figure key={side} data-pattern={k.pattern} data-kit-body={k.body}>
        <svg viewBox="0 0 100 116" width="67" height="78" role="img" aria-label={`${side === 'home' ? 'Home' : 'Away'} kit: ${kitPatterns[k.pattern]}`}>
          <defs><clipPath id={clip}><path d={jersey} /></clipPath></defs>
          <path d={jersey} fill={k.body} stroke={k.trim} strokeWidth="2.5" />
          <path d={kitMotifs[k.pattern]} clipPath={`url(#${clip})`} fill={k.motif} opacity=".49" />
          <path d="M12 7q5 26-9 36M88 7q-5 26 9 36M34 1Q50 25 66 1" stroke={k.trim} strokeWidth="2" fill="none" />
          <text x="50" y="44" fontSize="15" textAnchor="middle" fontFamily="system-ui,sans-serif" fontWeight="900" fill={k.text}
            stroke={k.body} strokeWidth="3" paintOrder="stroke">{team.shortName}</text>
          <path d="M12 88H88L97 114H57L50 106l-7 8H3Z" fill={k.body} stroke={k.trim} strokeWidth="2" />
          <path d="m14 89-8 23m80-23 8 23" stroke={k.motif} strokeWidth="4" />
        </svg>
        <figcaption>{side === 'home' ? 'Home' : 'Away'}</figcaption>
      </figure>;
    })}
  </div>;
}
