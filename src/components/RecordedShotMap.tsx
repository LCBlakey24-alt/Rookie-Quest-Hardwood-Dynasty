import type { ReactNode } from 'react';
import { paintedLines, linesFor } from '../game/courtLines';
import type { Competition } from '../data/competitions';
/** Same geometry and coordinate system as the actual match renderer, right basket rotated to top. */
export function RecordedShotMap({children,competition}:{children:ReactNode;competition:Competition}){
 const l=paintedLines(linesFor(competition));
 return <svg className="gm-court-diagram" viewBox="0 0 546 500" aria-label="Recorded shot coordinates" role="img">
 <g transform="translate(0 1000) rotate(-90)"><rect x="500" y="26" width="464" height="494" rx="3" className="gm-court-floor"/>
 <g transform="translate(1000 546) rotate(180)"><path d={l.paint} className="gm-court-paint"/><path d={`${l.arc} ${l.lane} ${l.small} ${l.marks} ${l.halfway}`} className="gm-court-lines"/><circle cx="88" cy="273" r="7.5" className="gm-court-lines"/></g>{children}</g></svg>;
}
