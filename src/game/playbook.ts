import type { Player, Position, RotationPlan } from '../types/basketball';
import { resolvedRole, type OffensiveRole, type ShotZone } from './playerSkills';
import { dutyLead, type StaffDepartment } from './staffDepartment';
import type { CourtPlanId } from './courtActions';
import { setPlays, type DefensiveStyle, type SetPlay, type TacticalSettings } from './tactics';

export type CoachPlayProfile = {
  name: string;
  style: 'Drive and kick' | 'Half-court organiser' | 'Run and space';
  preferredPlay: SetPlay;
  knowledge: number;
};

const sources = {
  spain: {name:'NBA Film Study — Spain action',url:'https://www.nba.com/news/film-study-key-plays-actions-2022-playoffs'},
  drag: {name:'NBA Film Study — double drag',url:'https://www.nba.com/news/schuhmann-film-study-boston-celtics'},
  stagger: {name:'Jr. NBA — screening reactions',url:'https://jr.nba.com/basketball-practice-plans/all-star/page/5/'},
  hammer: {name:'NBA Film Study — baseline hammer pass',url:'https://www.nba.com/news/schuhmann-film-study-denver-nuggets'},
  screen: {name:'Jr. NBA — pick-and-roll',url:'https://jr.nba.com/pick-and-roll/'},
  reads: {name:'Jr. NBA — guard and screen reads',url:'https://jr.nba.com/basketball-practice-plans/mvp/page/4/'},
  pass: {name:'USA Basketball — passing and spacing',url:'https://www.usab.com/news/2014/01/6-tips-to-polish-your-teams-passing'},
  cut: {name:'Jr. NBA — give-and-go',url:'https://jr.nba.com/give-and-go/'},
  post: {name:'USA Basketball — post entry',url:'https://www.usab.com/news/2014/01/point-guards-guide-to-feeding-the-post'},
  clinics: {name:'FIBA WABC — coaching clinics',url:'https://about.fiba.basketball/en/wabc-videos'},
  zone: {name:'USA Basketball — zone attack guidance',url:'https://www.usab.com/news/2014/07/ask-the-expert-reducing-turnovers'},
  chicago: {name:'Denver Nuggets — Chicago action',url:'https://www.nba.com/nuggets/news/julian-strawther-is-a-name-to-watch-there-are-a-lot-more-layers-to-my-game-2'},
  iverson: {name:'NBA Film Study — Iverson cut into pick-and-roll',url:'https://www.nba.com/news/film-study-sixers-hawks-game-7-preview'},
  pistol: {name:'NBA Film Study — sideline pistol action',url:'https://www.nba.com/news/film-study-jimmy-butler-shooting-good-combination-miami-heat'},
  ghost: {name:'Orlando Magic — ghost screen and pop',url:'https://www.nba.com/magic/news/orlando-magic-came-through-in-the-clutch-in-victory-over-milwaukee-bucks-20250309'},
  ucla: {name:'NBA Power Rankings Notebook — UCLA cut',url:'https://www.nba.com/news/power-rankings-notebook-2021-22-week-12'},
  wedge: {name:'NBA Film Study — wedge screen',url:'https://www.nba.com/news/film-study-ja-morant-grizzlies-paint'},
  advance: {name:'USA Basketball — leading the receiver',url:'https://www.usab.com/news/2014/01/3-tips-for-passing-with-touch'},
} as const;
type Note = { description: string; fit: string; plan: CourtPlanId; when: string; risk: string; source: typeof sources[keyof typeof sources] };
/** Coaching concepts are original game descriptions, with links to general coaching instruction.
 * The numerical weights are game tuning, not statistics supplied by the sources. */
