import type { ReactNode } from 'react';
import type { SpotRatings } from '../game/courtSkills';

export const courtPositions: Record<keyof SpotRatings, [number, number]> = {
  rimLeft: [251, 93], rimCentre: [320, 57], rimRight: [389, 93],
  paintLeftBlock: [220, 112], paintLeftLane: [265, 148], paintCentre: [320, 176], paintRightLane: [375, 148], paintRightBlock: [420, 112],
  midLeftBaseline: [116, 64], midLeftElbow: [226, 225], midCentre: [320, 301], midRightElbow: [414, 225], midRightBaseline: [524, 64],
  threeLeftCorner: [65, 59], threeLeftWing: [114, 269], threeTop: [320, 351], threeRightWing: [526, 269], threeRightCorner: [575, 59],
};

export function CourtDiagram({ children }: { children: ReactNode }) {
  return (
        <svg className="gm-court-diagram" viewBox="0 0 640 410" aria-hidden="true">
          <rect x="26" y="30" width="588" height="356" rx="3" className="gm-court-floor" />
          <rect x="218" y="30" width="204" height="196" className="gm-court-paint" />
          <path d="M85 30 V114 A235 235 0 0 0 555 114 V30 M258 226a62 62 0 0 0 124 0 M286 386a34 34 0 0 1 68 0 M296 59h48" className="gm-court-lines" />
          <circle cx="320" cy="76" r="11" className="gm-court-lines" />
          {children}
        </svg>
  );
}
