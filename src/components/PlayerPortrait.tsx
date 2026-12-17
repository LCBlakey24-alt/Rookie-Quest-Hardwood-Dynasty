import { StaffGarment, StaffNeckline, staffPortraitFit } from './StaffGarment';
import type { StaffOutfit } from '../game/staffOutfits';
import { UniformImage } from './UniformImage';
import { useStudioPortrait } from './useStudioPortrait';
import { rosterBankAppearance } from '../data/worldPortraitBank';
import { memo, useId, useMemo, useState } from 'react';
import type { Player } from '../types/basketball';
import { blend, clubTypeface } from '../game/clubTheme';
import { clubStrip, portraitPlate, portraitRecipe, portraitTexture, type KitSide, type KitTeam } from '../game/clubVisuals';
import { kitMotifs, shirtEmblem } from './ClubKits';

const skin = [
  ['#f2c9ac','#c98971'], ['#eab492','#b97558'], ['#d5a17a','#a4684f'], ['#c4865e','#88513c'],
  ['#b3734d','#7b4533'], ['#a56345','#6d392d'], ['#965737','#613527'], ['#814732','#542b22'],
  ['#693b2b','#47271f'], ['#573224','#3b211b'],
] as const;
const hairColor = ['#171622','#2d2221','#4d3126','#634631','#974d34','#b78a52','#ababa6'];
const iris = ['#442c24','#886343','#516c68','#506779'];
const faceShapes = [
  'M34 47Q36 28 60 28T86 47L86 75Q83 88 71 99Q60 105 49 99Q36 89 33 75Z',
  'M31 47Q34 27 60 27T89 47L87 83Q84 96 73 102H47Q35 97 33 83Z',
  'M35 47Q35 28 60 28T85 47L85 73Q82 86 68 102Q60 106 52 102Q38 88 35 73Z',
  'M30 49Q32 30 60 29Q89 30 90 49L87 80Q80 99 60 100Q39 99 33 80Z',
  'M34 46Q37 24 60 25Q82 24 86 46L84 78Q78 94 67 103Q60 107 53 103Q41 94 36 78Z',
];
const hairStyles = [
  '', // shaved
  'M31 65V45Q34 27 59 25Q79 24 88 39L89 63 84 57 82 44Q66 36 40 46L36 62Z',
  'M28 61V39Q31 24 45 24Q52 15 60 20Q66 15 73 21Q89 22 91 40V61L84 56 81 43 39 44 35 58Z',
  'M30 62q-3-12 0-24 0-5 5-7 0-6 6-5 2-8 9-5 3-7 10-4 7-6 12 0 6-4 10 3 7-1 8 7 4 3 1 13l-2 22-5-6-2-14q-14-7-32-2l-10 5-4 14Z',
  'M28 65V42Q24 27 38 23Q38 15 50 17Q63 9 71 16Q83 11 86 23Q100 24 92 43L89 62 83 53 80 43Q64 44 54 37 39 45 35 63Z',
  'M31 63V42Q34 24 55 23L59 38 41 47 36 62ZM62 38 60 23Q85 22 90 43V65L84 61 81 48Z',
  'M28 65 27 40Q30 19 58 18Q79 16 92 35L91 65 84 58 85 43 76 34Q64 37 49 46L38 44 35 64Z',
  'M30 65Q24 54 26 38Q22 26 33 24Q36 16 48 17Q54 9 64 15Q75 10 81 19Q95 17 97 38L91 66 85 59 83 44Q76 39 67 44Q60 37 51 44L39 43 36 62Z',
  'M28 76V46Q27 25 52 24Q77 21 89 38L93 78 84 82 82 49Q67 46 55 33Q51 45 39 48L37 81Z M67 22Q63 10 77 9Q92 11 86 24Z',
  'M30 65 27 44Q30 24 54 22Q79 19 90 38L92 69 85 77 83 44Q64 32 40 43L37 76Z',
];
// Crown, parting and light follow each saved style's silhouette. Multiple locks
// share a path so a long scouting list can render them without a node per strand.
const hairTexture = [
  // Bare scalp
  { grooves: '', ridges: '' },
  // Close fade
  { grooves: 'M32 50q1-14 13-19m-9 15q6-13 19-17m-11 12q9-9 22-11m-4 8q10-6 19-4',
    ridges: 'M34 42q3-7 9-11m0 6q5-6 13-8m1 5q5-3 11-4m2 4q5-2 9-1' },
  // Brushed high top
  { grooves: 'M27 41q5-15 18-17t20-8m-35 33q5-15 19-18t23-13m-25 22q11-8 23-8t18-8m-16 15q10-4 17-2',
    ridges: 'M30 34q7-12 16-12m-10 15q6-9 16-11t14-7m-16 17q6-5 14-6t15-7m-8 11q6 0 11-4' },
  // Tight coils
  { grooves: 'M30 39q0-7 6-6t7-5q4-5 9-1t9-6q7-4 12 3t10-2m-49 25q1-9 8-7t9-5q5-5 10 0t9-4q6-2 10 3t8-3',
    ridges: 'M31 33q2-6 7-5m4-2q4-7 10-3m6-3q4-6 10-1m4 4q3-4 7-2m-46 20q3-5 7-3m5-3q2-5 7-3m7 1q2-5 7-3m7 3q3-3 6-1' },
  // Loose curls
  { grooves: 'M27 42q6-2 8-9t12-9q5-1 3-9m-17 29q10-1 12-7t12-9q7-3 6-11m-10 23q7 0 10-7t10-6q4 0 5-5m-4 20q4-7 10-8t7-6',
    ridges: 'M31 32q3-7 8-6m0 10q7-1 8-8m-3-4q5-6 10-3m-4 12q6 0 8-8m5 0q2-6 8-6m0 15q2-7 9-6m4 8q3-4 6-4' },
  // Centre part
  { grooves: 'M55 22q0 11-13 16t-9 20m22-30q-2 11-13 15t-7 13m27-34q2 11 16 17t8 18m-22-32q5 9 16 12t9 12',
    ridges: 'M50 25q-1 6-11 11t-8 13m22-16q-3 8-11 11m26-18q4 8 14 12m-15-5q4 8 14 12t5 8' },
  // Side sweep
  { grooves: 'M29 47q7-18 28-20t25-8m-51 34q9-15 24-17t29-11m-41 20q9-4 19-6t21-10m-3 10q7 6 7 15',
    ridges: 'M32 36q10-13 26-14m-20 16q8-8 22-10t18-6m-31 17q6-4 18-6t14-6m4 13q4 4 5 9' },
  // Textured twists
  { grooves: 'M24 41q9 0 12-12t8-11m-11 30q10-3 11-12t8-17m-8 29q8-3 11-15t10-16m-5 28q8-5 11-16t9-14m-6 32q7-6 8-15t7-14m-4 30q5-4 7-13',
    ridges: 'M29 38q5-4 6-10m5 11q3-3 5-10m6 11q5-6 5-13m7 12q5-6 6-13m6 15q5-6 5-12m6 14q3-4 4-9' },
  // Tied knot
  { grooves: 'M31 52q2-18 19-21t20-9m-34 28q4-11 13-14t20-8m-8 4q8 10 19 12t10 14m-27-30q10 10 18 11t10 12m-23-30q3-8 11-10m-4 12q6-2 10-8',
    ridges: 'M34 42q5-9 15-11m1 3q9-3 14-7m-30 27q3-10 7-13m27-10q5 6 14 8m-8-4q8 3 10 7m-13-24q3-4 8-5m-1 9q4-1 6-4' },
  // Long crop
  { grooves: 'M32 67q-4-18 1-28t20-14m-16 39q-4-17 3-26m4 7q2-9 13-13t14-11m-13 14q11-1 18-6m0 1q12 8 11 23t4 21m-8-28q4 10 4 20',
    ridges: 'M32 47q0-12 10-17m-6 32q-2-16 3-23m8-3q4-5 11-7m3 5q8-1 13-5m7 8q5 5 5 12m3 7q0 6 2 12' },
];
const beardStyles = [
  '',
  'M44 79Q54 72 59 77Q65 73 76 79L75 82 60 80 45 82Z',
  'M51 89q4 2 9 2t9-2l-.7 5.5q-1.3 5-8.2 7-6-.8-8.5-5.3Z',
  'M44 79Q54 72 60 77 66 73 76 79L74 82 61 80 45 82ZM52 88H68L72 95 60 103 48 95Z',
  'M35 69 43 85 52 92H68L77 85 85 69 83 86Q74 103 60 105 46 103 37 86Z',
  'M34 67q3 7 6 9l5 8q5-1 8-4l7-1 7 1 8 3 6-9 5-8-1 16q-2 12-14 19l-10 4q-13-2-22-13-5-7-5-15Z',
  'M35 71 42 88 53 98H67L78 88 85 71 83 88 73 100 60 107 47 100 37 87Z',
];
// The same media-day crop is used from the small roster tile to the player dossier.
const backboard = 'M0 0h120v144H0Z';
const shoulders = 'M0 144v-9q3-13 18-20l16-7q10-4 11-14v-6h30v6q1 11 11 14l16 7q15 7 18 20v9Z';
const armBinding = 'M15 116q-2 16-15 28m105-28q2 16 15 28';