export const playNotes: Record<SetPlay, Note> = {
  'Corner Kickout': { description: 'Put a creator on the ball and look for a corner catch.', fit: 'Lead Creator → Corner Spacer', plan:'driveAndKick',when:'Help defence collapses into the lane.',risk:'Poor spacing or late passes invite closeouts and turnovers.',source:sources.pass },
  'High Pick-and-Roll': { description: 'Run through a creator and target the rolling big near the basket.', fit: 'Lead Creator → Roll Big',plan:'highPickAndRoll',when:'A high ball screen forces two defenders to make a decision.',risk:'A switch or early tag can remove the roll; read the guard shot.',source:sources.screen },
  'Early Outlet': { description: 'Find a guard or wing early for a rim run or an above-the-break three.', fit: 'Lead Creator → PG, SG or SF',plan:'fastBreak',when:'A rebound or turnover creates a chance before the defence is set.',risk:'Rushed passes or forced numbers lose the ball.',source:sources.advance },
  'Side Pick-and-Roll': {description:'Use a wing ball screen with the near corner empty.',fit:'Creator → rolling big',plan:'sidePickAndRoll',when:'There is space to attack a side of the court.',risk:'Pressure can trap the ball near the sideline; reverse if crowded.',source:sources.reads},
  'Pick-and-Pop': {description:'The big screens then steps to the perimeter instead of rolling.',fit:'Creator → shooting PF/C',plan:'pickAndPop',when:'A dropping big leaves a shooter space.',risk:'A non-shooting big makes the pop less threatening.',source:sources.reads},
  'Dribble Hand-off': {description:'A wing runs up for a hand-off and attacks around the big.',fit:'Passing creator and moving guard/wing',plan:'handOff',when:'A trailing defender gives the receiver a step.',risk:'Switching or denying the hand-off can stall the action.',source:sources.clinics},
  'Give-and-Go': {description:'Pass, cut into space and look for the return pass.',fit:'Creator and mobile guard/wing',plan:'giveAndGo',when:'The defender watches the ball instead of the cutter.',risk:'Help defence or a crowded lane removes the return pass.',source:sources.cut},
  'Pin-down': {description:'Use an off-ball down screen to free a shooter coming up.',fit:'Passer → shooting guard/wing',plan:'pinDown',when:'A defender trails or loses the off-ball assignment.',risk:'A switch or top-lock can remove the catch; curl or slip.',source:sources.clinics},
  'Flare Screen': {description:'Reverse the ball and use a screen to free the far-side shooter.',fit:'Passer → perimeter guard/wing',plan:'flareScreen',when:'Defenders overhelp toward the ball.',risk:'Longer passing lanes invite interceptions or a hard closeout.',source:sources.clinics},
  'Backdoor Cut': {description:'Feed a strong passer and send the denied wing to the basket.',fit:'Passing creator and cutting guard/wing',plan:'backdoor',when:'An opponent overplays the passing lane.',risk:'If the rim is protected, hold or reverse the ball.',source:sources.cut},
  'Post Split': {description:'Enter the ball to a big while perimeter players cut around the post.',fit:'Entry passer → PF/C',plan:'postUp',when:'There is a productive interior mismatch or a passing big.',risk:'A double-team can force a turnover; look for the release pass.',source:sources.post},
  'Isolation': {description:'Clear space for one ball-handler to attack their defender.',fit:'Single Lead Creator, with teammates spacing',plan:'isolation',when:'A creator has a favourable matchup or limited clock.',risk:'Help and strong on-ball defence can force difficult shots.',source:sources.clinics},
  'Horns': {description:'Start with two frontcourt players at the elbows and wide corners.',fit:'Creator → mobile frontcourt player',plan:'horns',when:'Reliable screeners can roll or pop after the first read.',risk:'Weak passing or shooting from the elbows reduces the options.',source:sources.clinics},
  'Zone Flash': {description:'Show a passer in the high post and read the back line.',fit:'Creator and passing PF/C',plan:'zoneFlash',when:'Against zone defence only.',risk:'A congested middle or poor passing invites deflections.',source:sources.zone},
  'Zone Overload': {description:'Shift the zone with reversals, a baseline cutter and extra passes.',fit:'Creator → perimeter spacer',plan:'zoneOverload',when:'Against zone defence only.',risk:'Slow reversal gives the zone time to recover.',source:sources.zone},
  'Spain Pick-and-Roll': {description:'Back-screen the roller’s defender while a third player lifts outside.',fit:'Creator, rolling big and perimeter shooter',plan:'spainPickAndRoll',when:'Help defenders commit to the ball screen.',risk:'Three-player coordination and timing are demanding; switching can disrupt it.',source:sources.spain},
  'Double Drag': {description:'Run consecutive high ball screens, with one big rolling and the other spacing.',fit:'Creator and two mobile screeners',plan:'doubleDrag',when:'The defence has not settled its high-screen coverage.',risk:'Two mistimed screens crowd the handler.',source:sources.drag},
  'Stagger Screens': {description:'A shooter uses two successive off-ball screens before catching or curling.',fit:'Passer, shooter and two screeners',plan:'staggerScreen',when:'The shooter’s defender trails the first screen.',risk:'Switching and denying the route can remove the catch.',source:sources.stagger},
  'High-Low Post': {description:'Pass through the high post and look for a low-post seal.',fit:'Passing frontcourt player and strong interior finisher',plan:'highLow',when:'The interior defender is behind a teammate with position.',risk:'Fronting or crowded help can intercept the entry.',source:sources.post},
  'Hammer': {description:'Drive baseline while a weak-side screen opens the opposite corner.',fit:'Baseline creator and corner shooter',plan:'hammer',when:'Help collapses on a baseline drive.',risk:'The cross-court pass is difficult under pressure.',source:sources.hammer},
  'Chicago Action': {description:'A wing climbs off a down screen, then takes a hand-off from the big.',fit:'Shooting wing with a passing big',plan:'chicagoAction',when:'A trailing defender has to navigate a second action.',risk:'Switching both exchanges can stop the shooter; read the cutter or roll.',source:sources.chicago},
  'Iverson Cut': {description:'A guard crosses the elbows off two off-ball screens before receiving into a ball screen.',fit:'Mobile scoring guard, two usable screeners',plan:'iversonCut',when:'Ball denial makes a stationary wing catch difficult.',risk:'Switching or top-locking the cross-court cut can disrupt the entry.',source:sources.iverson},
  'Pistol': {description:'A guard-to-guard side exchange leads to a quick sideline ball screen.',fit:'Two creators or a guard and moving wing',plan:'pistolAction',when:'Early offence has a clear side of the floor.',risk:'A sideline trap or defender under the screen reduces the drive.',source:sources.pistol},
  'Ghost Screen': {description:'A perimeter spacer approaches as if screening, then slips outside without contact.',fit:'Creator and credible perimeter shooter',plan:'ghostScreen',when:'Switch-heavy coverage anticipates a real ball screen.',risk:'Disciplined defenders can stay attached; the handler may need to reset.',source:sources.ghost},
  'UCLA Cut': {description:'Pass to the wing, then the passer cuts off an elbow back-screen toward the rim.',fit:'Mobile lead guard and passing wing',plan:'uclaCut',when:'Defenders watch the wing entry rather than the cutter.',risk:'A low help defender can close the lane before the return pass.',source:sources.ucla},
  'Wedge Screen': {description:'A teammate screens the big’s defender before the big runs up to screen for the ball.',fit:'Creator, rolling big and second screener',plan:'wedgeScreen',when:'An aggressive big wants to arrive early to contain the ball.',risk:'Poor timing lets defenders switch or recover before the roll.',source:sources.wedge},
  'Press Break': {description:'Advance with a central outlet and wide passing options.',fit:'Secure passer and fast guard/wing',plan:'pressBreak',when:'Against pressure defence only; use available space.',risk:'Holding the ball or forcing a pass toward a trap is costly.',source:sources.advance},
};

