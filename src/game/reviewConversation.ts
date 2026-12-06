import type { buildStaffMatchNotes } from './matchAnalysis';
import type { ReviewStyle } from './staffTemperament';

type Notes = ReturnType<typeof buildStaffMatchNotes>;

export function presentStaffReview(notes: Notes, style: ReviewStyle | undefined, recordedEvidence: boolean) {
  if (!notes.lead || !style || !recordedEvidence) return notes;
  switch (style) {
    case 'Blunt':
      return { ...notes, followUp: null,
        personalRead: notes.suspectedPlayer ? `I’d start with ${notes.suspectedPlayer}’s shot selection.` : notes.personalRead };
    case 'Diplomatic':
      return { ...notes,
        personalRead: notes.suspectedPlayer ? 'I’d talk through our shot choices as a group before singling anyone out.' : notes.personalRead };
    case 'Solution-first':
      if (notes.adjustment?.link) return notes;
      return {
        ...notes,
        adjustment: notes.suspectedPlayer ? {
          title: 'Run a short trial with another creator',
          reason: 'That’s my first read, but I wouldn’t make a permanent change off one match.',
          test: 'Try another handler for a short spell and compare the shot locations and turnovers.',
          link: true,
        } : {
          title: 'Pick one thing to test next game',
          reason: 'I’d run a small trial rather than wait for a clear pattern.',
          test: 'Keep the rotation steady, switch one set, and compare target attempts and turnovers on the next report.',
          link: true,
        },
      };
    case 'Reserved':
      if (notes.suspectedPlayer || notes.adjustment?.kind === 'watch' || !notes.adjustment) {
        return { ...notes, personalRead: 'I’d watch another game before flagging a player or asking you to change the plan.',
          adjustment: null, followUp: null };
      }
      return notes;
  }
}
