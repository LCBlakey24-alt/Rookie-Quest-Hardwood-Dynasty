import { rosterBankAppearance } from '../data/worldPortraitBank';
import { isStudioAppearance, studioRecipe } from '../game/careerPortraits';
import { clubStrip, hash, portraitPlate, portraitRecipe, type KitSide } from '../game/clubVisuals';
import { brightness } from '../game/clubTheme';
import { castIndex, featuredPhotos, playerLandmarks } from '../game/portraitFit';
import { detailedSkills, handSkills } from '../game/courtSkills';
import type { Hand } from '../game/courtMoves';
import { physicalProfile } from '../game/physicalProfile';
import { playerSkills } from '../game/playerSkills';
import type { Player, Team } from '../types/basketball';
import type { Beard, HairCut, Look } from './body';
import type { Measured } from './physique';

// The hair and beard in each base photograph, so a player on the 3D court matches the portrait beside it.
const cuts: Record<string, HairCut> = { x: 'bald', z: 'buzz', s: 'short', c: 'crop', u: 'curls', a: 'afro', l: 'long', o: 'locs', r: 'braids', n: 'bun' };
const beards: Record<string, Beard> = { '-': 'none', i: 'light', m: 'moustache', f: 'full' };
const heads = `z-1b1513 c-b5501f c-15131a uf2a1a12 r-17110f xf15100d u-17110f c-c09a62 ui14100e lf2b1d15 c-1c1410 xf120e0c zf17110f sma4532a l-111015 c-2a1c14
 o-14100e u-1f1511 xf1c1411 l-b98a55 z-121013 sf77777a ai3a2417 a-140f0d uf1a120e ufb07a3c c-c79a58 cm1a1310 sfc79a5a ni8a4322 s-1d1512 o-131011
 u-c58f45 c-2a1b13 xf8d8782 z-14100e cm9c4420 um17110f zib9b4ac s-a58a63 ci3a251a r-14100e n-c19a55 cf8c857c ni14100e uf17110f
 ui14100e z-8a4a2c l-14121a cf17110f rf17110f um1f1611`.split(/\s+/);
const drawnSkin = ['#e6b895', '#dba57f', '#c99169', '#b57850', '#a4663f', '#965837', '#88502f', '#75412b', '#613626', '#51301f'];
const drawnHair = ['#171622', '#2d2221', '#4d3126', '#634631', '#974d34', '#b78a52', '#ababa6'];
const drawnCuts: HairCut[] = ['buzz', 'short', 'crop', 'curls', 'afro', 'crop', 'braids', 'short', 'long', 'locs'];

/** The base photograph a player was cast from, by the same rules the portrait on every other page follows. */
function castFor(player: Pick<Player, 'id' | 'appearance'>) {
  const photo = player.appearance ? undefined : featuredPhotos[player.id];
  const stock = portraitPlate(player);
  const appearance = player.appearance?.version === 2 || photo !== undefined || stock ? player.appearance : rosterBankAppearance(player.id);
  return playerLandmarks(photo, isStudioAppearance(appearance) ? appearance.reserve ?? studioRecipe(appearance).plate : undefined, stock);
}

/** The numbers on the player's Measurements page. Someone who has since left both squads gets a forward's average body. */
export function measurementsOf(player: Pick<Player, 'id'> & Partial<Player>): Measured & { jump: number; hand: Hand } {
  const known = 'position' in player && 'overall' in player ? player as Player : undefined, traits = known && detailedSkills(known, playerSkills(known));
  if (!traits) return { height: 199, wingspan: 207, reach: 253, weight: 96, handSpan: 22, strength: 68, jump: .7, hand: 1 };
  const body = physicalProfile(known, traits);
  return { ...body, strength: traits.strength, jump: body.approachJump / 100, hand: handSkills(known, playerSkills(known).handle).dominant === 'left' ? -1 : 1 };
}

/** A steady share between two bounds for this player, so that nobody's face changes from game to game. */
const share = (id: string, slot: string, from: number, to: number) => from + (to - from) * (hash('court-body:' + slot + ':' + id) % 1000) / 999;
/** A blend of the model's five other faces. Paler skin leans on the ones drawn for it; every face stays its own mixture. */
function faceOf(id: string, skin: string) {
  const pale = Math.max(0, Math.min(1, (brightness(skin) - .36) / .34)), other = 1 - pale;
  return { face1: pale * share(id, 'f1', .35, 1), face2: pale * share(id, 'f2', 0, .4), face3: other * share(id, 'f3', -.3, 1), face4: other * share(id, 'f4', -.3, .9), face5: share(id, 'f5', -.2, .7) };
}

