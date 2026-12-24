import type { Competition } from '../data/competitions';

// Which ball a league plays with. Each is an original design in the style of its real counterpart's: how many panels, what
// they are made of and how they are coloured. Makers' names and marks are not copied, so every ball carries its league's.

export type BallDesign = {
  /** Eight panels in the classic pattern, or twelve with a pale band down each side. */
  panels: 8 | 12;
  hide: string;
  /** The pale panels of a twelve-panel ball. */
  band: string;
  channel: string; ink: string;
  /** 0 is shiny and 1 is matt. Leather shines a little more as it is worn in. */
  matt: number;
  /** How high the pebbles stand. */
  grain: number;
  mark: string; under: string;
};

const twoTone = { panels: 12, hide: '#c45e2a', band: '#e9d3a5', channel: '#17120f', ink: '#1a1410', matt: .6, grain: 1 } as const;
const leather = { panels: 8, hide: '#a4532d', band: '#a4532d', channel: '#120d0a', ink: '#1c100a', matt: .5, grain: .85 } as const;
const composite = { panels: 8, hide: '#c0602b', band: '#c0602b', channel: '#141110', ink: '#17110d', matt: .62, grain: 1.1 } as const;

/** Leagues whose counterparts play with an eight-panel composite ball. Every other league under international rules has the
 *  two-tone ball of international basketball, as Britain, Brazil and Japan do. */
const eightPanel: ReadonlySet<Competition> = new Set<Competition>(['ECL', 'OPS']);

export function ballFor(competition: Competition): BallDesign {
  if (competition === 'college') return { ...composite, hide: '#c86629', mark: 'COLLEGE', under: 'OFFICIAL GAME BALL' };
  return { ...(competition === 'NABL' ? leather : eightPanel.has(competition) ? composite : twoTone), mark: competition, under: 'OFFICIAL GAME BALL' };
}
