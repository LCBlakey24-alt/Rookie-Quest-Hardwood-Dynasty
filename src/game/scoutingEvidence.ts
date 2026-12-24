type Band={low:number;high:number};
/** Confidence is a game knowledge score, not a statistical probability. Never disclose an exact external rating. */
export function combineScoutingBands(bands: Band[], age=0) {
  if(!bands.length)return undefined;
  const low=Math.max(...bands.map(b=>b.low)), high=Math.min(...bands.map(b=>b.high));
  const disagreement=low>high;
  const midpoint=disagreement?Math.round(bands.reduce((s,b)=>s+(b.low+b.high)/2,0)/bands.length):Math.round((low+high)/2);
  const tightest=Math.min(...bands.map(b=>(b.high-b.low)/2));
  const radius=Math.max(1,Math.ceil(tightest/Math.sqrt(bands.length))+age*3,disagreement?Math.ceil((Math.max(...bands.map(b=>b.high))-Math.min(...bands.map(b=>b.low)))/2):0);
  const a=Math.min(98,Math.max(25,midpoint-radius)),b=Math.min(99,midpoint+radius);
  return {low:a,high:Math.max(a+1,b),confidence:Math.max(10,Math.min(98,Math.round(100-2*radius-(disagreement?15:0))))};
}
