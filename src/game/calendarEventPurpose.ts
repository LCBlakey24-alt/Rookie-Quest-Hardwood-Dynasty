/** Display metadata only: simulation, fixture identity, standings and dates do not derive from this annotation. */
export type FixturePurposeKind = 'league' | 'cup' | 'playoff';
export type CalendarPurposeKind = FixturePurposeKind | 'training' | 'holiday' | 'admin' | 'draft' | 'unknown';
export type CalendarPurpose = { kind: CalendarPurposeKind; label: string };
/** A producer may annotate one fixture with several explicit competitive purposes. */
export type FixtureCalendarPurposeV1 = { version: 1; purposes: readonly { kind: FixturePurposeKind; label?: string }[] };
export const calendarPurposeLegend: Record<CalendarPurposeKind, { mark: string; name: string; label: string }> = {
  league: { mark: 'L', name: 'League', label: 'Regular league' },
  cup: { mark: 'C', name: 'Cup', label: 'Cup' },
  playoff: { mark: 'P', name: 'Playoffs', label: 'Playoffs' },
  training: { mark: 'T', name: 'Training', label: 'Training and recovery' },
  holiday: { mark: 'H', name: 'Holiday', label: 'Local observance' },
  admin: { mark: 'A', name: 'Admin', label: 'Club administration' },
  draft: { mark: 'D', name: 'Draft', label: 'Draft' },
  unknown: { mark: '?', name: 'Unconfirmed', label: 'Purpose unconfirmed' },
};

export function fixtureCalendarPurposes(fixture: { calendarPurpose?: unknown }, fallback?: 'league' | 'playoff'): CalendarPurpose[] {
  const raw = fixture.calendarPurpose;
  const unknown: CalendarPurpose[] = [{kind:'unknown', label:calendarPurposeLegend.unknown.label}];
  if (raw === undefined) return fallback ? [{kind:fallback, label:calendarPurposeLegend[fallback].label}] : unknown;
  if (!raw || typeof raw !== 'object') return unknown;
  const data = raw as Partial<FixtureCalendarPurposeV1>;
  if (data.version !== 1 || !Array.isArray(data.purposes) || !data.purposes.length || data.purposes.length > 6
      || data.purposes.some(item => !item || !['league','cup','playoff'].includes(item.kind) ||
        (item.label !== undefined && (typeof item.label !== 'string' || item.label.trim().length < 1 || item.label.length > 100)))) return unknown;
  const unique = new Map<string, CalendarPurpose>();
  for (const p of data.purposes) {
    const kind = p.kind as FixturePurposeKind;
    const label = p.label?.trim() || calendarPurposeLegend[kind].label;
    unique.set(kind + ':' + label, {kind,label});
  }
  return [...unique.values()];
}
export function calendarPurposeKinds(purposes: readonly CalendarPurpose[]) {
  return [...new Set(purposes.map(purpose => purpose.kind))];
}
