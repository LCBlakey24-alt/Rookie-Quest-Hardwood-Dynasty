type Band={low:number;high:number};
/** Confidence is a game knowledge score, not a statistical probability. Never disclose an exact external rating. */
export function combineScoutingBands(bands: Band[], age=0) {
  if(!bands.length)return undefined;
  const low=Math.max(...bands.map(b=>b.low)), high=Math.min(...bands.map(b=>b.high));
  const disagreement=low>high;
  if(disagreement){
    // Every contradictory observation remains possible. A majority of low
    // estimates cannot silently erase a high outlier (or the reverse).
    const a=Math.max(25,Math.min(...bands.map(b=>b.low))-age*3);
    const b=Math.min(99,Math.max(...bands.map(b=>b.high))+age*3);
    return {low:a,high:Math.max(a+1,b),confidence:Math.max(10,Math.min(69,Math.round(85-(b-a))))};
  }
  const midpoint=Math.round((low+high)/2);
  const tightest=Math.min(...bands.map(b=>(b.high-b.low)/2));
  const radius=Math.max(1,Math.ceil(tightest/Math.sqrt(bands.length))+age*3);
  const a=Math.min(98,Math.max(25,midpoint-radius)),b=Math.min(99,midpoint+radius);
  return {low:a,high:Math.max(a+1,b),confidence:Math.max(10,Math.min(98,Math.round(100-2*radius)))};
}

/** A broad public estimate is a prior, not a second scout. Fresh evidence can
 * narrow an overlapping range, but conflicting evidence must not invent a
 * precise intersection. Preserve the scout's existing range in that case. */
export function currentScoutingEstimate(observed:Band[], prior?:Band) {
  const measured=combineScoutingBands(observed);
  if(!measured)return prior?combineScoutingBands([prior]):undefined;
  if(!prior||Math.max(...observed.map(b=>b.low))>Math.min(...observed.map(b=>b.high)))return measured;
  const low=Math.max(measured.low,prior.low),high=Math.min(measured.high,prior.high);
  return high>low?{...measured,low,high}:measured;
}
