import { seededDrawKey } from './competitionRules';

export const ownerPriorities = ['Facilities first', 'Recruitment first', 'Balanced investment', 'Reserves first'] as const;
export type OwnerPriority = (typeof ownerPriorities)[number];
export const ownerPriorityFor = (clubId: string): OwnerPriority => ownerPriorities[seededDrawKey(clubId, 'owner finance preference') % ownerPriorities.length];