export const usesPlayPair = (play: SetPlay | undefined) => play !== 'Isolation';
export function applicableSetPlay(play: SetPlay | undefined, defence: DefensiveStyle) {
  if ((play === 'Zone Flash' || play === 'Zone Overload') && defence !== 'Zone') return undefined;
  if (play === 'Press Break' && defence !== 'Press') return undefined;
  return play;
}

export function playbookCall(value: unknown): SetPlay | undefined {
  return setPlays.find((play) => value === play);
}

export function coachPlayProfile(department?: StaffDepartment): CoachPlayProfile {
  const { member } = dutyLead(department, 'lineup');
  const name = member.name;
  const knowledge = Number.isFinite(member.tacticalKnowledge) ? member.tacticalKnowledge : 0;
  if (member.role === 'Offensive Coordinator') return { name, knowledge, style: 'Drive and kick', preferredPlay: 'Corner Kickout' };
  if (member.personality === 'Youth Focused') return { name, knowledge, style: 'Run and space', preferredPlay: 'Early Outlet' };
  return { name, knowledge, style: 'Half-court organiser', preferredPlay: 'High Pick-and-Roll' };
}

function receiverFits(play: SetPlay, role: OffensiveRole, position: Position) {
  if (play === 'Ghost Screen') return role==='Corner Spacer'||position==='SG'||position==='SF';
  if (play === 'Wedge Screen') return role==='Roll Big';
  if (play === 'Chicago Action'||play==='Iverson Cut') return position==='SG'||position==='SF';
  if (play === 'Pistol'||play==='UCLA Cut') return position==='PG'||position==='SG'||position==='SF';
  if (play === 'Corner Kickout') return role === 'Corner Spacer';
  if (play === 'High Pick-and-Roll') return role === 'Roll Big';
  if (play === 'Side Pick-and-Roll' || play === 'Spain Pick-and-Roll' || play === 'Double Drag') return role === 'Roll Big';
  if (play === 'Pick-and-Pop' || play === 'Post Split' || play === 'Horns' || play === 'Zone Flash' || play === 'High-Low Post') return position === 'PF' || position === 'C';
  if (play === 'Zone Overload' || play === 'Hammer') return role === 'Corner Spacer' || position === 'SG' || position === 'SF';
  if (play === 'Isolation') return role === 'Lead Creator';
  return position === 'PG' || position === 'SG' || position === 'SF';
}
function zoneFits(play: SetPlay, zone: ShotZone) {
  if (play === 'Chicago Action'||play==='Iverson Cut') return zone==='above'||zone==='mid';
  if (play === 'Ghost Screen') return zone==='above'||zone==='corner';
  if (play === 'Pistol') return zone==='rim'||zone==='above';
  if (play === 'UCLA Cut'||play==='Wedge Screen') return zone==='rim'||zone==='paint';
  if (play === 'Corner Kickout' || play === 'Hammer') return zone === 'corner';
  if (play === 'High Pick-and-Roll') return zone === 'rim' || zone === 'paint';
  if (play === 'Early Outlet') return zone === 'rim' || zone === 'above';
  if (play === 'Pick-and-Pop' || play === 'Pin-down' || play === 'Flare Screen' || play === 'Stagger Screens') return zone === 'above' || zone === 'mid';
  if (play === 'Dribble Hand-off' || play === 'Horns' || play === 'Isolation') return zone === 'rim' || zone === 'above' || zone === 'mid';
  if (play === 'Zone Overload') return zone === 'above' || zone === 'corner';
  if (play === 'Zone Flash') return zone === 'mid' || zone === 'paint';
  return zone === 'rim' || zone === 'paint';
}

