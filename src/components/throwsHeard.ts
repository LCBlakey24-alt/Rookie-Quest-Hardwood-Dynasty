// Which free throws of the play now on court have already been heard, so that the end of the play does not sound them again.
let play = -1, count = 0;

export function noteThrow(index: number) {
  if (play !== index) { play = index; count = 0; }
  count++;
}

export const throwsHeard = (index: number) => play === index ? count : 0;
