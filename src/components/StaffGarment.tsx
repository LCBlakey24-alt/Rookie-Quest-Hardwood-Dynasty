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
// The fitted cut is centred on x=60 in the 120 × 144 portrait. Front rims
// are traced in the original 240 × 300 garment coordinates.
export const staffPortraitFit = 'translate(-57.6 82) scale(.98)';
const frontRims: Record<StaffOutfit, string> = {
  polo: 'M65 0Q90 0 94 16C94 31 108 42 116 43L121 48L128 43C136 40 145 27 146 16Q150 0 175 0',
  pullover: 'M65 0Q89 1 93 16C95 23 106 26 116 26L120 30L126 26Q142 25 147 16Q151 1 175 0',
  vest: 'M65 0Q93 0 99 24Q100 35 110 39Q117 42 120 53Q125 43 131 40Q140 33 141 24Q147 0 175 0',
  blazer: 'M65 0Q90 0 96 16Q98 28 107 34Q113 37 113 44Q116 48 120 64Q125 54 129 47L128 43Q129 38 135 34Q143 25 144 16Q150 0 175 0',
};

// Everything above the front lip can show the wearer's head and neck. The
// original back collar stays on the garment underneath that portrait layer.
export function StaffNeckline({ outfit }: { outfit: StaffOutfit }) {
  return <path transform={staffPortraitFit} d={frontRims[outfit]+' H260V-160H-20V0Z'}/>;
}

export function StaffGarment({ outfit, team }: {
  outfit: StaffOutfit; team?: KitTeam;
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
    </defs>
    <image href={artwork} width="240" height="300" filter={'url(#'+id+'-dye)'}/>
    {shirt && <image href={artwork} width="240" height="300" clipPath={'url(#'+id+'-shirt)'}/>}
    {team && outfit === 'pullover' && <path d="M87 37Q51 61 40 94M152 37Q185 60 200 94"
      fill="none" stroke={trim} strokeWidth="1.2" opacity=".82"/>}
    {team && <g transform={outfit==='blazer' ? 'translate(146 82) scale(.5)' : 'translate(147 78) scale(.65)'}>
      {shirtEmblem(team)}
    </g>}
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