// Plates that have already painted. A portrait that remounts with one shows it
// in its first frame instead of fading it in again from a blank head.
const settledPlates = new Set<string>();
function settle(path: string, loaded: boolean) {
  if (!loaded) {
    settledPlates.delete(path);
    return;
  }
  settledPlates.add(path);
  if (settledPlates.size > 600) settledPlates.delete(settledPlates.values().next().value!);
}

// These media-day photographs also belong to a featured player in each of six leagues.
const featuredPhotos: Record<string, number> = {
  'fpl-01-p1': 0, 'gbl-01-p2': 1, 'jpl-01-p1': 2, 'ops-01-p3': 3, 'bpl-01-p1': 4, 'apl-01-p2': 5,
};
const mediaSkin = [
  ['#754e36', '#65422d'], ['#ae8568', '#976f57'], ['#af8566', '#906b53'],
  ['#966a4a', '#845c3f'], ['#7c533a', '#65422c'], ['#b18669', '#9a735a'],
];
const alternateHair: Record<number, string> = {
  2: 'M30 62 27 43 30 23 35 17 78 16 86 21 91 44 88 63 82 51 80 41 42 40 36 49 35 62Z',
  4: 'M30 68Q22 62 28 54Q19 45 26 38Q20 28 31 25Q30 15 42 16Q47 7 58 13Q70 4 78 14Q90 10 91 23Q102 24 96 36Q103 48 94 51L90 67 83 63 81 44Q69 48 59 39Q49 47 37 44L36 65Z',
  7: 'M28 67 27 42Q28 21 51 18Q78 13 90 34L94 56 91 76 86 66 83 44 81 62 77 58 76 40 69 51 66 47 67 34 57 46 52 48 55 34 43 50 40 49 43 39 36 52 33 73Z',
};
export type PortraitSubject = Pick<Player, 'id' | 'name' | 'appearance'>;