export function playerLook(player: Pick<Player, 'id' | 'appearance'>, team: Team, side: KitSide): Look {
  const strip = clubStrip(team, side), pick = (slot: string, size: number) => hash('court-look:' + slot + ':' + player.id) % size;
  const landmarks = castFor(player), code = landmarks && heads[castIndex(landmarks)];
  const drawn = portraitRecipe(player), colour = code ? '#' + code.slice(2) : drawnHair[drawn.hairColor];
  const light = brightness(strip.body) > .5, skin = landmarks?.skin ?? drawnSkin[drawn.skin];
  // One player in three wears a sleeve and one in four knee pads, always in a colour that suits the kit.
  const accessory = light ? '#f4f4f1' : pick('accessory', 2) ? strip.body : '#14171c';
  const sleeve = pick('sleeve', 6), knees = pick('knees', 8);
  return {
    skin, hair: colour, beardColour: colour,
    cut: code ? cuts[code[0]] : drawnCuts[drawn.hair], beard: code ? beards[code[1]] : drawn.beard > 4 ? 'full' : drawn.beard > 2 ? 'light' : 'none',
    face: faceOf(player.id, skin),
    under: strip.body, shoe: [strip.body, '#f1f2f2', '#15181d', strip.trim][pick('shoe', 4)], sole: pick('sole', 3) ? '#f5f5f2' : strip.trim, sock: light || pick('sock', 3) ? '#f4f4f1' : '#1a1d22',
    ...(sleeve === 0 && { sleeveL: accessory }), ...(sleeve === 1 && { sleeveR: accessory }),
    ...((knees === 0 || knees === 2) && { kneeL: accessory }), ...((knees === 1 || knees === 2) && { kneeR: accessory }),
  };
}

/** The number a club has given a player, or a steady one that no team-mate shares. */
export function squadNumber(team: Team, playerId: string) {
  const chosen = team.kit?.squadNumbers ?? {};
  if (chosen[playerId]) return chosen[playerId];
  const taken = new Set(Object.values(chosen).map(String));
  for (const { id } of [...team.roster].sort((a, b) => a.id.localeCompare(b.id))) {
    if (chosen[id]) continue;
    let number = hash('court-number:' + id) % 56;
    while (taken.has(String(number))) number = (number + 1) % 100;
    taken.add(String(number));
    if (id === playerId) return String(number);
  }
  return String(hash('court-number:' + playerId) % 56);
}

/** A referee's face, hair and age for one fixture: a different three each time, and the same three whenever it is shown again. */
export function officialLook(seed: string, who: number): Look {
  const key = `official:${who}:${seed}`, pick = (slot: string, size: number) => hash('court-look:' + slot + ':' + key) % size;
  // Three people of one crew are never three of one skin tone.
  const skin = drawnSkin[(pick('skin', 3) + who * 3 + hash('court-crew:' + seed) % drawnSkin.length) % drawnSkin.length], fair = brightness(skin) > .62;
  // Many who reach this level are old enough for some grey.
  const hair = pick('grey', 5) < 2 ? ['#8f8b86', '#6b6560', '#ababa6'][pick('shade', 3)] : drawnHair[pick('hair', fair ? 5 : 2)];
  const cut = (fair ? ['short', 'short', 'buzz', 'short', 'bald'] : ['buzz', 'bald', 'buzz', 'crop', 'bald'])[pick('cut', 5)] as HairCut;
  return { skin, hair, beardColour: hair, cut, beard: (['none', 'none', 'light', 'full', 'none'] as const)[pick('beard', 5)], face: faceOf(key, skin), under: '#17191d', shoe: '#15171b', sole: '#23262b', sock: '#17191d' };
}
/** A fit adult of this height with ordinary arms. */
export function officialSize(seed: string, who: number, stature: number): Measured {
  const height = stature * 100, key = `official:${who}:${seed}`;
  return { height, wingspan: height * share(key, 'span', 1, 1.03), reach: height * share(key, 'reach', 1.28, 1.31), weight: (height / 100) ** 2 * share(key, 'weight', 23.4, 26.6), handSpan: 21, strength: share(key, 'strength', 44, 62) };
}
