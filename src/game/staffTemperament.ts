export const reviewStyles = {
  Blunt: {
    strength: 'Names the issue and gets to the point.',
    tradeoff: 'Can single out a player too quickly or leave out the follow-up.',
  },
  Diplomatic: {
    strength: 'Gives criticism without making it personal.',
    tradeoff: 'May leave you guessing which player to speak to.',
  },
  'Solution-first': {
    strength: 'Suggests a concrete, reversible next step.',
    tradeoff: 'Can reach for a fix before a pattern is established.',
  },
  Reserved: {
    strength: 'Avoids turning one match into a verdict.',
    tradeoff: 'May hold back a concern or delay a useful change.',
  },
} as const;

export type ReviewStyle = keyof typeof reviewStyles;

const authored: Record<string, ReviewStyle> = {
  'staff-mara-owen': 'Blunt',
  'staff-jalen-reece': 'Diplomatic',
  'staff-elsie-ward': 'Solution-first',
  'staff-tommy-kaur': 'Reserved',
  'staff-nia-okafor': 'Solution-first',
  'staff-callum-shaw': 'Blunt',
  'staff-farah-ali': 'Diplomatic',
  'staff-izzy-hughes': 'Reserved',
  'staff-asha-singh': 'Blunt',
  'staff-elin-morgan': 'Diplomatic',
  'staff-lucia-costa': 'Reserved',
  'staff-malik-barnes': 'Diplomatic',
  'staff-finn-murray': 'Solution-first',
  'staff-sophie-reed': 'Reserved',
};

export function staffReviewStyle(id: string): ReviewStyle {
  const fixed = Object.hasOwn(authored, id) ? authored[id] : undefined;
  if (fixed) return fixed;
  // Stable across saves and job changes; unrelated to Match Review ratings.
  let hash = 2166136261;
  for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  const styles = Object.keys(reviewStyles) as ReviewStyle[];
  return styles[(hash >>> 0) % styles.length];
}
