// Match receipts can pre-date recorded ages. Never substitute today's age
// for a missing or damaged one, even if the player is still at this club.
export function portraitAge(value?: number) {
  return value !== undefined && Number.isInteger(value) && value >= 12 && value <= 99 ? value : undefined;
}

function transition(age: number, from: number, to: number) {
  const t = Math.min(1, Math.max(0, (age - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// Shift the onset by a few years per face. Age never changes the underlying
// casting, its appearance seed, or the cache key for the original photograph.
export function ageDetail(age: number, seed: number) {
  const onset = seed % 6;
  return {
    lines: transition(age, 22 + onset, 41 + onset),
    silver: transition(age, 26 + onset, 43 + onset),
    pigment: 1 - transition(age, 26 + onset, 44 + onset),
    stubble: transition(age, 17, 28 + onset),
  };
}
