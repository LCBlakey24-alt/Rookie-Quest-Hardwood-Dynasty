import { useId, type CSSProperties } from 'react';
import type { clubStrip } from '../game/clubVisuals';
import type { Gesture, Reaction } from '../game/courtBroadcast';
import type { Side } from '../game/courtMotion';

type Kit = ReturnType<typeof clubStrip>;
const skin = ['#995336','#edb689','#b9704d','#79452e','#df9260','#c98665'];
const cuts = [
  'M-6-9Q-8-19 0-19Q8-19 6-9L4-15H-4Z',
  'M-6-9Q-11-17-7-19Q-6-23 0-22Q8-23 8-17L6-9L4-14H-4Z',
  'M-6-9L-6-17Q2-22 7-16L6-9L4-14Q-2-16-5-13Z',
];
type Pose = Gesture | 'rest' | 'clap';
type Angles = [number, number];
// Angles at the shoulder and elbow, measured from straight down. Mirroring
// the same two-segment arm keeps limb lengths constant through a gesture.
const poses: Record<Pose,[Angles,Angles]> = {
  rest:   [[12,-33],[12,-33]],
  clap:   [[23,-142],[23,-142]],
  salute: [[22,-38],[98,113]],
  pump:   [[34,-102],[136,63]],
  point:  [[12,-42],[160,11]],
  flex:   [[79,89],[79,89]],
  spread: [[104,5],[104,5]],
  double: [[148,14],[148,14]],
};

function Arm({ angles, kit }: { angles:Angles; kit:Kit }) {
  return <g transform="translate(9 0)">
    <g className="court-arm" style={{transform:'rotate('+(-angles[0])+'deg)'}}>
      <path d="M0 0v11" stroke={kit.body} strokeWidth="7.5"/>
      <path d="M0 3v4" stroke={kit.trim} strokeWidth="7.5" strokeLinecap="butt"/>
      <g transform="translate(0 11)">
        <g className="court-elbow" style={{transform:'rotate('+(-angles[1])+'deg)'}}>
          <path d="M0 0v10" stroke={kit.body} strokeWidth="6"/>
          <path d="M0 8v2" stroke={kit.trim} strokeWidth="6"/>
          <circle cy="12" r="3.1" fill="currentColor"/>
        </g>
      </g>
    </g>
  </g>;
}

// Illustrations of the two benches. The tape records the five on court,
// never the number or identities of people in seats behind the hoardings.
function Figure({ kit, pose, mirror, delay = 0, seat }: {
  kit:Kit; pose:Pose; mirror?:boolean; delay?:number; seat?:number;
}) {
  const [left,right] = poses[pose];
  return <g color={seat === undefined ? '#ffd99d' : skin[seat%skin.length]} transform={mirror ? 'scale(-1 1)' : undefined} strokeLinecap="round">
    <g className="court-figure" data-pose={pose} style={{'--rise':delay+'ms'} as CSSProperties}>
      <path fill={kit.body} d="M-12 3Q-13-4-4-4H4Q13-4 12 3L9 24H-9Z"/>
      <path d="M-8 0Q0 11 8 0M-8 5L-7 18M8 5L7 18" stroke={kit.trim} fill="none" strokeWidth="2"/>
      <path fill="currentColor" d="M-4-8H4V-2L0 1L-4-2Z"/>
      <ellipse cy="-11" rx="6.4" ry="7.7" fill="currentColor"/>
      <path d="M-6-13Q-6-2 2-4L4-6L0-6L-3-9L-4-13Z" fill="#180c0a" opacity=".32"/>
      <path d={cuts[(seat ?? 0)%cuts.length]} fill="#151010"/>
      <g transform="scale(-1 1)"><Arm angles={left} kit={kit}/></g>
      <Arm angles={right} kit={kit}/>
    </g>
  </g>;
}

const bench: Pose[] = ['pump','clap','double','clap','point','clap'];
export function CourtBenches({ colours, reaction, title, play, event }: {
  colours: Record<Side,Kit>; reaction:Reaction; title:string; event:string; play?:number;
}) {
  const id = useId();
  return <svg viewBox="0 0 1000 64" className="court-benches" aria-hidden="true">
    <defs>
      <pattern id={id+'seats'} width="35" height="23" patternUnits="userSpaceOnUse">
        <rect x="1" width="33" height="20" rx="4" fill="#1d3245"/>
        <rect x="1" width="33" height="2" rx="1" fill="#466075"/>
      </pattern>
      <linearGradient id={id+'lights'} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#030a11" stopOpacity=".97"/><stop offset=".7" stopColor="#030a11" stopOpacity=".25"/>
      </linearGradient>
    </defs>
    <rect width="1000" height="64" fill={'url(#'+id+'seats)'}/>
    <rect width="1000" height="64" fill={'url(#'+id+'lights)'}/>
    {(['home','away'] as const).map(side => {
      const active = reaction?.side === side;
      const kit = colours[side];
      const offset = side === 'away' ? 3 : 0;
      return <g key={side} data-bench={side} data-response={!active ? 'rest' : reaction.big ? 'rise' : 'clap'}>
        {bench.map((pose,i) => {
          const raised = active && reaction.big && pose !== 'clap';
          const height = (raised ? 32 : 43) + (i+offset)%4;
          return <g key={i} transform={'translate('+((side === 'home' ? 62 : 648) + i*58)+' '+height+')'}>
            <Figure kit={kit} seat={i+offset} pose={!active ? 'rest' : raised ? pose : 'clap'} delay={i*22} mirror={side==='away'}/>
          </g>;
        })}
        <g transform={side === 'away' ? 'translate(1000 0) scale(-1 1)' : undefined}>
          <path d="M0 55H381L388 64H0Z" fill={kit.body}/>
          <path d="M0 59H372" stroke={kit.trim} strokeWidth="2"/>
        </g>
      </g>;
    })}
    <path d="M368 15H632L612 64H388Z" fill="#060e17" stroke="#3e5568" strokeWidth="2"/>
    <g fill="#ffcf8e" textAnchor="middle" fontFamily="Barlow Condensed, sans-serif" fontWeight="800" fontSize="26">
      <text x="422" y="49">{title}</text>
      <text x="568" y="49">{reaction?.label ?? event}</text>
    </g>
    {reaction?.star ? <g key={play} data-celebration={reaction.star.gesture}
      transform="translate(500 37) scale(1.2)">
      <Figure kit={colours[reaction.side]} pose={reaction.star.gesture} mirror={reaction.star.mirror}/>
      <text y="14" textAnchor="middle" fontSize="12" fontWeight="800" fill={colours[reaction.side].text}>
        {title}
      </text>
    </g> : <path d="M484 31L477 47M500 31L493 47M516 31L509 47" stroke="#69829a" strokeWidth="5"/>}
  </svg>;
}
