import type { CSSProperties } from 'react';
import { venueClasses } from '../game/arenaDevelopment';

const root = import.meta.env.BASE_URL + 'art/venues/';
export const venueImage = (grade: number) => root + 'grade-' + grade + '.webp';

export const roomImage = (grade: number, room: 'office' | 'training' | 'locker') =>
  room === 'office' && grade >= 3 ? root + 'office-executive.webp' :
  root + room + '-' + (grade < 2 ? 0 : grade === 2 ? 1 : 2) + '.webp';

export function venueArt(grade?: number, page?: string): CSSProperties | undefined {
  if (grade === undefined || !Number.isInteger(grade) || !venueClasses[grade]) return;
  const room = page === 'Staff' || page === 'Board & Finance' ? 'office'
    : page === 'Training' || page === 'Development' ? 'training'
    : page === 'Roster' || page === 'Tactics' ? 'locker' : undefined;
  return {
    '--venue-image': 'url("' + venueImage(grade) + '")',
    ...(room && { '--room-image': 'url("' + roomImage(grade, room) + '")' }),
  } as CSSProperties;
}
