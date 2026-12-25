import { readLocalPreference, writeLocalPreference } from './localSave';

export const GUIDE_PREFERENCE = 'hardwood-career-guide-v1';
export type GuidePreference = 'pending' | 'dismissed';
export function guidePreference(): GuidePreference | null {
  const stored = readLocalPreference(GUIDE_PREFERENCE);
  return stored === 'pending' || stored === 'dismissed' ? stored : null;
}
export function setGuidePreference(value: GuidePreference) { writeLocalPreference(GUIDE_PREFERENCE, value); }

export type GuideScreen = 'Dashboard' | 'Inbox' | 'GM Office' | 'Roster' | 'Dressing room' | 'Development' | 'Training' | 'Tactics' |
  'Transfer market' | 'Free Agents' | 'Trade Centre' | 'College Basketball' | 'Draft Room' | 'Contracts' | 'Contract Offers' |
  'Board & Finance' | 'Arena Management' | 'Staff' | 'Schedule' | 'Results' | 'League' | 'Argentine cup' | 'Playoffs' | 'Summary' | 'Analytics';

type Topic = { title: string; screen?: GuideScreen; description: string; next: string; nablOnly?: boolean; aplCupOnly?:boolean };
export const helpTopics: readonly Topic[] = [
  { title: 'Dashboard', screen: 'Dashboard', description: 'Your daily hub shows the calendar, upcoming match and club priorities. The Advance action moves the career forward. Coach Live lets you watch and manage a game; Quick Sim resolves it without the live view.', next: 'Check your next fixture and set the opening lineup before choosing how to play.' },
  { title: 'Inbox', screen: 'Inbox', description: 'Club messages, offers, reports and decisions arrive here. Open a message to read its details and respond when a decision is available.', next: 'Read outstanding decisions before advancing the day.' },
  { title: 'GM Office', screen: 'GM Office', description: 'Review your club position, finances and supporter, board and squad confidence. Some decisions can improve one measure while hurting another.', next: 'Review confidence and your board expectations before committing money.' },
  { title: 'Roster', screen: 'Roster', description: 'Your squad list includes positions and individual player profiles. Overall (OVR) describes current ability and potential (POT) an estimated ceiling; current form and fatigue matter too.', next: 'Open a player profile to inspect attributes and recent performance.' },
  { title: 'Dressing room', screen: 'Dressing room', description: 'Talk to players about concerns and relationships. Replies and promises can affect morale, trust and the squad atmosphere.', next: 'Read a player’s request before replying; avoid promises you cannot deliver.' },
  { title: 'Development', screen: 'Development', description: 'Follow players’ progress and recorded development changes. Young players can improve, but results depend on the player and their environment.', next: 'Identify a prospect worth developing and check their progress over time.' },
  { title: 'Training', screen: 'Training', description: 'Plan training and workload around the schedule. Staff, recovery, injuries and fatigue affect preparation.', next: 'Review the calendar and avoid heavy training immediately before a game.' },
  { title: 'Tactics', screen: 'Tactics', description: 'Lineup shows your five starters on court, ordered bench and reserves. Select two players to swap, or rank the bench. Manual minutes and Instructions let you set rotation minutes, pace, offence, defence and a set play.', next: 'Check the total minutes and fatigue warnings before the next game.' },
  { title: 'Transfer market', screen: 'Transfer market', description: 'Search players and staff, shortlist targets and review loans or deals. Unknown external players have limited scouting information. Geographical scouting and named reports improve your knowledge as your career advances.', next: 'Open Player directory or Scouting, then check availability, budget and estimated attributes before approaching someone.' },
  { title: 'Free Agents', screen: 'Free Agents', description: 'Explore unsigned players and begin negotiations. A signing must fit payroll and roster rules, even if no transfer fee is required.', next: 'Compare age, position, scouting knowledge and wage demands with your squad needs.' },
  { title: 'Trade Centre', screen: 'Trade Centre', description: 'Evaluate and negotiate player swaps where the league rules allow them. Offers are separate from completed transactions.', next: 'Read the proposed exchange and any restrictions before confirming.' },
  { title: 'College Basketball', screen: 'College Basketball', nablOnly: true, description: 'Explore the college pathway for the North American league, including prospects who can enter the draft.', next: 'Review prospects before deciding how to use your draft opportunities.' },
  { title: 'Draft Room', screen: 'Draft Room', nablOnly: true, description: 'Review draft prospects, picks and applicable draft events in the North American career. Availability depends on the league calendar.', next: 'Use scouting and roster needs to plan ahead of draft decisions.' },
  { title: 'Contracts', screen: 'Contracts', description: 'Manage current player deals, expiry dates, wages and eligible renewals or releases. A contract decision changes both payroll and squad planning.', next: 'Identify expiring contracts and decide who is worth retaining.' },
  { title: 'Contract Offers', screen: 'Contract Offers', description: 'Review active negotiations and terms. An offer is not a signed contract until it has been agreed and completed.', next: 'Read the response and confirm only when the deal fits your plans.' },
  { title: 'Board & Finance', screen: 'Board & Finance', description: 'Review club budgets, payroll, transfer finances, board decisions and available arena or sponsor opportunities. Revenue and costs matter over the whole season.', next: 'Check committed wages and available funds before signing players or upgrading facilities.' },
  { title: 'Arena Management', screen: 'Arena Management', description: 'Review your home venue, permanent upgrades, event nights, funding and staged construction; manage club kits in the adjacent tab. Large projects take time and budget.', next: 'Choose facilities that suit the venue class, compare construction costs and timelines before committing.' },
  { title: 'Staff', screen: 'Staff', description: 'Review employees, vacancies, candidates and staff responsibilities. Your appointments affect preparation, scouting and player support.', next: 'Compare staff strengths, responsibilities and wage costs before hiring.' },
  { title: 'Schedule', screen: 'Schedule', description: 'See the fixture calendar and upcoming opponents. Training and recovery can be planned between games.', next: 'Identify congested weeks and schedule rest when needed.' },
  { title: 'Results', screen: 'Results', description: 'Review finished games, scores, player statistics and available replays or coach reports. These help you diagnose what happened in the simulation.', next: 'After your first match, inspect the result and see where your team struggled.' },
  { title: 'League', screen: 'League', description: 'Compare standings, form and other teams in your competition. League and promotion structures differ by country and season.', next: 'Check position and your board target, rather than looking only at wins.' },
  { title: 'Argentine cup', screen: 'Argentine cup', aplCupOnly:true, description:'The top four Argentine clubs after the first 17 league games qualify for a separate neutral-venue cup. The bracket and date cannot be skipped; regular standings remain unchanged by cup results.', next:'Open the cup workbench when the calendar stops at its checkpoint. Choose Coach Live or Quick Sim for your club, or simulate the other fixtures.' },
  { title: 'Playoffs', screen: 'Playoffs', description: 'Follow postseason qualification and brackets where your competition has them. Playoff availability and structure depend on league rules.', next: 'Review qualification and the upcoming series when the regular season ends.' },
  { title: 'Summary', screen: 'Summary', description: 'Review the season’s outcomes, performance and available rollover decisions.', next: 'Check the year’s results and squad needs before starting a new season.' },
  { title: 'Analytics', screen: 'Analytics', description: 'Inspect available statistical trends and performance analysis to help diagnose squad strengths and weaknesses.', next: 'Compare the statistics with actual game results before changing your tactics.' },
  { title: 'Phone, email and world news', description: 'The phone at the top of your club screen opens contacts, texts, email and news. Fictional stories, player opinions and rumours may need verification before you respond.', next: 'Open Phone or Inbox to find a conversation; distinguish confirmed information from speculation.' },
  { title: 'Live matches', description: 'Choose Coach Live to watch plays or highlights with 2D or supported 3D graphics. Playback speed changes the presentation, not the final game rules. Tactical changes apply to the next simulated minute; pause for substitutions.', next: 'Watch one minute, change a tactic or pause to review your lineup.' },
  { title: 'Saving, display and controls', description: 'Your career is saved locally. Settings let you adjust interface layout, text size, sound and motion; Export Save makes a backup. Your browser must support WebGL 2 for 3D, but 2D uses the same match simulation.', next: 'Choose a readable layout and export a backup before switching devices.' },
];

