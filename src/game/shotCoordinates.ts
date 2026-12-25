import type { CourtSpotId } from './courtSkills';
// Canonical engine shot target in the right-hand court (1000 × 546).
export const shotSpots: Record<CourtSpotId, [number,number]> = {
  rimLeft: [881,232], rimCentre: [863,273], rimRight: [881,314],
  paintLeftBlock: [836,209], paintLeftLane: [787,229], paintCentre: [792,273],
  paintRightLane: [787,317], paintRightBlock: [836,337],
  midLeftBaseline: [868,123], midLeftElbow: [750,191], midCentre: [734,273],
  midRightElbow: [750,355], midRightBaseline: [868,423],
  threeLeftCorner: [870,50], threeLeftWing: [710,127], threeTop: [656,273],
  threeRightWing: [710,419], threeRightCorner: [870,496],
};
export function validRelease(value:unknown):value is [number,number]{return Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&value[0]>=500&&value[0]<=964&&value[1]>=26&&value[1]<=520;}
