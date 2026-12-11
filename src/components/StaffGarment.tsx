import { useId } from 'react';
import type { KitTeam } from '../game/clubVisuals';
import { staffFabric, staffOutfits, type StaffOutfit } from '../game/staffOutfits';
import { shirtEmblem } from './ClubKits';

// Print the club dye into the grayscale master. Keep the brightest fabric and
// hardware highlights so a black shell still reads as cloth at portrait size.
function dyeChannel(hex: string, offset: number) {
  const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return [value*.10, value*.52, value, value+(1-value)*.24, value+(1-value)*.83].join(' ');
}

// Registered to the 240 × 300 catalogue frame. The woven shirt remains
// undyed under a scout's vest or an executive's jacket.
const shirtPanels: Partial<Record<StaffOutfit, string>> = {
  blazer: 'M97 11Q119 4 142 12L144 45Q140 80 120 145Q103 107 98 55Z',
  vest: 'M0 0H47Q46 80 52 147Q52 222 45 279H0Z M193 0H240V280H198Q190 209 190 150Z M101 23Q119 15 140 23L143 52L136 62L146 269Q167 273 192 259L191 300H43L44 263Q63 271 93 273L103 60L99 49Z',
};
const neckOpenings: Record<StaffOutfit, string> = {
  polo: 'M97 0H142V17Q140 32 120 46Q104 40 97 19Z',
  pullover: 'M96 0H143V18Q121 36 97 19Z',
  vest: 'M101 0H139V27Q134 39 119 49Q106 40 101 27Z',
  blazer: 'M99 0H142V20Q135 39 121 54Q107 41 99 21Z',
};

export function StaffGarment({ outfit, team, worn = false }: {
  outfit: StaffOutfit; team?: KitTeam; worn?: boolean;
}) {
  const id = useId();
  const {shell, trim} = staffFabric(outfit, team);
  const artwork = import.meta.env.BASE_URL+'art/staff-outfits/'+outfit+'.webp';
  const shirt = shirtPanels[outfit];
  return <g data-staff-outfit={outfit} data-staff-club={team?.id} data-shell={shell}>
    <defs>
      <filter id={id+'-dye'} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
        <feComponentTransfer>
          <feFuncR type="table" tableValues={dyeChannel(shell,1)}/>
          <feFuncG type="table" tableValues={dyeChannel(shell,3)}/>
          <feFuncB type="table" tableValues={dyeChannel(shell,5)}/>
        </feComponentTransfer>
      </filter>
      {shirt && <clipPath id={id+'-shirt'}><path d={shirt}/></clipPath>}
      {worn && <clipPath id={id+'-neck'}><path clipRule="evenodd" d={'M0 0H240V300H0Z '+neckOpenings[outfit]}/></clipPath>}
    </defs>
    <g clipPath={worn ? 'url(#'+id+'-neck)' : undefined}>
      <image href={artwork} width="240" height="300" filter={'url(#'+id+'-dye)'}/>
      {shirt && <image href={artwork} width="240" height="300" clipPath={'url(#'+id+'-shirt)'}/>}
      {team && outfit === 'pullover' && <path d="M87 37Q51 61 40 94M152 37Q185 60 200 94"
        fill="none" stroke={trim} strokeWidth="1.2" opacity=".82"/>}
      {team && <g transform={outfit==='blazer' ? 'translate(146 82) scale(.5)' : 'translate(147 78) scale(.65)'}>
        {shirtEmblem(team)}
      </g>}
    </g>
  </g>;
}

export function StaffOutfitCollection({team}: {team:KitTeam}) {
  return <details className="panel staff-outfit-collection">
    <summary>Staff outfits</summary>
    <div className="staff-outfit-grid">
      {(Object.keys(staffOutfits) as StaffOutfit[]).map(outfit => <figure key={outfit}>
        <svg viewBox="0 0 240 300" role="img" aria-label={team.name+' '+staffOutfits[outfit]}>
          <StaffGarment team={team} outfit={outfit}/>
        </svg>
        <figcaption>{staffOutfits[outfit]}</figcaption>
      </figure>)}
    </div>
  </details>;
}