export const walkthrough: readonly Topic[] = [
  { title: 'Welcome, manager', description: 'You run a fictional basketball club: prepare your squad, manage staff and money, and decide how to play each fixture. The tutorial is optional and never changes your save.', next: 'Use Next to learn the workflow, or Skip tutorial to start playing.' },
  { title: 'Your day and club', screen: 'Dashboard', description: 'Dashboard is your daily hub. The calendar shows what is coming up; Advance moves time forward. Inbox and the phone surface conversations, offers and decisions.', next: 'Check the next match and your club priorities before advancing.' },
  { title: 'Build your starting five', screen: 'Tactics', description: 'Roster is where you inspect players. In Tactics, arrange five starters on court, order the bench and reserves, then adjust minutes or instructions. Training and Development help prepare your players.', next: 'Check the rotation and rest tired players.' },
  { title: 'Recruit within your budget', screen: 'Transfer market', description: 'Transfer market, Free Agents and Trade Centre provide different recruitment routes. Scouts improve uncertain external player knowledge. Contracts and Contract Offers track your commitments.', next: 'Find a position your squad needs. Review scouting, wages and transfer rules before bidding.' },
  { title: 'Look after the whole club', screen: 'GM Office', description: 'GM Office shows confidence and club status. Staff influence preparation and recruitment; Board & Finance shows your resources. Dressing room lets you deal with player concerns.', next: 'Check board targets, wage room and squad morale before making major decisions.' },
  { title: 'Play your first match', screen: 'Dashboard', description: 'Coach Live offers full play, highlights and tactical decisions; Quick Sim avoids the live presentation. Use the 2D court if your browser cannot draw 3D.', next: 'Choose a match option when ready. Results and Analytics help review the performance.' },
  { title: 'Build your career', screen: 'League', description: 'Use Schedule, League, Playoffs and Summary to follow a season; competition rules differ. Settings includes display options and save export. Reopen Tutorial & help whenever you need a reminder.', next: 'Finish the tutorial and explore at your own pace.' },
];

export function chapterForScreen(screen: string, topics: readonly Topic[]) {
  return topics.findIndex(topic => topic.screen === screen);
}
export function topicsForLeague(isNabl: boolean,hasAplCup=false) {
  return helpTopics.filter(topic => (isNabl || !topic.nablOnly) && (hasAplCup || !topic.aplCupOnly));
}
