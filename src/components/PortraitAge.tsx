import type { ageDetail } from '../game/portraitAge';
import { portraitHair, type Landmarks, type portraitFit } from '../game/portraitFit';

type AgeProps = {
  id: string; fit: ReturnType<typeof portraitFit>; face: Landmarks;
  maturity: ReturnType<typeof ageDetail>; compact: boolean;
};

// Work in hundredths of the eye separation. The same landmarks hold across
// compact and full plates, including the padded generated portraits.
const beard = 'M-107 -63 Q-98 0 -63 4 Q-46 -46 0 -38 Q46 -46 63 4 Q98 0 107 -63 L106 29 Q88 68 0 98 Q-88 68 -106 29Z M-47 0 Q0 -35 47 0 Q0 36 -47 0Z';
const creases = 'M-74 2 Q-84 6 -95 5 Q-84 9 -74 2 M-72 6 Q-85 14 -91 17 Q-79 14 -72 6 M-73 9 Q-56 23 -31 13 Q-56 28 -73 9 M-32 60 Q-52 72 -56 100 Q-55 72 -32 60';

export function PortraitAge({ id, face, fit, maturity, compact }: AgeProps) {
  const { silver, pigment, lines, stubble } = maturity;
  const hair = portraitHair(face);
  const strength = hair.grey ? pigment * .91 : silver * .48;
  const px = fit.height / face.height;
  const unit = face.eyeDistance * px / 100;
  const cx = fit.x + fit.width / 2 + ((face.eyeX ?? face.width / 2) - face.width / 2) * px;
  const eyeY = fit.y + px * (face.eyeY ?? face.chinY - 1.65 * face.eyeDistance);
  const mouthY = fit.y + px * (face.mouthY ?? face.chinY - .77 * face.eyeDistance);
  const jawUnit = (fit.y + px * face.chinY - mouthY) / 88;
  const jawTransform = `translate(${cx} ${mouthY}) scale(${unit} ${jawUnit})`;

  // The last matrix row isolates low-chroma strands inside the hairline
  // and jaw masks. Fair hair shares more colour with skin, so taper the
  // effect from the crown instead. Keep the texture of the original hair.
  const filter = hair.fair
    ? '.46 .85 .09 0 .13  .46 .85 .09 0 .13  .46 .85 .09 0 .15  0 0 0 1 0'
    : hair.grey
    ? '.28 0 0 0 .012  0 .24 0 0 .008  0 0 .22 0 .008  -14 14 0 2.85 0'
    : '.6 1.2 .2 0 .16  .6 1.2 .2 0 .16  .6 1.2 .2 0 .17  -15 15 0 1.6 0';
  return <g data-portrait-layer="age">
    {strength > 0 && <>
      <defs>
        <filter id={`${id}-strand`} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={filter}/>
        </filter>
        <filter id={`${id}-soft`}><feGaussianBlur stdDeviation=".8"/></filter>
        {hair.fair && <linearGradient id={`${id}-crown`} x1="0" x2="0" y1="-140" y2="-83" gradientUnits="userSpaceOnUse">
          <stop stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/>
        </linearGradient>}
        <mask id={`${id}-hair-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="92">
          <g fill="white" filter={`url(#${id}-soft)`}>
            {hair.scalp && <path transform={`translate(${cx} ${eyeY}) scale(${unit})`}
              fill={hair.fair ? `url(#${id}-crown)` : 'white'}
              d="M-160 -230 H160 V0 H91 L79 -47 Q0 -72 -79 -47 L-91 0 H-160Z"/>}
            {hair.beard && <path transform={jawTransform} fillRule="evenodd" d={beard}
              opacity={face.file === 'kai-mercer' ? 1 : hair.grey ? .46 : .77}/>}
          </g>
        </mask>
      </defs>
      <g mask={`url(#${id}-hair-mask)`} opacity={strength}>
        <use href={`#${id}-plate`} filter={`url(#${id}-strand)`}/>
      </g>
    </>}
    {stubble > 0 && <path transform={jawTransform}
      d="M-83 0 Q-60 56 -12 56 L12 56 Q60 56 83 0 Q64 73 0 74 Q-64 73 -83 0" fill="#261a18" opacity={.16 * stubble}/>}
    {!compact && lines > 0 && <g transform={`translate(${cx} ${eyeY}) scale(${unit})`} opacity={.44 * lines}>
      <g id={`${id}-lines`}>
        <path d={creases}/><path d={creases} transform="scale(-1 1)"/>
        <path d="M-43 -41 Q-7 -46 43 -41 Q0 -43 -43 -41 M-35 -50 Q0 -54 38 -50 Q0 -51 -35 -50"/>
      </g>
      <use href={`#${id}-lines`} y="2" fill="#ffdfcc" opacity=".45"/>
    </g>}
  </g>;
}