type PortraitProps = {
  player: PortraitSubject;
  team?: KitTeam;
  decorative?: boolean;
  compact?: boolean;
  kitSide?: KitSide;
  staffOutfit?: StaffOutfit;
  staffPortraitId?: string;
  staffFace?: number;
  mediaFace?: number;
};

// Unattached players wear a plain training vest until they join a club.
const trainingVest = {
  body: '#394654', trim: '#a7b3be', motif: '#394654', text: '#ffffff',
  pattern: 'pillars', wordmark: '', font: undefined,
} as const;

export const PlayerPortrait = memo(function PlayerPortrait({ player, team, decorative = false, compact = false, kitSide = 'home', mediaFace, staffOutfit, staffPortraitId, staffFace }: PortraitProps) {
  const id = useId();
  const a = portraitRecipe(player);
  const detail = portraitTexture(player);
  const jersey = team ? clubStrip(team, kitSide) : trainingVest;
  const neck = 'c4 21 38 21 42 0';
  const uniform = `M0 144q13-12 15-28l18-8 6-2${neck}l6 2 18 8q2 16 15 28Z`;
  const knitCollar = 'M39 106' + neck;
  const typeface = clubTypeface(team?.id ?? '', jersey.font ? { base: '', font: jersey.font } : team?.brand);
  const photo = mediaFace ?? (player.appearance ? undefined : featuredPhotos[player.id]);
  // National rosters number their players in the original lineup. Casting from the
  // permanent ID keeps the same face when a player changes clubs or kit.
  const staffPlate = staffFace === undefined ? undefined : import.meta.env.BASE_URL + 'art/staff-portraits/' + staffFace + '.webp';
  const stockPlate = staffPlate ?? portraitPlate(player, compact);
  const appearance = useMemo(() => {
    if (player.appearance?.version === 2 || photo !== undefined || stockPlate) return player.appearance;
    const face = rosterBankAppearance(player.id);
    // Legacy illustrated players keep their individual seed for photographic facial detail.
    return face && player.appearance ? { ...face, detailSeed: player.appearance.seed } : face;
  }, [player.id, player.appearance, photo, stockPlate]);
  const studio = useStudioPortrait(appearance, compact);
  const photoPath = photo === undefined ? undefined : `${import.meta.env.BASE_URL}art/portraits/rookies/${compact ? 'compact/' : ''}${photo + 1}.webp`;
  const plate = photoPath ?? studio?.url ?? stockPlate;
  const hairShape = (a.brow % 2 === 0 && alternateHair[a.hair]) || hairStyles[a.hair];
  const [resolvedPlate, setResolvedPlate] = useState<{ path: string; loaded: boolean }>();
  const resolved = plate && resolvedPlate?.path === plate ? resolvedPlate.loaded : undefined;
  const loaded = resolved ?? (plate && (studio?.decoded || settledPlates.has(plate)) ? true : undefined);
  const [light, shade] = (photo === undefined ? studio?.skin : mediaSkin[photo]) ?? skin[a.skin];
  const shadow = blend(shade, '#251b22', .28);
  const reflected = blend(shade, '#aebec5', .35);
  const keyLight = blend(light, '#ffe8c8', .25);
  const hair = hairColor[a.hairColor];
  const hairRoot = blend(hair, '#242028', .48);
  const headScale = [1, 1.045, .96, 1.06, .975][a.face];
  const earSize = [1, .89, 1.06, .95, 1.12][a.face] + (detail.ear - 1.5) * .035;
  const eyeOpen = [2.65, 2.05, 3, 2.45][a.eyes];
  const browArch = [1.6, 3.1, 2.3, 1, 2.7][a.brow];
  const eyeOffset = (a.brow - 2) * .24 + (detail.eyeSpacing - 2) * .53;
  const noseLength = 1 + (detail.noseLength - 2) * .045;
  const lipFullness = 1 + (detail.lipFullness - 2) * .12;
  const noseWidth = 3.9 + a.nose * .63;
  const mouthWidth = [9.6, 11.7, 10.3, 12.2][a.mouth];
  const lip = blend(light, '#923e40', .46);
  return <svg viewBox="0 0 120 144" className="player-portrait" role={decorative ? undefined : 'img'}
    aria-hidden={decorative || undefined} aria-label={decorative ? undefined : `Portrait of ${player.name}`}
    data-portrait-kind={photoPath ? 'media-day' : studio?.kind} data-portrait-key={studio?.key}
    data-staff-portrait={staffPortraitId}
    data-face-recipe={Object.values(a).join('-')} data-face-detail={Object.values(detail).join('-')} data-kit-body={jersey.body}>
    <defs>
      <linearGradient id={`${id}-studio`} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#475d6e"/><stop offset=".46" stopColor="#2b3c4d"/><stop offset="1" stopColor="#101925"/>
      </linearGradient>
      <radialGradient id={`${id}-skin`} cx=".36" cy=".34" r=".73" fx=".29" fy=".27">
        <stop stopColor={keyLight}/><stop offset=".35" stopColor={light}/><stop offset=".76" stopColor={shade}/><stop offset="1" stopColor={shadow}/>
      </radialGradient>
      <radialGradient id={`${id}-cheek`} fx=".42" fy=".43">
        <stop stopColor={keyLight} stopOpacity=".55"/><stop offset="1" stopColor={keyLight} stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={`${id}-neck`} x1=".12" y1=".8" x2=".85" y2=".13">
        <stop stopColor={light}/><stop offset=".35" stopColor={shade}/><stop offset=".69" stopColor={shadow}/><stop offset="1" stopColor={reflected}/>
      </linearGradient>
      <linearGradient id={`${id}-hair`} x1=".14" y1="0" x2=".85" y2="1">
        <stop stopColor={blend(hair, '#adc1c2', .25)}/><stop offset=".38" stopColor={hair}/><stop offset="1" stopColor={blend(hair,'#100e15',.56)}/>
      </linearGradient>
      <linearGradient id={`${id}-beard`} x1=".22" y1=".08" x2=".85" y2=".89">
        <stop stopColor={blend(hair,shade,.48)}/><stop offset=".49" stopColor={blend(hairRoot,hair,.25)}/><stop offset="1" stopColor={hairRoot}/>
      </linearGradient>
      <pattern id={`${id}-whiskers`} width="3.35" height="2.85" patternUnits="userSpaceOnUse">
        <path d="m.3.4.36.95m1.34-.05.2.64" stroke={keyLight} strokeWidth=".46" strokeLinecap="round" opacity=".29"/>
        <path d="m1.35.17.24.6" stroke={hairRoot} strokeWidth=".58" strokeLinecap="round" opacity=".65"/>
      </pattern>
      <linearGradient id={`${id}-cloth`} x2="1" y2=".25">
        <stop stopColor="#0a0d17" stopOpacity=".65"/><stop offset=".2" stopColor="#fff" stopOpacity=".23"/>
        <stop offset=".55" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#080b13" stopOpacity=".47"/>
      </linearGradient>
      <clipPath id={`${id}-head`}><path d={faceShapes[a.face]}/></clipPath>
      <clipPath id={`${id}-hairline`}><path d={hairShape || 'M0 0Z'}/></clipPath>
      {staffOutfit && <clipPath id={`${id}-collar`}><StaffNeckline outfit={staffOutfit}/></clipPath>}
      <clipPath id={`${id}-jersey`}><path d={uniform}/></clipPath>
    </defs>
    <path d={backboard} fill={`url(#${id}-studio)`}/>
    <path d="M0 0h76L0 87Z" fill="#e2ece2" opacity=".05"/>
    <path d="M120 0v144H31l78-79Z" fill="#0e1723" opacity=".21"/>
    {staffOutfit && <g transform={staffPortraitFit}><StaffGarment outfit={staffOutfit} team={team}/></g>}
    <g clipPath={staffOutfit ? `url(#${id}-collar)` : undefined}>
    <path d={staffOutfit ? 'M42 94h36l4 48H38Z' : shoulders} fill={`url(#${id}-neck)`}/>
    {(!studio || studio.failed || loaded === false) && !loaded && <g data-portrait-layer="illustration">
      <path d="M45 96q13 12 30 2l2 6q-13 5-15 15-16-6-17-23Z" fill={shadow} opacity=".62"/>
      <path d="M17 118q12-5 22-10 4 7 12 13-18-6-29 4Z" fill={keyLight} opacity=".42"/>
      <g transform={`translate(${60*(1-headScale)} -1) scale(${headScale} 1)`}>
        <g transform={`translate(0 ${70*(1-earSize)}) scale(1 ${earSize})`}>
          <path d="M35 62q-8-5-8 2-1 7 3 13 3 5 8 2m47-17q9-4 8 3 1 8-4 14-3 3-6 0" fill={shade}/>
          <path d="M29 65q4-4 6 6-5-4-3 4m59-10q-4-3-6 7 5-5 3 4" fill="none" stroke={shadow} strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M28.5 65q.4-3 3.6-2m57 .4q2.6-1.3 3.2 2" fill="none" stroke={reflected} strokeWidth="1.4" strokeLinecap="round"/>
        </g>
        <path d={faceShapes[a.face]} fill={`url(#${id}-skin)`}/>
        <g clipPath={`url(#${id}-head)`}>
          <path d="M31 54q6-13 11-17-4 15 0 20l-4 11 2 10 9 12 9 8 8 6-14 2-22-13Z" fill={shadow} opacity=".16"/>
          <path d="M86 43q3 8-4 14l-6 3 5 7-6 7 2 10-6 11-9 10 24-5 7-34Z" fill={shadow} opacity=".17"/>
          <path d="M84 52q4 15-1 31-3 8-12 14 7-8 9-15Z" fill={reflected} opacity=".36"/>
          <g fill={`url(#${id}-cheek)`}>
            <ellipse cx="46" cy="72" rx={8 + detail.cheek * .65} ry="6"/>
            <ellipse cx="74" cy="72" rx="8.5" ry="5" opacity=".72"/>
            <ellipse cx="53" cy="45" rx="12" ry="8" opacity=".55"/>
            <ellipse cx="59" cy="96" rx="7" ry="3.5" opacity=".55"/>
          </g>
          <path d={`M38 77q7 2 ${13+detail.cheek} 15l-10-6Zm44-2-9 11-4 8 11-10Z`} fill={shadow} opacity=".11"/>
          <path d="M42 72q5-1 10 1m17 0q4-2 9-2" fill="none" stroke={keyLight} opacity=".35" strokeWidth=".82" strokeLinecap="round"/>
          <path d="M47 79q-3.5 3.7-4 8m30-9q4 3.4 4 8.3" stroke={shade} strokeWidth=".88" opacity=".54" fill="none" strokeLinecap="round"/>
          <path d="M43 91q7 8 14 9m7 .2q6-1 11-6" stroke={keyLight} strokeWidth=".9" opacity=".28" fill="none"/>
          {detail.freckles && <g fill="#632d26" opacity=".56">
            {[[43,72],[45,75],[48,71],[51,73],[54,72],[57,71],[61,72],[65,71],[70,71],[74,73],[76,75],[79,72]].map(([x,y],i) =>
              <circle key={x} cx={x} cy={y} r={i%3===0 ? '.66' : '.45'}/>)}
          </g>}
          {detail.likeness === 0 && <circle cx="73.5" cy="79" r=".95" fill="#482b28" opacity=".68"/>}
          {detail.likeness === 1 && <path d="m42 70 3 6" stroke="#efbdb4" opacity=".62" strokeWidth=".95" strokeLinecap="round"/>}
        </g>
        {hairShape && <path d={hairShape} fill={`url(#${id}-hair)`}/>}
        {a.hair > 0 && <g clipPath={`url(#${id}-hairline)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={hairTexture[a.hair].grooves} stroke={blend(hair, '#0c1016', .47)} strokeWidth="1.85" opacity=".55"/>
          <path d={hairTexture[a.hair].ridges} stroke={blend(hair, '#c5cbd2', .42)} strokeWidth="1.1" opacity=".54"/>
          <path d={`M32 55q9-12 18-14t16 ${-detail.hairline}q13 0 23 11`} stroke={hairRoot} opacity=".34" strokeWidth="1.8"/>
        </g>}
        {a.hair === 0 && detail.stubble && <path d="M34 52q0-23 25-25 23 0 27 19l-2 6-4-10-6-4-29 4-8 10Z" fill={hair} opacity=".18"/>}
        {[false, true].map(right => {
          const x = right ? 72.5 + eyeOffset : 47.5 - eyeOffset;
          const eye = `M-6.3 .3Q-1 ${-eyeOpen*1.67} 6.1 0Q1 ${eyeOpen*1.25} -6.3 .3Z`;
          const eyeId = `${id}-eye-${right ? 'r' : 'l'}`;
          return <g key={eyeId} transform={`translate(${x} 63.5) scale(${right ? -1 : 1} 1)`}>
            <clipPath id={eyeId}><path d={eye}/></clipPath>
            <path d="M-8-4Q-2-9 7-5l-1 6Q0-3-7 2Z" fill={shadow} opacity=".28"/>
            <path d={`M-8.1 -4.7Q-6.2 ${-6.6-browArch} -1.9 ${-6.9-browArch}q3.7.4 8.4 2.95L6 -3.6Q1.4 ${-4.65-browArch} -2.3 ${-4.6-browArch}q-2.9 0-5.8 2.4Z`} fill={hairRoot} opacity=".88"/>
            <path d="m-5.7-5.9 2.6-.9m1.2-.35 1.8.1m1.1.2 1.8.6" stroke={hair} strokeOpacity=".59" strokeWidth=".66" fill="none" strokeLinecap="round"/>
            <g clipPath={`url(#${eyeId})`}>
              <path d={eye} fill={blend(light, '#d9d8d3', .67)}/>
              <circle cy="-.3" r="2.42" fill={iris[a.iris]}/>
              <circle cy="-.3" r="1.28" fill="#1a1720"/>
              <circle cx={right ? '.7' : '-.7'} cy="-.85" r=".63" fill="#fff"/>
            </g>
            <path d={`M-6.3 .3Q-1 ${-eyeOpen*1.67} 6.1 0`} stroke={shadow} strokeWidth="1.14" fill="none" strokeLinecap="round"/>
            <path d="M-6.5 3.2q4.6 2.5 8.6 1" stroke={shadow} strokeOpacity=".45" strokeWidth=".7" fill="none"/>
          </g>;
        })}
        <g transform={`translate(0 ${60 * (1 - noseLength)}) scale(1 ${noseLength})`}>
          <path d={`M59 60q-.3 9 ${-noseWidth} 14 1.5 5 7.4 4.2l3.8-2.2-4.7-2.3Z`} fill={shade} opacity=".53"/>
          <path d={`M59.4 63q-.4 7 ${-noseWidth+.8} 11.6l3.3 1.4 3.5-1`} fill="none" stroke={keyLight} strokeWidth="1.3" strokeOpacity=".65" strokeLinecap="round"/>
          <path d={`M${58.4-noseWidth} 76q1.3-2.1 3.2.1m${noseWidth+.3}-.1q1.7-1.9 3.1-.3`} fill="none" stroke={shadow} strokeWidth="1.45" strokeLinecap="round"/>
        </g>
        <path d="M58 79.5q-.3 2.7-1.4 3.5m5.2-3.4q.1 2 1.2 3" fill="none" stroke={shade} strokeWidth=".82" strokeLinecap="round" opacity=".62"/>
        {beardStyles[a.beard] && <g>
          <path d={beardStyles[a.beard]} fill={`url(#${id}-beard)`} opacity={a.beard===4 ? '.65' : '.91'}/>
          <path d={beardStyles[a.beard]} fill={`url(#${id}-whiskers)`}/>
        </g>}
        {detail.stubble && a.beard < 4 && <path d="M37 79q2 13 13 20 13 10 27-4l6-12-10 9-11 6-11-3Z" fill={hair} opacity=".14"/>}
        <g transform={`translate(60 86.5) scale(${mouthWidth/10} ${lipFullness})`}>
          <path d={`M-10 -.2Q-5 ${-2-a.mouth*.45} -2 -2.4L0-1.6l2-1q3.8 1.1 8 2.4Q1 2.1-10-.2Z`} fill={blend(lip, shadow, .38)}/>
          <path d="M-9.8 0Q.2 1.8 9.8 0 6 4.4.3 4.1-5 3.9-9.8 0Z" fill={lip}/>
          <path d="M-9.6.1q5 .9 9.4.6Q5.4 1.4 9.6 0" fill="none" stroke={shadow} strokeWidth="1.1" strokeLinecap="round"/>
          <path d="M-3.3 2.9q2.9 1 5.7-.1" fill="none" stroke={keyLight} strokeOpacity=".5" strokeWidth=".85"/>
        </g>
        <path d="M54 94q6 2 12-.4" fill="none" stroke={shadow} strokeWidth="1.2" opacity=".4"/>
      </g>
    </g>}
    {studio && !studio.failed && loaded === undefined && <path aria-hidden="true"
      d="M32 64Q29 26 59 25Q91 25 88 59L86 78Q80 99 61 103Q39 100 34 80Z" fill="#334554"/>}
    {plate && loaded !== false && <image key={plate} id={staffOutfit ? `${id}-plate` : undefined} href={plate} x={studio || photoPath || staffPlate ? 5 : 18} y={staffPlate ? 5 : 7} width={studio || photoPath || staffPlate ? 110 : 84} height={staffPlate ? 113 : 119}
      preserveAspectRatio={staffPlate ? 'none' : studio || photoPath ? 'xMidYMax meet' : 'xMidYMid meet'} opacity={loaded ? 1 : 0}
      onLoad={() => { settle(plate, true); setResolvedPlate({ path: plate, loaded: true }); }}
      onError={() => { settle(plate, false); setResolvedPlate({ path: plate, loaded: false }); }} />}
    {/* Extend just the lower neck texture to fill open collars without stretching the face. */}
    {staffOutfit && plate && loaded && <svg x="0" y={staffPlate ? 112 : 114} width="120" height={staffPlate ? 32 : 30}
      viewBox={staffPlate ? '0 112 120 3' : '0 114 120 11'} preserveAspectRatio="none" overflow="hidden">
      <use href={`#${id}-plate`}/>
    </svg>}
    </g>
    {!staffOutfit && <><path d={uniform} fill={jersey.body}/>
    <g clipPath={`url(#${id}-jersey)`}>
      <path d={kitMotifs[jersey.pattern]} fill={jersey.motif} opacity=".8" transform="translate(0 105) scale(1.2 .65)"/>
      <path d={uniform} fill={`url(#${id}-cloth)`}/>
      {team && <svg x="0" y="106" width="120" height="39" viewBox="44 91 192 104" preserveAspectRatio="none">
        <UniformImage team={team} side={kitSide} small />
      </svg>}
      <path d="m26 113 7 31m61-31-7 31" stroke="#121722" strokeWidth="1.6" opacity=".28"/>
      {team && !compact && <g aria-hidden="true" data-layer="crest" transform="translate(81 116) scale(.42)">{shirtEmblem(team)}</g>}
      <path d="m27 112 5-2m-4.4 3.6 5-2" fill="none" stroke={jersey.trim} strokeWidth=".72"/>
      {jersey.wordmark && <text x="60" y="140" textAnchor="middle" fill={jersey.text} stroke={jersey.body} strokeWidth="1.5" paintOrder="stroke"
        fontSize="10.6" fontWeight={typeface.weight} letterSpacing={typeface.tracking} fontFamily={`"${typeface.family}", system-ui, sans-serif`}
        textLength={jersey.wordmark.length > 8 ? 58 : undefined} lengthAdjust="spacingAndGlyphs">{jersey.wordmark.toUpperCase()}</text>}
    </g>
    <g fill="none">
      <path d={armBinding} stroke={jersey.trim} strokeWidth="2.8"/><path d={knitCollar} stroke={jersey.trim} strokeWidth="3.1"/>
      <path d={knitCollar} stroke={jersey.body} strokeWidth=".7"/>
    </g></>}
  </svg>;
});


export function PlayerPortraitName({ player, team, position = false }: { player: PortraitSubject & Pick<Player, 'position'>; team?: PortraitProps['team']; position?: boolean }) {
  return <span className="scouting-player-name">
    <PlayerPortrait player={player} team={team} compact decorative />
    <strong>{player.name}{position && ` · ${player.position}`}</strong>
  </span>;
}
