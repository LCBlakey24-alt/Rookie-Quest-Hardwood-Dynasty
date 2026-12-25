import type { ShotZone } from './playerSkills';
import type { DefensiveStyle } from './tactics';

// The plays teams run, described as data: who does what, where they start, when they cut, screen and pass, what the
// defence can show and which answer beats it. The match engine picks one and records which; the court draws what was
// recorded. Nothing here knows a score or a result.
//
// Every play is written attacking the right-hand basket, with its action on the lower side of the picture. The court turns
// it round for the other basket and mirrors it for the other side. Places are in court units: 33 of them to the metre, the
// ring at 912, 273, the arc 224 away from it. Times are in seconds.

/** The five jobs. `lead` starts most plays with the ball, `big` screens or posts, `wing` is the first cutter or shooter,
 * `corner` holds the floor wide and `link` is the fifth: a second big, a connector or another shooter. */
export const parts = ['lead', 'big', 'wing', 'corner', 'link'] as const;
export type Part = typeof parts[number];

/** What the defence did, as the player reading it would see it. */
export const looks = {
  drop: 'the big dropped back to the ring', hedge: 'the big jumped out at the ball', switch: 'the defenders switched',
  under: 'the defender went under the screen', cheat: 'the defender jumped ahead of the screen', trail: 'the defender was left trailing',
  overplay: 'the defender stood in the passing lane', tag: 'the weak side stepped in to help', collapse: 'the defence collapsed on the ball',
  single: 'nobody came to help', numbers: 'the attack had more runners than the defence', back: 'the defence was already back',
  gap: 'a gap opened in the zone', shift: 'the zone was slow to move across', late: 'a defender missed the assignment',
} as const;
export type Look = keyof typeof looks;

/** How a possession was finished or handed on. */
export const answers = {
  drive: 'drove to the ring', pullUp: 'pulled up off the dribble', stepBack: 'stepped back for space', reject: 'turned the screen down',
  roll: 'hit the big rolling to the ring', pop: 'found the big stepping out', slip: 'found the big slipping early',
  swing: 'swung it to the open side', kick: 'kicked it out to a shooter', shake: 'found the shooter lifting behind the play', extra: 'made the extra pass',
  catch: 'came off the screen into the shot', curl: 'curled tight round the screen', fade: 'faded away from the screen',
  backdoor: 'cut behind the defender', giveBack: 'got the ball back on the move', split: 'cut off the post',
  post: 'backed the defender down', dump: 'dropped it off by the ring', nail: 'faced up in the middle',
  push: 'pushed it all the way', ahead: 'threw it ahead', trailer: 'waited for the trailer', putback: 'went straight back up',
} as const;
export type Answer = keyof typeof answers;

export type Spot = readonly [number, number];
/** Metres a second, from an easy move to a full run. */
export const paces = { slide: 2.1, jog: 3, dribble: 4.4, run: 5, drive: 5.4, cut: 5.8, sprint: 6.8 } as const;
export type Pace = keyof typeof paces;
/** Who, when, where to, how fast and round what. `shot` is wherever the match recorded the shot. */
export type Move = readonly [who: Part, at: number, to: Spot | 'shot', pace: Pace, via?: Spot];
export type PassStyle = 'chest' | 'bounce' | 'lob' | 'hand';
export type Pass = readonly [from: Part, at: number, to: Part, style?: PassStyle];
export type Screen = readonly [who: Part, user: Part, from: number, until: number];

export type Option = {
  id: Answer;
  /** Who shoots, and who gives them the ball if it is not already theirs. */
  by: Part; from?: Part;
  zones: Partial<Record<ShotZone, number>>;
  /** What the defence has to have done for this to be the right choice. */
  beats: readonly Look[];
  weight: number;
  /** Players who leave the play as drawn. It takes a good basketball brain to see these. */
  improvised?: true;
  /** When this way parts from the play, if that is not the usual moment. */
  at?: number;
  moves: readonly Move[]; passes?: readonly Pass[];
};

export type CourtPlan = {
  name: string;
  /** One line a manager can read. */
  note: string;
  starts: Record<Part, Spot>;
  moves: readonly Move[]; passes: readonly Pass[]; screens: readonly Screen[];
  /** When the decision is made, and who makes it. */
  read: number; reader: Part;
  looks: Partial<Record<Look, number>>;
  options: readonly Option[];
  /** Teams run it against these defences. Without a list it is for any man-to-man. */
  against?: readonly DefensiveStyle[];
  /** How often a team with no particular leaning runs it. */
  weight: number;
  /** A neighbour on the perimeter who can take a pass and give it back before the play starts. */
  partner?: Part;
};

const S = {
  top: [640, 273], lslot: [662, 180], rslot: [662, 366], lwing: [704, 92], rwing: [704, 454], lcor: [868, 53], rcor: [868, 493],
  ldunk: [884, 186], rdunk: [884, 360], lelb: [752, 196], relb: [752, 350], lblk: [840, 204], rblk: [840, 342],
} satisfies Record<string, Spot>;

/** Spacing round a drive to the lower side: the far wing lifts to the slot so the ball always has a way out. */
const lift: Move = ['wing', .15, S.lslot, 'run'];
const pickLooks = { drop: 32, tag: 22, hedge: 13, under: 11, switch: 13, cheat: 8, late: 7 };

