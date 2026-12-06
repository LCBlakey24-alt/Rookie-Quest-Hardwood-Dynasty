import { departmentMembers, type StaffDepartment } from './staffDepartment';
import { staffReviewStyle, type ReviewStyle } from './staffTemperament';
import { staffRatings } from './staffRatings';
import type { StaffMember } from './staffManagement';
import type { SimulatedGameResult } from './simulateGame';

export type PostgameLead = {
  id: string;
  name: string;
  analysis: number;
  planning: number;
  communication: number;
  temperament?: ReviewStyle;
  review?: number; // Older snapshots predate match-review judgement.
};

export const REPORT_SKILL_CUTOFF = { analysis: 72, planning: 75, communication: 75 } as const;

export function reportStaffSnapshot(staff: StaffMember): PostgameLead & { review: number; temperament: ReviewStyle } {
  const ratings = staffRatings(staff);
  const review = Math.round(.4 * ratings.analytics + .35 * ratings.evaluation + .25 * ratings.tacticalKnowledge);
  return { id: staff.id, name: staff.name, analysis: ratings.analytics, planning: ratings.tacticalKnowledge,
    communication: ratings.communication, review, temperament: staffReviewStyle(staff.id) };
}

export function normaliseReportLead(department: StaffDepartment | undefined, id: unknown) {
  if (id === null) return null; // User chose the box score only.
  return typeof id === 'string' && departmentMembers(department).some((member) => member.id === id)
    ? id : undefined;
}

export function resolveReportLead(department: StaffDepartment | undefined, id?: string | null): PostgameLead | null {
  const selected = normaliseReportLead(department, id);
  if (!selected) return null;
  const staff = departmentMembers(department).find((member) => member.id === selected);
  return staff ? reportStaffSnapshot(staff) : null;
}

export function describeReportSkills(staff: PostgameLead) {
  const capabilities = [
    ...(staff.analysis >= REPORT_SKILL_CUTOFF.analysis ? ['statistical interpretation and shot quality'] : []),
    ...(staff.planning >= REPORT_SKILL_CUTOFF.planning ? ['tactical advice'] : []),
    ...(staff.communication >= REPORT_SKILL_CUTOFF.communication ? ['clear follow-up checks'] : []),
  ];
  return capabilities.length ? capabilities.join(' · ') : 'Basic notes';
}

export function savedMatchReviewers(game: SimulatedGameResult) {
  const recurring = game.staffReviewRules === 1 && game.postgameLead
    ? [{ staff: game.postgameLead, source: 'Assigned' as const }] : [];
  return [...recurring, ...(game.requestedPostgameReviews ?? [])
    .filter((staff) => !recurring.some((entry) => entry.staff.id === staff.id))
    .map((staff) => ({ staff, source: 'Requested' as const }))];
}

export function requestMatchReview(game: SimulatedGameResult, teamId: string, department: StaffDepartment | undefined, staffIds: string[]) {
  if (game.homeTeamId !== teamId && game.awayTeamId !== teamId) return game;
  const reviewed = new Set(savedMatchReviewers(game).map(({ staff }) => staff.id));
  const requested = new Set(staffIds);
  const added = departmentMembers(department).filter(({ id }) => requested.has(id) && !reviewed.has(id)).map(reportStaffSnapshot);
  return added.length ? { ...game, requestedPostgameReviews: [...(game.requestedPostgameReviews ?? []), ...added] } : game;
}
