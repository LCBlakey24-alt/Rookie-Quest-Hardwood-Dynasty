import { seedShootingRatings } from '../game/playerSkills';
import type { Player } from '../types/basketball';

const stock: Player[] = [
  { id: 'fa-1', name: 'Malik Harper', age: 29, position: 'PG', role: 'Rotation', archetype: 'Floor General', overall: 73, potential: 74, morale: 68, form: 70 },
  { id: 'fa-2', name: 'Drew Callahan', age: 31, position: 'SG', role: 'Rotation', archetype: 'Sharpshooter', overall: 72, potential: 72, morale: 66, form: 69 },
  { id: 'fa-3', name: 'Tariq Bell', age: 24, position: 'SF', role: 'Prospect', archetype: 'Two-Way Wing', overall: 67, potential: 79, morale: 74, form: 68 },
  { id: 'fa-4', name: 'Oskar Lind', age: 27, position: 'PF', role: 'Depth', archetype: 'Stretch Big', overall: 69, potential: 72, morale: 70, form: 67 },
  { id: 'fa-5', name: 'Benji Price', age: 34, position: 'C', role: 'Depth', archetype: 'Veteran Leader', overall: 68, potential: 68, morale: 76, form: 65 },
  { id: 'fa-6', name: 'Eli Mensah', age: 21, position: 'PG', role: 'Prospect', archetype: 'Raw Prospect', overall: 62, potential: 82, morale: 78, form: 66 },
  { id: 'fa-7', name: 'Carter Flynn', age: 26, position: 'SG', role: 'Depth', archetype: 'Sixth Man', overall: 68, potential: 73, morale: 70, form: 70 },
  { id: 'fa-8', name: 'Nate Wallace', age: 28, position: 'C', role: 'Rotation', archetype: 'Rim Protector', overall: 71, potential: 72, morale: 69, form: 68 },
  { id: 'fa-9', name: 'Sami El-Amin', age: 23, position: 'PF', role: 'Prospect', archetype: 'Glass Cleaner', overall: 65, potential: 78, morale: 75, form: 67 },
  { id: 'fa-10', name: 'Josh Kenyon', age: 30, position: 'SF', role: 'Depth', archetype: 'Lockdown Defender', overall: 66, potential: 66, morale: 72, form: 66 },
];

export const freeAgents = stock.map(seedShootingRatings);