export const courtPlans = {
  highPickAndRoll: {
    name: 'High pick-and-roll', note: 'The big screens for the ball at the top and rolls to the ring, with three shooters spread wide.',
    starts: { lead: S.top, big: [770, 346], wing: S.lwing, corner: S.rcor, link: S.lcor },
    moves: [['lead', 0, [634, 252], 'jog'], ['big', 0, [682, 306], 'run'], ['lead', 1.05, [722, 346], 'drive', [676, 331]]],
    passes: [], screens: [['big', 'lead', .75, 1.7]], read: 1.7, reader: 'lead', looks: pickLooks, weight: 27, partner: 'wing',
    options: [
      { id: 'drive', by: 'lead', zones: { rim: 6, paint: 3, mid: 1 }, beats: ['switch', 'late'], weight: 26,
        moves: [['lead', 0, 'shot', 'drive'], ['big', 0, [826, 232], 'run'], lift, ['corner', .2, [828, 494], 'jog']] },
      { id: 'roll', by: 'big', from: 'lead', zones: { rim: 8, paint: 2 }, beats: ['hedge', 'late'], weight: 24,
        moves: [['big', 0, 'shot', 'cut'], ['lead', 0, [742, 384], 'dribble'], lift], passes: [['lead', .4, 'big', 'bounce']] },
      { id: 'pullUp', by: 'lead', zones: { above: 6, mid: 4 }, beats: ['drop', 'under'], weight: 20,
        moves: [['lead', 0, 'shot', 'dribble'], ['big', 0, [836, 250], 'cut'], lift] },
      { id: 'kick', by: 'corner', from: 'lead', zones: { corner: 1 }, beats: ['tag'], weight: 13,
        moves: [['lead', 0, [786, 350], 'drive'], ['big', 0, [846, 238], 'cut'], ['corner', .1, 'shot', 'jog'], lift], passes: [['lead', .5, 'corner']] },
      { id: 'kick', by: 'link', from: 'lead', zones: { corner: 1 }, beats: ['tag'], weight: 9,
        moves: [['lead', 0, [776, 336], 'drive'], ['big', 0, [850, 268], 'cut'], ['link', .1, 'shot', 'jog'], lift], passes: [['lead', .5, 'link']] },
      { id: 'shake', by: 'wing', from: 'lead', zones: { above: 1 }, beats: ['tag', 'drop'], weight: 15,
        moves: [['lead', 0, [764, 350], 'drive'], ['big', 0, [850, 262], 'cut'], ['wing', 0, 'shot', 'run']], passes: [['lead', .45, 'wing']] },
      { id: 'reject', by: 'lead', zones: { rim: 5, paint: 3, mid: 3 }, beats: ['cheat'], weight: 5, improvised: true, at: .95,
        moves: [['lead', 0, 'shot', 'drive', [734, 214]], ['big', .1, [742, 356], 'run'], ['wing', 0, [676, 128], 'run'], ['link', .25, [846, 52], 'jog']] },
    ],
  },
  sidePickAndRoll: {
    name: 'Side pick-and-roll', note: 'The screen comes on the wing with nobody in the corner behind it, so the roll has the whole side to itself.',
    starts: { lead: [704, 440], big: [806, 372], wing: [654, 262], corner: S.lcor, link: S.lwing },
    moves: [['lead', 0, [716, 454], 'jog'], ['big', 0, [716, 389], 'run'], ['lead', 1.05, [748, 334], 'drive', [702, 367]]],
    passes: [], screens: [['big', 'lead', .75, 1.7]], read: 1.7, reader: 'lead', looks: { ...pickLooks, cheat: 14 }, weight: 14, partner: 'wing',
    options: [
      { id: 'drive', by: 'lead', zones: { rim: 6, paint: 4, mid: 1 }, beats: ['switch', 'late'], weight: 24,
        moves: [['lead', 0, 'shot', 'drive'], ['big', 0, [842, 382], 'run'], ['wing', .1, [640, 230], 'jog']] },
      { id: 'roll', by: 'big', from: 'lead', zones: { rim: 8, paint: 3 }, beats: ['hedge', 'late', 'tag'], weight: 26,
        moves: [['big', 0, 'shot', 'cut'], ['lead', 0, [744, 304], 'dribble'], ['wing', .1, [642, 220], 'jog']], passes: [['lead', .4, 'big', 'bounce']] },
      { id: 'pullUp', by: 'lead', zones: { mid: 6, above: 4 }, beats: ['drop', 'under'], weight: 20,
        moves: [['lead', 0, 'shot', 'dribble'], ['big', 0, [846, 372], 'cut'], ['wing', .1, [636, 214], 'jog']] },
      { id: 'swing', by: 'wing', from: 'lead', zones: { above: 1 }, beats: ['tag'], weight: 14,
        moves: [['lead', 0, [776, 312], 'drive'], ['big', 0, [850, 358], 'cut'], ['wing', 0, 'shot', 'run']], passes: [['lead', .45, 'wing']] },
      { id: 'kick', by: 'corner', from: 'lead', zones: { corner: 1 }, beats: ['tag'], weight: 11,
        moves: [['lead', 0, [784, 306], 'drive'], ['big', 0, [850, 358], 'cut'], ['corner', .1, 'shot', 'jog']], passes: [['lead', .5, 'corner']] },
      { id: 'reject', by: 'lead', zones: { rim: 5, paint: 3, mid: 3 }, beats: ['cheat'], weight: 7, improvised: true, at: .95,
        moves: [['lead', 0, 'shot', 'drive', [806, 420]], ['big', .1, [734, 330], 'run'], ['wing', .1, [642, 226], 'jog']] },
    ],
  },
  pickAndPop: {
    name: 'Pick-and-pop', note: 'The big screens and steps out for the shot when the defence follows the ball.',
    starts: { lead: S.top, big: [770, 346], wing: S.lwing, corner: S.rcor, link: S.lcor },
    moves: [['lead', 0, [634, 252], 'jog'], ['big', 0, [682, 306], 'run'], ['lead', 1.05, [728, 350], 'drive', [676, 331]]],
    passes: [], screens: [['big', 'lead', .75, 1.7]], read: 1.7, reader: 'lead', looks: pickLooks, weight: 7, partner: 'wing',
    options: [
      { id: 'pop', by: 'big', from: 'lead', zones: { above: 7, mid: 3 }, beats: ['drop', 'hedge', 'tag'], weight: 44,
        moves: [['lead', 0, [788, 352], 'drive'], ['big', .1, 'shot', 'run'], ['wing', .3, [690, 124], 'jog']], passes: [['lead', .45, 'big']] },
      { id: 'drive', by: 'lead', zones: { rim: 6, paint: 3, mid: 1 }, beats: ['switch', 'late'], weight: 26,
        moves: [['lead', 0, 'shot', 'drive'], ['big', .1, [664, 268], 'run']] },
      { id: 'pullUp', by: 'lead', zones: { above: 5, mid: 5 }, beats: ['under'], weight: 14,
        moves: [['lead', 0, 'shot', 'dribble'], ['big', .1, [662, 250], 'run']] },
      { id: 'kick', by: 'corner', from: 'lead', zones: { corner: 1 }, beats: ['tag'], weight: 10,
        moves: [['lead', 0, [788, 350], 'drive'], ['big', .1, [662, 268], 'run'], ['corner', .1, 'shot', 'jog']], passes: [['lead', .5, 'corner']] },
      { id: 'reject', by: 'lead', zones: { rim: 5, paint: 3, mid: 3 }, beats: ['cheat'], weight: 5, improvised: true, at: .95,
        moves: [['lead', 0, 'shot', 'drive', [734, 214]], ['big', .1, [660, 322], 'jog'], ['wing', 0, [676, 128], 'run']] },
    ],
  },
  handOff: {
    name: 'Dribble hand-off', note: 'The wing runs up from the corner and takes the ball out of the big’s hands with a head of steam.',
    starts: { lead: [646, 226], big: [716, 352], wing: S.rcor, corner: S.lcor, link: S.lwing },
    moves: [['wing', .3, [684, 386], 'cut', [786, 450]], ['lead', .75, [648, 186], 'jog'], ['big', .85, [702, 366], 'jog'], ['wing', 1.55, [712, 318], 'cut', [672, 350]]],
    passes: [['lead', .2, 'big'], ['big', 1.5, 'wing', 'hand']], screens: [['big', 'wing', 1.35, 2.05]], read: 2.05, reader: 'wing',
    looks: { trail: 26, under: 18, switch: 14, overplay: 14, tag: 20, late: 8 }, weight: 13,
    options: [
      { id: 'catch', by: 'wing', from: 'big', zones: { above: 7, mid: 3 }, beats: ['under'], weight: 24,
        moves: [['wing', 0, 'shot', 'dribble'], ['big', .05, [820, 344], 'cut']] },
      { id: 'drive', by: 'wing', zones: { rim: 6, paint: 4, mid: 1 }, beats: ['trail', 'late'], weight: 24,
        moves: [['wing', 0, 'shot', 'drive'], ['big', .05, [832, 366], 'cut']] },
      { id: 'roll', by: 'big', from: 'wing', zones: { rim: 8, paint: 2 }, beats: ['switch'], weight: 16,
        moves: [['big', 0, 'shot', 'cut'], ['wing', 0, [728, 288], 'dribble']], passes: [['wing', .4, 'big', 'bounce']] },
      { id: 'kick', by: 'corner', from: 'wing', zones: { corner: 1 }, beats: ['tag'], weight: 12,
        moves: [['wing', 0, [788, 288], 'drive'], ['big', .05, [846, 362], 'cut'], ['corner', .1, 'shot', 'jog']], passes: [['wing', .5, 'corner']] },
      { id: 'extra', by: 'link', from: 'wing', zones: { above: 1 }, beats: ['tag'], weight: 9,
        moves: [['wing', 0, [772, 286], 'drive'], ['big', .05, [846, 362], 'cut'], ['link', .1, 'shot', 'jog']], passes: [['wing', .45, 'link']] },
      { id: 'backdoor', by: 'wing', from: 'big', zones: { rim: 1 }, beats: ['overplay'], weight: 7, improvised: true, at: 1.05,
        moves: [['wing', 0, 'shot', 'sprint'], ['lead', .1, [648, 200], 'jog'], ['big', 0, [714, 356], 'slide']], passes: [['big', .3, 'wing', 'bounce']] },
    ],
  },
  giveAndGo: {
    name: 'Give-and-go', note: 'Pass, step away, then cut hard for the return.',
    starts: { lead: [644, 288], big: S.ldunk, wing: [684, 116], corner: S.rcor, link: [704, 440] },
    moves: [['lead', .7, [660, 256], 'jog'], ['lead', 1.1, [836, 292], 'cut', [736, 292]]],
    passes: [['lead', .25, 'link']], screens: [], read: 1.45, reader: 'link', looks: { trail: 28, overplay: 12, tag: 26, single: 24, late: 10 }, weight: 9, partner: 'wing',
    options: [
      { id: 'giveBack', by: 'lead', from: 'link', zones: { rim: 8, paint: 2 }, beats: ['trail', 'overplay', 'late'], weight: 36,
        moves: [['lead', 0, 'shot', 'cut'], ['wing', .1, [648, 206], 'run']], passes: [['link', .1, 'lead', 'bounce']] },
      { id: 'drive', by: 'link', zones: { rim: 4, paint: 3, mid: 3 }, beats: ['single'], weight: 22,
        moves: [['lead', 0, [884, 318], 'cut'], ['lead', .5, [872, 90], 'run', [896, 200]], ['link', .35, 'shot', 'drive'], ['wing', .1, [648, 212], 'run'], ['corner', .5, [838, 494], 'jog']] },
      { id: 'swing', by: 'wing', from: 'link', zones: { above: 1 }, beats: ['tag'], weight: 24,
        moves: [['lead', 0, [880, 300], 'cut'], ['wing', 0, 'shot', 'run'], ['big', .3, [872, 130], 'jog']], passes: [['link', .45, 'wing']] },
      { id: 'kick', by: 'corner', from: 'link', zones: { corner: 1 }, beats: ['tag'], weight: 18,
        moves: [['lead', 0, [876, 290], 'cut'], ['link', .1, [744, 408], 'drive'], ['corner', .1, 'shot', 'jog'], ['wing', .1, [648, 212], 'run']], passes: [['link', .5, 'corner']] },
    ],
  },
  pinDown: {
    name: 'Pin-down', note: 'The big screens down for a shooter coming up from the block.',
    starts: { lead: [654, 218], big: [758, 372], wing: [852, 366], corner: S.lcor, link: [704, 88] },
    moves: [['lead', 0, [646, 280], 'jog'], ['big', .1, [808, 402], 'run'], ['wing', 0, [866, 396], 'jog'], ['wing', .95, [730, 442], 'cut', [808, 427]]],
    passes: [], screens: [['big', 'wing', .7, 1.75]], read: 1.6, reader: 'wing', looks: { trail: 28, under: 22, cheat: 17, switch: 14, overplay: 8, late: 11 }, weight: 12, partner: 'link',
    options: [
      { id: 'catch', by: 'wing', from: 'lead', zones: { above: 8, mid: 3 }, beats: ['under', 'late'], weight: 38,
        moves: [['wing', 0, 'shot', 'run'], ['big', .2, [850, 340], 'run']], passes: [['lead', .15, 'wing']] },
      { id: 'curl', by: 'wing', from: 'lead', zones: { rim: 4, paint: 5, mid: 3 }, beats: ['trail'], weight: 22, at: 1.4,
        moves: [['wing', 0, 'shot', 'cut', [774, 384]], ['big', .25, [846, 420], 'jog']], passes: [['lead', .35, 'wing']] },
      { id: 'fade', by: 'wing', from: 'lead', zones: { corner: 1 }, beats: ['cheat'], weight: 12, at: 1.25,
        moves: [['wing', 0, 'shot', 'run'], ['big', .35, [812, 344], 'jog']], passes: [['lead', .35, 'wing', 'lob']] },
      { id: 'slip', by: 'big', from: 'lead', zones: { rim: 8, paint: 2 }, beats: ['switch', 'late'], weight: 13,
        moves: [['big', 0, 'shot', 'cut'], ['wing', 0, [700, 446], 'run']], passes: [['lead', .25, 'big', 'bounce']] },
      { id: 'drive', by: 'lead', zones: { rim: 5, paint: 2, mid: 2, above: 1 }, beats: ['overplay'], weight: 9, improvised: true,
        moves: [['lead', 0, 'shot', 'drive'], ['wing', 0, [700, 450], 'run'], ['big', .2, [862, 372], 'jog']] },
    ],
  },
  flareScreen: {
    name: 'Flare screen', note: 'A quick reversal, then a screen on the far side sends the passer out to the wing for the long pass back.',
    starts: { lead: [660, 352], big: [752, 226], wing: [660, 196], corner: S.rcor, link: S.lcor },
    moves: [['big', .7, [692, 184], 'run'], ['wing', 1.3, [690, 104], 'run', [668, 154]]],
    passes: [['lead', .15, 'wing'], ['wing', .9, 'lead']], screens: [['big', 'wing', 1.15, 2]], read: 1.85, reader: 'lead',
    looks: { under: 28, trail: 18, switch: 16, cheat: 12, tag: 14, late: 12 }, weight: 7,
    options: [
      { id: 'fade', by: 'wing', from: 'lead', zones: { above: 1 }, beats: ['under', 'late', 'tag'], weight: 44,
        moves: [['wing', 0, 'shot', 'run'], ['big', .3, [828, 220], 'run']], passes: [['lead', .1, 'wing', 'lob']] },
      { id: 'slip', by: 'big', from: 'lead', zones: { rim: 8, paint: 2 }, beats: ['switch', 'trail'], weight: 20,
        moves: [['big', 0, 'shot', 'cut'], ['wing', 0, S.lwing, 'run']], passes: [['lead', .3, 'big', 'bounce']] },
      { id: 'drive', by: 'lead', zones: { rim: 5, paint: 3, mid: 2 }, beats: ['cheat', 'trail'], weight: 24,
        moves: [['lead', 0, 'shot', 'drive'], ['wing', 0, S.lwing, 'run'], ['big', .3, [700, 220], 'jog'], ['corner', .3, [840, 494], 'jog']] },
      { id: 'kick', by: 'corner', from: 'lead', zones: { corner: 1 }, beats: ['tag'], weight: 12,
        moves: [['lead', 0, [768, 360], 'drive'], ['corner', .1, 'shot', 'jog'], ['wing', 0, S.lwing, 'run']], passes: [['lead', .5, 'corner']] },
    ],
  },
  backdoor: {
    name: 'Backdoor cut', note: 'The ball goes to the big at the elbow, and anyone being denied cuts behind the defender.',
    starts: { lead: [644, 236], big: [744, 330], wing: [700, 456], corner: S.lcor, link: S.lwing },
    moves: [['wing', .55, [676, 424], 'jog'], ['lead', .85, [652, 308], 'jog']],
    passes: [['lead', .25, 'big']], screens: [], read: 1.35, reader: 'wing', looks: { overplay: 34, single: 24, tag: 20, switch: 12, late: 10 }, weight: 6,
    options: [
      { id: 'backdoor', by: 'wing', from: 'big', zones: { rim: 1 }, beats: ['overplay', 'late'], weight: 34,
        moves: [['wing', 0, 'shot', 'sprint', [796, 412]], ['lead', .4, [676, 400], 'jog']], passes: [['big', .35, 'wing', 'bounce']] },
      { id: 'nail', by: 'big', zones: { mid: 5, paint: 4, rim: 2 }, beats: ['single', 'switch'], weight: 26,
        moves: [['big', .2, 'shot', 'dribble'], ['wing', 0, [700, 456], 'jog']] },
      { id: 'catch', by: 'lead', from: 'big', zones: { above: 1 }, beats: ['switch', 'single'], weight: 20,
        moves: [['lead', 0, 'shot', 'jog'], ['wing', 0, [820, 440], 'cut'], ['wing', .7, [868, 490], 'run']], passes: [['big', .35, 'lead']] },
      { id: 'kick', by: 'corner', from: 'big', zones: { corner: 1 }, beats: ['tag'], weight: 20,
        moves: [['corner', .1, 'shot', 'jog'], ['wing', 0, [840, 392], 'cut'], ['lead', .3, [668, 380], 'jog']], passes: [['big', .5, 'corner']] },
    ],
  },
  postUp: {
    name: 'Post-up with a split cut', note: 'Feed the big on the block, then the passer and the guard cut off each other.',
    starts: { lead: [644, 258], big: [838, 348], wing: [712, 442], corner: S.lcor, link: [690, 96] },
    moves: [['big', 0, [830, 358], 'slide'], ['wing', 1.35, [742, 356], 'run'], ['lead', 1.45, [690, 396], 'run', [662, 330]]],
    passes: [['lead', .2, 'wing'], ['wing', .95, 'big', 'bounce']], screens: [], read: 1.95, reader: 'big',
    looks: { single: 36, collapse: 32, trail: 20, late: 12 }, weight: 9,
    options: [
      { id: 'post', by: 'big', zones: { paint: 7, rim: 5, mid: 1 }, beats: ['single', 'late'], weight: 50,
        moves: [['big', 0, 'shot', 'slide'], ['wing', 0, [700, 250], 'run'], ['link', .3, [700, 120], 'jog']] },
      { id: 'split', by: 'wing', from: 'big', zones: { rim: 8, paint: 2 }, beats: ['trail', 'late'], weight: 14,
        moves: [['wing', 0, 'shot', 'cut', [806, 284]], ['lead', .1, [700, 420], 'jog']], passes: [['big', .3, 'wing', 'bounce']] },
      { id: 'kick', by: 'lead', from: 'big', zones: { above: 1 }, beats: ['collapse'], weight: 14,
        moves: [['lead', 0, 'shot', 'run'], ['wing', 0, [760, 262], 'cut'], ['wing', .5, [664, 214], 'run']], passes: [['big', .35, 'lead']] },
      { id: 'kick', by: 'corner', from: 'big', zones: { corner: 1 }, beats: ['collapse'], weight: 10,
        moves: [['corner', .1, 'shot', 'jog'], ['wing', 0, [730, 262], 'cut'], ['wing', .6, [656, 220], 'run']], passes: [['big', .4, 'corner', 'lob']] },
      { id: 'extra', by: 'link', from: 'big', zones: { above: 1 }, beats: ['collapse'], weight: 8, improvised: true,
        moves: [['link', .1, 'shot', 'jog'], ['wing', 0, [724, 270], 'cut'], ['wing', .6, [650, 250], 'run']], passes: [['big', .4, 'link']] },
    ],
  },
  isolation: {
    name: 'Isolation', note: 'Four players clear out and one takes the defender on.',
    starts: { lead: [660, 330], big: S.ldunk, wing: [672, 136], corner: S.lcor, link: S.rcor },
    moves: [['lead', 0, [676, 300], 'jog'], ['lead', .6, [660, 350], 'jog'], ['lead', 1.15, [716, 344], 'dribble']],
    passes: [], screens: [], read: 1.4, reader: 'lead', looks: { single: 40, collapse: 34, cheat: 14, late: 12 }, weight: 6,
    options: [
      { id: 'drive', by: 'lead', zones: { rim: 6, paint: 4, mid: 1 }, beats: ['cheat', 'late'], weight: 36,
        moves: [['lead', 0, 'shot', 'drive'], ['link', .2, [834, 494], 'jog'], ['wing', .1, [650, 190], 'jog']] },
      { id: 'stepBack', by: 'lead', zones: { mid: 5, above: 6 }, beats: ['single'], weight: 34,
        moves: [['lead', 0, 'shot', 'dribble'], ['wing', .1, [654, 176], 'jog']] },
      { id: 'kick', by: 'link', from: 'lead', zones: { corner: 1 }, beats: ['collapse'], weight: 14,
        moves: [['lead', 0, [796, 350], 'drive'], ['link', .1, 'shot', 'jog'], ['wing', .1, [650, 196], 'jog']], passes: [['lead', .5, 'link']] },
      { id: 'kick', by: 'wing', from: 'lead', zones: { above: 1 }, beats: ['collapse'], weight: 10,
        moves: [['lead', 0, [786, 338], 'drive'], ['wing', 0, 'shot', 'run'], ['link', .2, [850, 494], 'jog']], passes: [['lead', .5, 'wing']] },
      { id: 'dump', by: 'big', from: 'lead', zones: { rim: 1 }, beats: ['collapse'], weight: 7, improvised: true,
        moves: [['lead', 0, [818, 326], 'drive'], ['big', .45, 'shot', 'cut'], ['wing', .1, [650, 196], 'jog']], passes: [['lead', .6, 'big', 'bounce']] },
    ],
  },
  driveAndKick: {
    name: 'Drive and kick', note: 'Swing the ball, attack the defender who runs out to it, and find whoever the help left.',
    starts: { lead: [652, 336], big: S.rdunk, wing: [658, 182], corner: S.rcor, link: S.lcor },
    moves: [['lead', .8, [650, 318], 'jog'], ['wing', .85, [764, 186], 'drive']],
    passes: [['lead', .2, 'wing']], screens: [], read: 1.45, reader: 'wing', looks: { collapse: 40, tag: 24, single: 22, late: 14 }, weight: 13,
    options: [
      { id: 'kick', by: 'link', from: 'wing', zones: { corner: 1 }, beats: ['collapse'], weight: 28,
        moves: [['wing', 0, [828, 214], 'drive'], ['link', .1, 'shot', 'jog'], ['lead', .1, [654, 230], 'run']], passes: [['wing', .4, 'link']] },
      { id: 'kick', by: 'corner', from: 'wing', zones: { corner: 1 }, beats: ['tag'], weight: 14,
        moves: [['wing', 0, [826, 226], 'drive'], ['corner', .1, 'shot', 'jog'], ['lead', .1, [654, 260], 'jog']], passes: [['wing', .45, 'corner', 'lob']] },
      { id: 'extra', by: 'lead', from: 'link', zones: { above: 1 }, beats: ['collapse', 'tag'], weight: 14, improvised: true,
        moves: [['wing', 0, [828, 214], 'drive'], ['lead', .1, 'shot', 'run']], passes: [['wing', .4, 'link'], ['link', 1.05, 'lead']] },
      { id: 'drive', by: 'wing', zones: { rim: 7, paint: 4, mid: 1 }, beats: ['single', 'late'], weight: 30,
        moves: [['wing', 0, 'shot', 'drive'], ['lead', .1, [654, 240], 'run'], ['link', .2, [830, 53], 'jog']] },
      { id: 'dump', by: 'big', from: 'wing', zones: { rim: 1 }, beats: ['collapse'], weight: 12,
        moves: [['wing', 0, [832, 226], 'drive'], ['big', .4, 'shot', 'cut'], ['lead', .1, [654, 240], 'run']], passes: [['wing', .55, 'big', 'bounce']] },
    ],
  },
  horns: {
    name: 'Horns', note: 'Two bigs at the elbows and shooters in both corners. One screens and rolls, the other steps out.',
    starts: { lead: [626, 273], big: [744, 344], wing: S.lcor, corner: S.rcor, link: [744, 202] },
    moves: [['lead', 0, [622, 256], 'jog'], ['big', 0, [668, 307], 'run'], ['lead', 1.05, [716, 346], 'drive', [662, 332]], ['link', 1.15, [672, 190], 'jog']],
    passes: [], screens: [['big', 'lead', .75, 1.7]], read: 1.7, reader: 'lead', looks: pickLooks, weight: 9,
    options: [
      { id: 'drive', by: 'lead', zones: { rim: 6, paint: 3, mid: 1 }, beats: ['switch', 'late'], weight: 24,
        moves: [['lead', 0, 'shot', 'drive'], ['big', 0, [828, 236], 'run'], ['corner', .2, [830, 494], 'jog']] },
      { id: 'roll', by: 'big', from: 'lead', zones: { rim: 8, paint: 2 }, beats: ['hedge', 'late'], weight: 22,
        moves: [['big', 0, 'shot', 'cut'], ['lead', 0, [742, 382], 'dribble']], passes: [['lead', .4, 'big', 'bounce']] },
      { id: 'pop', by: 'link', from: 'lead', zones: { above: 6, mid: 4 }, beats: ['tag', 'drop'], weight: 22,
        moves: [['lead', 0, [758, 354], 'drive'], ['big', 0, [850, 268], 'cut'], ['link', 0, 'shot', 'run']], passes: [['lead', .4, 'link']] },
      { id: 'pullUp', by: 'lead', zones: { mid: 5, above: 5 }, beats: ['drop', 'under'], weight: 14,
        moves: [['lead', 0, 'shot', 'dribble'], ['big', 0, [840, 256], 'cut']] },
      { id: 'kick', by: 'corner', from: 'lead', zones: { corner: 1 }, beats: ['tag'], weight: 12,
        moves: [['lead', 0, [786, 350], 'drive'], ['big', 0, [846, 242], 'cut'], ['corner', .1, 'shot', 'jog']], passes: [['lead', .5, 'corner']] },
      { id: 'reject', by: 'lead', zones: { rim: 5, paint: 3, mid: 3 }, beats: ['cheat'], weight: 5, improvised: true, at: .95,
        moves: [['lead', 0, 'shot', 'drive', [714, 262]], ['big', .1, [738, 358], 'run'], ['link', 0, [674, 176], 'run']] },
    ],
  },
  fastBreak: {
    name: 'Fast break', note: 'Three lanes filled wide, a big running at the ring and a trailer behind the ball.',
    starts: { lead: [500, 262], big: [628, 296], wing: [586, 74], corner: [586, 472], link: [440, 332] },
    moves: [['lead', 0, [700, 262], 'cut'], ['wing', 0, [838, 90], 'sprint', [716, 66]], ['corner', 0, [838, 458], 'sprint', [716, 480]], ['big', 0, [862, 320], 'sprint'], ['link', .1, [630, 332], 'run']],
    passes: [], screens: [], read: 1.15, reader: 'lead', looks: { numbers: 38, collapse: 26, back: 24, late: 12 }, weight: 0,
    options: [
      { id: 'push', by: 'lead', zones: { rim: 8, paint: 2 }, beats: ['numbers', 'late'], weight: 30,
        moves: [['lead', 0, 'shot', 'cut'], ['wing', .1, S.lcor, 'jog'], ['corner', .1, S.rcor, 'jog']] },
      { id: 'ahead', by: 'wing', from: 'lead', zones: { rim: 1 }, beats: ['numbers', 'late'], weight: 24,
        moves: [['lead', 0, [750, 270], 'dribble'], ['wing', 0, 'shot', 'sprint'], ['corner', .1, S.rcor, 'jog']], passes: [['lead', .1, 'wing', 'bounce']] },
      { id: 'dump', by: 'big', from: 'lead', zones: { rim: 1 }, beats: ['numbers'], weight: 12,
        moves: [['lead', 0, [768, 262], 'dribble'], ['big', 0, 'shot', 'run'], ['wing', .1, S.lcor, 'jog'], ['corner', .1, S.rcor, 'jog']], passes: [['lead', .25, 'big', 'bounce']] },
      { id: 'kick', by: 'corner', from: 'lead', zones: { corner: 7, above: 3 }, beats: ['collapse'], weight: 18,
        moves: [['lead', 0, [790, 278], 'drive'], ['corner', 0, 'shot', 'jog'], ['wing', .1, S.lcor, 'jog']], passes: [['lead', .35, 'corner']] },
      { id: 'trailer', by: 'link', from: 'lead', zones: { above: 1 }, beats: ['back', 'collapse'], weight: 22,
        moves: [['lead', 0, [774, 236], 'dribble'], ['link', 0, 'shot', 'run'], ['wing', .1, S.lcor, 'jog'], ['corner', .1, S.rcor, 'jog']], passes: [['lead', .45, 'link']] },
    ],
  },
  zoneFlash: {
    name: 'High-post flash', note: 'Put a passer in the middle of the zone and make its back line choose.',
    starts: { lead: [636, 236], big: S.rdunk, wing: [708, 440], corner: S.lcor, link: [834, 196] },
    moves: [['link', .3, [758, 286], 'run'], ['lead', 1.1, [650, 206], 'jog']],
    passes: [['lead', .2, 'wing'], ['wing', 1.1, 'link', 'bounce']], screens: [], read: 1.8, reader: 'link', against: ['Zone'],
    looks: { gap: 30, collapse: 36, shift: 22, late: 12 }, weight: 24,
    options: [
      { id: 'nail', by: 'link', zones: { mid: 6, paint: 4 }, beats: ['gap', 'late'], weight: 26, moves: [['link', .1, 'shot', 'dribble'], ['big', .1, [880, 206], 'jog']] },
      { id: 'dump', by: 'big', from: 'link', zones: { rim: 8, paint: 2 }, beats: ['collapse', 'late'], weight: 24,
        moves: [['big', .1, 'shot', 'jog']], passes: [['link', .35, 'big', 'bounce']] },
      { id: 'kick', by: 'corner', from: 'link', zones: { corner: 1 }, beats: ['collapse', 'shift'], weight: 26,
        moves: [['corner', .1, 'shot', 'jog'], ['big', .2, [868, 330], 'jog']], passes: [['link', .4, 'corner']] },
      { id: 'swing', by: 'lead', from: 'link', zones: { above: 1 }, beats: ['shift', 'collapse'], weight: 24,
        moves: [['lead', 0, 'shot', 'jog'], ['big', .2, [868, 330], 'jog']], passes: [['link', .35, 'lead']] },
    ],
  },
  zoneOverload: {
    name: 'Zone overload', note: 'Reverse the ball while a shooter runs the baseline, so the zone has three players on two defenders.',
    starts: { lead: [636, 273], big: [822, 196], wing: [704, 444], corner: [884, 330], link: [704, 104] },
    moves: [['corner', .75, S.lcor, 'cut', [930, 190]], ['big', 1.1, [800, 214], 'jog'], ['wing', 1.7, [676, 396], 'jog']],
    passes: [['lead', .15, 'wing'], ['wing', .8, 'lead'], ['lead', 1.45, 'link']], screens: [], read: 2.1, reader: 'link', against: ['Zone'],
    looks: { shift: 40, gap: 24, collapse: 22, late: 14 }, weight: 22,
    options: [
      { id: 'catch', by: 'link', from: 'lead', zones: { above: 1 }, beats: ['shift', 'late'], weight: 30, moves: [['link', 0, 'shot', 'slide']] },
      { id: 'extra', by: 'corner', from: 'link', zones: { corner: 1 }, beats: ['shift', 'collapse'], weight: 32,
        moves: [['corner', 0, 'shot', 'cut']], passes: [['link', .25, 'corner']] },
      { id: 'drive', by: 'link', zones: { rim: 4, paint: 5, mid: 4 }, beats: ['gap'], weight: 24,
        moves: [['link', .1, 'shot', 'drive'], ['big', .1, [880, 330], 'run'], ['lead', .2, [654, 226], 'jog']] },
      { id: 'dump', by: 'big', from: 'link', zones: { rim: 5, paint: 5 }, beats: ['gap', 'collapse'], weight: 18,
        moves: [['big', .1, 'shot', 'jog']], passes: [['link', .4, 'big', 'bounce']] },
    ],
  },
  pressBreak: {
    name: 'Press break', note: 'Beat the first two defenders with a pass to the middle, then run at what is left.',
    starts: { lead: [270, 172], big: [770, 300], wing: [566, 84], corner: [566, 462], link: [430, 300] },
    moves: [['lead', 0, [310, 190], 'dribble'], ['link', .1, [438, 256], 'jog'], ['link', 1.05, [660, 262], 'cut'], ['wing', .5, [806, 92], 'run'], ['corner', .5, [806, 454], 'run'], ['lead', 1, [586, 176], 'sprint'], ['big', .9, [866, 306], 'jog']],
    passes: [['lead', .5, 'link']], screens: [], read: 2.2, reader: 'link', against: ['Press'], looks: { numbers: 44, collapse: 26, back: 18, late: 12 }, weight: 26,
    options: [
      { id: 'push', by: 'link', zones: { rim: 7, paint: 3 }, beats: ['numbers', 'late'], weight: 28,
        moves: [['link', 0, 'shot', 'cut'], ['wing', .1, S.lcor, 'jog'], ['corner', .1, S.rcor, 'jog']] },
      { id: 'ahead', by: 'wing', from: 'link', zones: { rim: 1 }, beats: ['numbers', 'late'], weight: 24,
        moves: [['link', 0, [736, 266], 'dribble'], ['wing', 0, 'shot', 'sprint'], ['corner', .1, S.rcor, 'jog']], passes: [['link', .15, 'wing', 'bounce']] },
      { id: 'dump', by: 'big', from: 'link', zones: { rim: 1 }, beats: ['numbers'], weight: 14,
        moves: [['link', 0, [762, 262], 'dribble'], ['big', .1, 'shot', 'run'], ['wing', .1, S.lcor, 'jog'], ['corner', .1, S.rcor, 'jog']], passes: [['link', .3, 'big', 'bounce']] },
      { id: 'kick', by: 'corner', from: 'link', zones: { corner: 6, above: 4 }, beats: ['collapse'], weight: 18,
        moves: [['link', 0, [784, 272], 'drive'], ['corner', 0, 'shot', 'jog'], ['wing', .1, S.lcor, 'jog']], passes: [['link', .4, 'corner']] },
      { id: 'trailer', by: 'lead', from: 'link', zones: { above: 1 }, beats: ['back'], weight: 16,
        moves: [['link', 0, [768, 290], 'dribble'], ['lead', 0, 'shot', 'run'], ['wing', .1, S.lcor, 'jog'], ['corner', .1, S.rcor, 'jog']], passes: [['link', .45, 'lead']] },
    ],
  },
  spainPickAndRoll: {
    name: 'Spain pick-and-roll', note: 'A third player back-screens the rolling big’s defender, then lifts outside.',
    starts: { lead: S.top, big: S.relb, wing: S.rblk, corner: S.lcor, link: S.rcor },
    moves: [['big',0,[682,306],'run'],['lead',.95,[728,347],'drive',[676,331]],['wing',.5,[770,312],'run'],['big',1.7,[824,281],'cut'],['wing',2.35,[668,200],'cut']],
    passes: [], screens: [['big','lead',.7,1.6],['wing','big',1.5,2.3]], read:2.55, reader:'lead', looks:pickLooks, weight:0.0,
    options:[
      {id:'roll',by:'big',from:'lead',zones:{rim:8,paint:2},beats:['hedge','late','switch'],weight:40,moves:[['big',0,'shot','cut'],['wing',0,S.lslot,'run']],passes:[['lead',.2,'big','lob']]},
      {id:'pop',by:'wing',from:'lead',zones:{above:1},beats:['tag','drop'],weight:30,moves:[['wing',0,'shot','run'],['big',0,S.rblk,'cut']],passes:[['lead',.25,'wing']]},
      {id:'drive',by:'lead',zones:{rim:5,paint:3,mid:2},beats:['under','cheat'],weight:18,moves:[['lead',0,'shot','drive'],['big',0,S.ldunk,'cut']]},
      {id:'kick',by:'link',from:'lead',zones:{corner:1},beats:['tag'],weight:12,moves:[['link',0,'shot','jog'],['lead',0,[780,340],'drive']],passes:[['lead',.3,'link']]},
    ],
  },
  doubleDrag: {
    name:'Double drag',note:'Two consecutive high ball screens, the first big rolls and the second spaces out.',
    starts:{lead:[605,273],big:[745,350],wing:S.lwing,corner:S.rcor,link:[718,213]},
    moves:[['big',0,[660,310],'run'],['link',.15,[707,355],'run'],['lead',.85,[684,348],'drive',[650,335]],['big',1.45,[815,260],'cut'],['lead',1.75,[754,380],'drive',[705,380]],['link',2.35,[650,288],'run']],
    passes:[],screens:[['big','lead',.65,1.35],['link','lead',1.35,2.25]],read:2.55,reader:'lead',looks:pickLooks,weight:0.0,
    options:[
      {id:'roll',by:'big',from:'lead',zones:{rim:8,paint:2},beats:['hedge','late'],weight:35,moves:[['big',0,'shot','cut']],passes:[['lead',.25,'big','bounce']]},
      {id:'pop',by:'link',from:'lead',zones:{above:7,mid:3},beats:['tag','drop'],weight:27,moves:[['link',0,'shot','run'],['big',0,S.rblk,'cut']],passes:[['lead',.3,'link']]},
      {id:'pullUp',by:'lead',zones:{mid:5,above:5},beats:['under'],weight:20,moves:[['lead',0,'shot','dribble'],['big',0,S.ldunk,'cut']]},
      {id:'drive',by:'lead',zones:{rim:7,paint:3},beats:['switch','late'],weight:18,moves:[['lead',0,'shot','drive'],['big',0,S.ldunk,'run']]},
      {id:'reject',by:'lead',zones:{rim:5,paint:3,mid:2},beats:['cheat'],weight:10,improvised:true,at:1.5,moves:[['lead',0,'shot','drive',[738,250]],['link',.2,S.rslot,'run'],['big',0,S.ldunk,'cut']]},
    ],
  },
  staggerScreen: {
    name:'Stagger screens',note:'A shooter uses two sequential off-ball screens from the baseline to the wing.',
    starts:{lead:S.top,big:[797,385],wing:[885,416],corner:S.lcor,link:[742,422]},
    moves:[['big',0,[818,405],'jog'],['link',0,[751,421],'jog'],['wing',.7,[809,436],'cut',[840,445]],['wing',1.65,[698,456],'cut',[750,448]]],
    passes:[],screens:[['big','wing',.5,1.3],['link','wing',1.25,2.3]],read:2.2,reader:'lead',looks:{trail:30,under:20,cheat:18,switch:15,late:10,tag:7},weight:0.0,
    options:[
      {id:'catch',by:'wing',from:'lead',zones:{above:8,mid:2},beats:['under','late'],weight:46,moves:[['wing',0,'shot','run'],['big',0,S.rblk,'run']],passes:[['lead',.2,'wing']]},
      {id:'curl',by:'wing',from:'lead',zones:{rim:4,paint:5,mid:1},beats:['trail','cheat'],weight:26,moves:[['wing',0,'shot','cut',[756,373]],['link',0,S.rwing,'run']],passes:[['lead',.2,'wing','bounce']]},
      {id:'slip',by:'big',from:'lead',zones:{rim:8,paint:2},beats:['switch','tag'],weight:18,moves:[['big',0,'shot','cut'],['wing',0,S.rwing,'run']],passes:[['lead',.25,'big']]},
      {id:'kick',by:'corner',from:'lead',zones:{corner:1},beats:['tag'],weight:10,moves:[['corner',0,'shot','jog']],passes:[['lead',.3,'corner']]},
    ],
  },
  highLow: {
    name:'High-low post',note:'A high-post receiver looks inside to a low-post seal with perimeter spacing.',
    starts:{lead:S.top,big:S.rblk,wing:S.rwing,corner:S.lcor,link:S.lelb},
    moves:[['link',0,[749,263],'jog'],['big',.4,[851,320],'slide'],['lead',.4,S.lslot,'jog'],['wing',.2,S.rcor,'run']],
    passes:[['lead',.45,'link']],screens:[],read:1.25,reader:'link',looks:{single:28,tag:26,overplay:19,collapse:15,late:12},weight:0.0,
    options:[
      {id:'dump',by:'big',from:'link',zones:{rim:6,paint:4},beats:['single','late'],weight:44,moves:[['big',0,'shot','cut']],passes:[['link',.2,'big','bounce']]},
      {id:'nail',by:'link',zones:{mid:8,paint:2},beats:['tag','overplay'],weight:25,moves:[['link',0,'shot','dribble'],['big',0,S.rdunk,'slide']]},
      {id:'kick',by:'corner',from:'link',zones:{corner:1},beats:['collapse','tag'],weight:18,moves:[['corner',0,'shot','jog']],passes:[['link',.25,'corner']]},
      {id:'giveBack',by:'lead',from:'link',zones:{rim:6,paint:4},beats:['overplay'],weight:13,moves:[['lead',0,'shot','cut']],passes:[['link',.3,'lead','bounce']]},
    ],
  },
  hammer: {
    name:'Hammer',note:'A baseline drive draws help as an off-ball screen frees the opposite corner.',
    starts:{lead:S.rwing,big:S.lelb,wing:S.lwing,corner:[810,100],link:S.top},
    moves:[['lead',0,[785,442],'drive'],['lead',.9,[879,391],'drive',[870,443]],['big',.3,[819,116],'run'],['corner',.95,S.lcor,'cut',[840,82]],['wing',.2,S.lslot,'run']],
    passes:[],screens:[['big','corner',.7,1.8]],read:1.75,reader:'lead',looks:{tag:30,collapse:25,single:22,switch:10,late:13},weight:0.0,
    options:[
      {id:'kick',by:'corner',from:'lead',zones:{corner:1},beats:['tag','collapse','late'],weight:45,moves:[['corner',0,'shot','jog']],passes:[['lead',.25,'corner']]},
      {id:'drive',by:'lead',zones:{rim:8,paint:2},beats:['single','late'],weight:30,moves:[['lead',0,'shot','drive'],['big',0,S.lelb,'jog']]},
      {id:'slip',by:'big',from:'lead',zones:{rim:7,paint:3},beats:['switch'],weight:15,moves:[['big',0,'shot','cut']],passes:[['lead',.25,'big','bounce']]},
      {id:'extra',by:'wing',from:'lead',zones:{above:1},beats:['collapse'],weight:10,moves:[['wing',0,'shot','jog']],passes:[['lead',.35,'wing']]},
    ],
  },
  fiveOutCutFill: {
    name:'5-out pass, cut and replace',note:'Five perimeter spots; the passer cuts, adjacent players fill vacated spots, then the cutter fills the opposite corner.',
    starts:{lead:S.top,big:S.rwing,wing:S.lwing,corner:S.rcor,link:S.lcor},
    moves:[['lead',.45,[805,273],'cut'],['wing',.45,[640,273],'run'],['link',.65,S.lwing,'run'],['lead',1.45,S.lcor,'run',[892,160]],['corner',.1,[868,485],'jog']],
    passes:[['lead',.22,'big']],screens:[],read:1.3,reader:'big',looks:{trail:26,overplay:20,tag:22,single:20,late:12,collapse:12},weight:0,
    options:[
      {id:'giveBack',by:'lead',from:'big',zones:{rim:8,paint:2},beats:['trail','overplay','late'],weight:37,at:1.15,moves:[['lead',0,'shot','cut'],['wing',.1,S.top,'run']],passes:[['big',.2,'lead','bounce']]},
      {id:'swing',by:'wing',from:'big',zones:{above:1},beats:['tag','collapse'],weight:26,moves:[['wing',0,'shot','run'],['lead',0,S.lcor,'run']],passes:[['big',.3,'wing']]},
      {id:'drive',by:'big',zones:{rim:5,paint:3,mid:2},beats:['single'],weight:24,improvised:true,moves:[['big',0,'shot','drive'],['lead',0,S.lcor,'run'],['corner',.15,S.rslot,'run']]},
      {id:'kick',by:'corner',from:'big',zones:{corner:1},beats:['tag'],weight:13,moves:[['big',0,[790,368],'drive'],['corner',0,'shot','jog'],['lead',0,S.lcor,'run']],passes:[['big',.4,'corner']]},
    ],
  },
  fiveOutScreenAway: {
    name:'5-out pass and screen away',note:'Pass to the wing, screen away from the ball, then fill the open perimeter spot while the receiving cutter reads the screen.',
    starts:{lead:S.top,big:S.rwing,wing:S.lwing,corner:S.rcor,link:S.lcor},
    moves:[['lead',.45,[675,156],'run'],['wing',.95,[640,246],'cut',[660,210]],['lead',1.7,S.lwing,'run'],['link',.2,[868,61],'jog']],
    passes:[['lead',.25,'big']],screens:[['lead','wing',.7,1.55]],read:1.65,reader:'big',looks:{trail:28,under:22,cheat:14,switch:15,tag:13,late:8},weight:0,
    options:[
      {id:'catch',by:'wing',from:'big',zones:{above:7,mid:3},beats:['under','late'],weight:36,moves:[['wing',0,'shot','run'],['lead',0,S.lwing,'run']],passes:[['big',.25,'wing']]},
      {id:'curl',by:'wing',from:'big',zones:{rim:5,paint:4,mid:1},beats:['trail','cheat'],weight:28,moves:[['wing',0,'shot','cut',[754,250]],['lead',0,S.lwing,'run']],passes:[['big',.3,'wing','bounce']]},
      {id:'slip',by:'lead',from:'big',zones:{rim:7,paint:3},beats:['switch','late'],weight:19,improvised:true,moves:[['lead',0,'shot','cut'],['wing',0,S.top,'run']],passes:[['big',.3,'lead','bounce']]},
      {id:'kick',by:'corner',from:'big',zones:{corner:1},beats:['tag'],weight:17,moves:[['big',0,[784,352],'drive'],['corner',0,'shot','jog']],passes:[['big',.35,'corner']]},
    ],
  },
  fourOutMotion: {
    name:'4-out 1-in motion',note:'Four perimeter players exchange positions around a low-post anchor who relocates along the lane.',
    starts:{lead:S.lslot,big:S.rblk,wing:S.lwing,corner:S.rcor,link:S.rslot},
    moves:[['lead',.5,[808,248],'cut'],['link',.55,S.lslot,'run'],['corner',.5,S.rslot,'run'],['lead',1.55,S.rcor,'run',[893,350]],['big',.65,S.lblk,'slide']],
    passes:[['lead',.2,'wing']],screens:[],read:1.45,reader:'wing',looks:{single:25,trail:20,tag:25,overplay:17,late:13},weight:0,
    options:[
      {id:'giveBack',by:'lead',from:'wing',zones:{rim:8,paint:2},beats:['trail','late'],weight:25,moves:[['lead',0,'shot','cut'],['big',0,S.rblk,'slide']],passes:[['wing',.2,'lead','bounce']]},
      {id:'post',by:'big',from:'wing',zones:{rim:4,paint:6},beats:['single','late'],weight:34,moves:[['big',0,'shot','jog'],['lead',0,S.rcor,'run']],passes:[['wing',.25,'big']]},
      {id:'swing',by:'link',from:'wing',zones:{above:1},beats:['tag','overplay'],weight:24,moves:[['link',0,'shot','jog'],['lead',0,S.rcor,'run']],passes:[['wing',.35,'link']]},
      {id:'kick',by:'corner',from:'wing',zones:{above:7,corner:3},beats:['tag'],weight:17,moves:[['corner',0,'shot','jog'],['lead',0,S.rcor,'run']],passes:[['wing',.35,'corner']]},
    ],
  },
  continuityScreen: {
    name:'Continuity ball screen',note:'A wing screen leads to a roll and ball reversal; the second big offers a screen on the opposite side.',
    starts:{lead:[693,423],big:[770,354],wing:S.lwing,corner:S.rcor,link:[745,207]},
    moves:[['big',0,[700,367],'run'],['lead',.85,[743,304],'drive',[690,343]],['big',1.45,S.rblk,'cut'],['wing',1.1,[680,164],'run'],['link',1.55,[700,214],'run'],['wing',2.35,[750,252],'drive',[686,235]]],
    passes:[['lead',1.35,'wing']],screens:[['big','lead',.6,1.45],['link','wing',1.9,2.8]],read:2.9,reader:'wing',looks:pickLooks,weight:0,
    options:[
      {id:'roll',by:'link',from:'wing',zones:{rim:8,paint:2},beats:['hedge','late'],weight:33,moves:[['link',0,'shot','cut'],['big',0,S.rdunk,'slide']],passes:[['wing',.25,'link','bounce']]},
      {id:'drive',by:'wing',zones:{rim:6,paint:4},beats:['switch','late'],weight:24,moves:[['wing',0,'shot','drive'],['link',0,S.ldunk,'cut']]},
      {id:'pullUp',by:'wing',zones:{above:6,mid:4},beats:['drop','under'],weight:24,moves:[['wing',0,'shot','dribble'],['link',0,S.lblk,'cut']]},
      {id:'kick',by:'corner',from:'wing',zones:{corner:1},beats:['tag'],weight:19,moves:[['wing',0,[788,248],'drive'],['corner',0,'shot','jog']],passes:[['wing',.35,'corner']]},
      {id:'reject',by:'wing',zones:{rim:5,paint:3,mid:2},beats:['cheat'],weight:11,improvised:true,at:2.1,moves:[['wing',0,'shot','drive',[765,150]],['link',.2,S.lelb,'run']]},
    ],
  },

  chicagoAction: {
    name:'Chicago action',note:'A wing rises off a down screen into a hand-off from the elbow big.',
    starts:{lead:S.top,big:S.relb,wing:[866,425],corner:S.lcor,link:[800,460]},
    moves:[['big',0,[739,350],'jog'],['link',0,[812,416],'jog'],['wing',.6,[779,400],'cut',[830,445]],['wing',1.4,[733,372],'run'],['big',1.7,[747,369],'slide']],
    passes:[['lead',.45,'big'],['big',1.85,'wing','hand']],screens:[['link','wing',.5,1.25],['big','wing',1.65,2.3]],read:2.35,reader:'wing',looks:{under:19,drop:20,trail:15,late:12,hedge:10,switch:10,tag:9,collapse:5},weight:0,
    options:[
      {id:'pullUp',by:'wing',zones:{above:8,mid:2},beats:['under','drop'],weight:32,moves:[['wing',0,'shot','dribble']]},
      {id:'curl',by:'wing',zones:{rim:6,paint:4},beats:['trail','late'],weight:30,moves:[['wing',0,'shot','drive',[805,328]],['big',0,S.rdunk,'cut']]},
      {id:'roll',by:'big',from:'wing',zones:{rim:8,paint:2},beats:['hedge','switch'],weight:24,moves:[['big',0,'shot','cut']],passes:[['wing',.3,'big','bounce']]},
      {id:'kick',by:'corner',from:'wing',zones:{corner:1},beats:['tag','collapse'],weight:14,moves:[['corner',0,'shot','jog']],passes:[['wing',.3,'corner']]},
    ],
  },
  iversonCut: {
    name:'Iverson cut',note:'A guard crosses the two elbow screens to catch on the other wing before a high screen.',
    starts:{lead:S.top,big:S.relb,wing:S.lwing,corner:S.rcor,link:S.lelb},
    moves:[['wing',.35,[732,205],'cut'],['wing',1.15,[720,365],'cut',[702,273]],['wing',1.85,[704,422],'run'],['big',1.95,[737,403],'run'],['lead',1.9,S.lslot,'jog']],
    passes:[['lead',1.9,'wing']],screens:[['link','wing',.45,1.1],['big','wing',1.1,1.7],['big','wing',2.15,2.9]],read:2.95,reader:'wing',looks:{under:19,drop:20,trail:15,late:12,hedge:10,switch:10,tag:14},weight:0,
    options:[
      {id:'pullUp',by:'wing',zones:{above:6,mid:4},beats:['under','drop'],weight:34,moves:[['wing',0,'shot','dribble']]},
      {id:'drive',by:'wing',zones:{rim:6,paint:4},beats:['trail','late'],weight:30,moves:[['wing',0,'shot','drive',[795,360]],['big',0,S.rdunk,'cut']]},
      {id:'roll',by:'big',from:'wing',zones:{rim:8,paint:2},beats:['hedge','switch'],weight:24,moves:[['big',0,'shot','cut']],passes:[['wing',.25,'big','bounce']]},
      {id:'swing',by:'lead',from:'wing',zones:{above:1},beats:['tag'],weight:12,moves:[['lead',0,'shot','jog']],passes:[['wing',.3,'lead']]},
    ],
  },
  pistolAction: {
    name:'Pistol',note:'The lead advances along the side, a guard exchange sets up a quick ball screen and a big trails.',
    starts:{lead:[625,423],big:S.relb,wing:S.rwing,corner:S.lcor,link:S.lslot},
    moves:[['lead',0,[690,428],'dribble'],['wing',.35,[722,405],'run'],['lead',.85,[750,384],'cut'],['big',.9,[758,343],'run'],['wing',1.3,[726,365],'drive']],
    passes:[['lead',.65,'wing','hand']],screens:[['lead','wing',.7,1.25],['big','wing',1.25,2.15]],read:2.15,reader:'wing',looks:{trail:17,late:14,switch:16,under:15,drop:12,hedge:10,tag:10,collapse:6},weight:0,
    options:[
      {id:'drive',by:'wing',zones:{rim:8,paint:2},beats:['trail','late','switch'],weight:36,moves:[['wing',0,'shot','drive'],['big',0,S.rdunk,'cut']]},
      {id:'giveBack',by:'lead',from:'wing',zones:{above:6,mid:4},beats:['under','drop'],weight:29,moves:[['lead',0,'shot','run']],passes:[['wing',.25,'lead']]},
      {id:'roll',by:'big',from:'wing',zones:{rim:8,paint:2},beats:['hedge','tag'],weight:25,moves:[['big',0,'shot','cut']],passes:[['wing',.3,'big','bounce']]},
      {id:'kick',by:'corner',from:'wing',zones:{corner:1},beats:['collapse'],weight:10,moves:[['corner',0,'shot','jog']],passes:[['wing',.35,'corner']]},
    ],
  },
  ghostScreen: {
    name:'Ghost screen',note:'A wing shows an approach to the ball then slips away before making contact.',
    starts:{lead:S.top,big:S.rblk,wing:S.lwing,corner:S.rcor,link:S.lcor},
    moves:[['wing',0,[670,227],'run'],['lead',.65,[683,310],'dribble'],['wing',.9,[648,166],'cut'],['big',.9,S.rdunk,'slide'],['link',.2,[845,65],'jog']],
    passes:[],screens:[],read:1.5,reader:'lead',looks:{switch:28,under:19,hedge:17,late:15,single:12,tag:9},weight:0,
    options:[
      {id:'pop',by:'wing',from:'lead',zones:{above:1},beats:['switch','hedge','late'],weight:38,moves:[['wing',0,'shot','run']],passes:[['lead',.2,'wing']]},
      {id:'pullUp',by:'lead',zones:{above:8,mid:2},beats:['under','late'],weight:27,moves:[['lead',0,'shot','dribble']]},
      {id:'drive',by:'lead',zones:{rim:7,paint:3},beats:['single','switch'],weight:24,moves:[['lead',0,'shot','drive'],['big',0,S.rblk,'slide']]},
      {id:'kick',by:'corner',from:'lead',zones:{corner:1},beats:['tag'],weight:11,moves:[['corner',0,'shot','jog']],passes:[['lead',.25,'corner']]},
    ],
  },
  uclaCut: {
    name:'UCLA cut',note:'The passer cuts off the elbow back-screen as the wing looks for the return pass.',
    starts:{lead:S.top,big:S.relb,wing:S.rwing,corner:S.lcor,link:S.lwing},
    moves:[['big',0,[745,327],'jog'],['lead',.45,[726,303],'cut'],['lead',1.05,[837,283],'cut',[775,273]],['link',.5,S.lslot,'run']],
    passes:[['lead',.25,'wing']],screens:[['big','lead',.5,1.3]],read:1.4,reader:'wing',looks:{trail:26,overplay:20,tag:23,late:15,switch:16},weight:0,
    options:[
      {id:'giveBack',by:'lead',from:'wing',zones:{rim:9,paint:1},beats:['trail','overplay','late'],weight:48,moves:[['lead',0,'shot','cut']],passes:[['wing',.25,'lead','bounce']]},
      {id:'slip',by:'big',from:'wing',zones:{rim:6,paint:4},beats:['switch'],weight:22,moves:[['big',0,'shot','cut'],['lead',0,S.rcor,'run']],passes:[['wing',.25,'big']]},
      {id:'nail',by:'wing',zones:{mid:7,paint:3},beats:['tag'],weight:17,moves:[['wing',0,'shot','drive'],['lead',0,S.rcor,'run']]},
      {id:'swing',by:'link',from:'wing',zones:{above:1},beats:['tag'],weight:13,moves:[['link',0,'shot','jog']],passes:[['wing',.3,'link']]},
    ],
  },
  wedgeScreen: {
    name:'Wedge screen',note:'A second screener delays the big’s defender before the big arrives for a ball screen.',
    starts:{lead:S.top,big:S.rblk,wing:S.lwing,corner:S.rcor,link:S.lelb},
    moves:[['link',0,[794,346],'run'],['big',.65,[739,330],'cut',[782,310]],['big',1.45,[693,317],'run'],['lead',1.65,[748,363],'drive',[700,345]],['big',2.35,[822,285],'cut'],['link',1.6,S.relb,'jog']],
    passes:[],screens:[['link','big',.55,1.25],['big','lead',1.45,2.3]],read:2.55,reader:'lead',looks:{hedge:18,late:12,switch:15,trail:10,under:17,drop:20,tag:8},weight:0,
    options:[
      {id:'roll',by:'big',from:'lead',zones:{rim:9,paint:1},beats:['hedge','late','switch'],weight:40,moves:[['big',0,'shot','cut']],passes:[['lead',.25,'big','lob']]},
      {id:'drive',by:'lead',zones:{rim:6,paint:4},beats:['trail','late'],weight:26,moves:[['lead',0,'shot','drive'],['big',0,S.rdunk,'cut']]},
      {id:'pullUp',by:'lead',zones:{mid:7,above:3},beats:['under','drop'],weight:19,moves:[['lead',0,'shot','dribble']]},
      {id:'kick',by:'corner',from:'lead',zones:{corner:1},beats:['tag'],weight:15,moves:[['corner',0,'shot','jog']],passes:[['lead',.3,'corner']]},
    ],
  },
  putback: {
    name: 'Second chance', note: 'The rebounder goes straight back up, or finds a shooter before the defence can reset.',
    starts: { lead: [652, 250], big: [862, 306], wing: S.lwing, corner: S.rcor, link: [776, 196] },
    moves: [['big', 0, [858, 300], 'slide']],
    passes: [], screens: [], read: .35, reader: 'big', looks: { single: 34, collapse: 40, late: 26 }, weight: 0,
    options: [
      { id: 'putback', by: 'big', zones: { rim: 7, paint: 2 }, beats: ['single', 'late'], weight: 62, moves: [['big', 0, 'shot', 'jog'], ['lead', 0, [644, 262], 'jog']] },
      { id: 'kick', by: 'lead', from: 'big', zones: { above: 1 }, beats: ['collapse'], weight: 16, moves: [['lead', 0, 'shot', 'jog']], passes: [['big', .2, 'lead']] },
      { id: 'kick', by: 'corner', from: 'big', zones: { corner: 1 }, beats: ['collapse'], weight: 14, moves: [['corner', 0, 'shot', 'jog']], passes: [['big', .2, 'corner']] },
      { id: 'dump', by: 'link', from: 'big', zones: { rim: 5, paint: 3 }, beats: ['collapse'], weight: 8, improvised: true,
        moves: [['link', 0, 'shot', 'cut']], passes: [['big', .3, 'link', 'bounce']] },
    ],
  },
} as const satisfies Record<string, CourtPlan>;