export function playHandlerWeight(play: SetPlay | undefined, role: OffensiveRole) {
  return play && role === 'Lead Creator' ? 1.5 : 1;
}
export function playShooterWeight(play: SetPlay | undefined, role: OffensiveRole, position: Position) {
  if (!play || !receiverFits(play, role, position)) return 1;
  return play === 'Early Outlet' ? 1.65 : play === 'Corner Kickout' || play === 'High Pick-and-Roll' ? 2.2 : 1.55;
}
export function playZoneWeight(play: SetPlay | undefined, zone: ShotZone) {
  if (!play) return 1;
  return zoneFits(play, zone) ? (play === 'Corner Kickout' ? 2.35 : play === 'High Pick-and-Roll' ? 2.05 : play === 'Early Outlet' ? 1.8 : 1.5) : 1;
}

export function playExecutionEdge(
  play: SetPlay | undefined, coach: CoachPlayProfile | undefined,
  handlerRole: OffensiveRole, shooterRole: OffensiveRole, shooterPosition: Position,
  zone: ShotZone, distinctPlayers: boolean,
) {
  if (!play || coach?.preferredPlay !== play || !Number.isFinite(coach.knowledge) || !distinctPlayers
    || handlerRole !== 'Lead Creator' || !receiverFits(play, shooterRole, shooterPosition) || !zoneFits(play, zone)) return 0;
  return .025 * Math.max(0, Math.min(1, (coach.knowledge - 50) / 45));
}

export function findResolvedPlayPair<T>(play: SetPlay, players: readonly T[], describe: (player: T) => {
  id: string; role: OffensiveRole; position: Position;
}) {
  if (!usesPlayPair(play)) return undefined;
  const candidates = players.map((player) => ({ player, ...describe(player) }));
  for (const handler of candidates) {
    if (handler.role !== 'Lead Creator') continue;
    const receiver = candidates.find((entry) => entry.id !== handler.id && receiverFits(play, entry.role, entry.position));
    if (receiver) return { handler: handler.player, receiver: receiver.player };
  }
  return undefined;
}

export function livePlayPair(play: SetPlay, roster: Player[], five: readonly string[], tactics: TacticalSettings, respectPreference = false) {
  const players = five.flatMap((id) => {
    const player = roster.find((entry) => entry.id === id);
    return player ? [player] : [];
  });
  return playerPlayPair(play, players, tactics, respectPreference);
}

function playerPlayPair(play: SetPlay, players: Player[], tactics: TacticalSettings, respectPreference: boolean) {
  return findResolvedPlayPair(play, players, (player) => ({
    id: player.id, role: resolvedRole(player, tactics.playerRoles?.[player.id],respectPreference), position: player.position,
  }));
}

export function findPlayPair(play: SetPlay, players: Player[], tactics: TacticalSettings, rotation: RotationPlan, respectPreference = false) {
  const plannedMinutes = new Map(rotation.map(({ playerId, minutes }) => [playerId, minutes]));
  const eligible = players.filter(({ id, injury }) => (plannedMinutes.get(id) ?? 0) > 0 && !injury)
    .sort((a, b) => (plannedMinutes.get(b.id) ?? 0) - (plannedMinutes.get(a.id) ?? 0));
  return playerPlayPair(play, eligible, tactics, respectPreference);
}