export type CourtPlanId = keyof typeof courtPlans;
export const courtPlanIds = Object.keys(courtPlans) as CourtPlanId[];
export const courtPlan = (id: CourtPlanId): CourtPlan => courtPlans[id];

/** What happened before the play itself: the ball swung and came back, a cutter went through, or the lead tested the defence. */
export const openings = {
  swing: 'swung the ball and got it back', through: 'sent a cutter through the lane', probe: 'tested the defence and pulled it back out',
} as const;
export type Opening = keyof typeof openings;

/** How the possession began, which decides how much time there is to run anything. */
export const situations = ['break', 'early', 'set', 'late', 'again'] as const;
export type Situation = typeof situations[number];

/** The play as the match recorded it. `five` and `guards` are in the order of `parts`. */
export type RecordedPlay = {
  id: CourtPlanId;
  five: string[]; guards: string[];
  when: Situation;
  opening?: Opening;
  /** A play that was tried first and stopped. Late in the clock the ball then goes to one player. */
  first?: CourtPlanId;
  /** Which of the plan's options was taken. Missing when the ball was lost or a whistle went before anyone chose. */
  option?: number;
  /** What the defence showed, whether the player reading it saw it, and whether what they chose was an answer to it. */
  look?: Look; seen?: boolean; good?: boolean;
  /** Whether the last defender reached the shot in time. */
  cover?: 'in time' | 'late';
};

const five = (ids: unknown, all: readonly string[]) => Array.isArray(ids) && ids.length === 5 && new Set(ids).size === 5 && all.length === 5 && ids.every(id => all.includes(id));

/** A recorded play a court can draw, or nothing. Whatever is wrong with one, the match itself is still good. */
export function usablePlay(play: unknown, attack: readonly string[], defence: readonly string[], shooter?: string): RecordedPlay | undefined {
  const p = play as RecordedPlay | undefined;
  if (!p || typeof p !== 'object' || !Object.hasOwn(courtPlans, p.id) || !situations.includes(p.when)) return;
  if (!five(p.five, attack) || !five(p.guards, defence)) return;
  if (p.opening !== undefined && !Object.hasOwn(openings, p.opening)) return;
  if (p.first !== undefined && !Object.hasOwn(courtPlans, p.first)) return;
  if (p.look !== undefined && !Object.hasOwn(looks, p.look)) return;
  if (![p.seen, p.good].every(value => value === undefined || typeof value === 'boolean')) return;
  if (p.cover !== undefined && p.cover !== 'in time' && p.cover !== 'late') return;
  if (p.option !== undefined) {
    const option = Number.isInteger(p.option) ? courtPlan(p.id).options[p.option] : undefined;
    if (!option || (shooter !== undefined && p.five[parts.indexOf(option.by)] !== shooter)) return;
  }
  return p;
}

/** Plain words for what was recorded, for whoever wants to say it once the play is over. */
export function playSummary(play: RecordedPlay) {
  const plan = courtPlan(play.id), option = play.option === undefined ? undefined : plan.options[play.option];
  return {
    name: plan.name,
    look: play.look && looks[play.look],
    answer: option && answers[option.id],
    /** The play's own first choice, a later one, or something that was never drawn up. */
    choice: option && (option.improvised ? 'improvised' : play.option === 0 ? 'first' : 'later') as 'improvised' | 'first' | 'later' | undefined,
  };
}
