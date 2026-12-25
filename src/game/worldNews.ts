import { socialState, type SocialStory } from './worldSocial';
import { transferMoves } from './transferBook';
import { councilDecisions, tallyCouncil } from './nablCouncil';
import { allStockClubs, competitions, fixturesForLeague, type LeagueKey } from '../data/competitions';
import { collegeTeams } from '../data/collegeTeams';
import type { Fixture, Team } from '../types/basketball';
import type { CareerHistory, FreeAgentEntry } from '../types/careerSave';
import type { CollegeGame } from './collegeCompetition';
import type { IberianMove } from './iberianPyramid';
import { seededDrawKey } from './competitionRules';
import { stockStrength, worldFixtureScore } from './worldScoreModel';
import { supportFacilities, venueClasses } from './arenaDevelopment';
import { fixtureDate } from './fixtureCalendar';

type WorldNewsHistory = Pick<CareerHistory, 'iberianLastMovement' | 'iberianPyramid' |
  'collegeBasketball' | 'nablDraftArchive' | 'formerManagedClubs' | 'nablCouncil' | 'transferMarket' | 'portraitCohort' | 'worldSocial' | 'arenas' | 'rivalVenueDevelopment'>;

type WorldScore = {
  id: string; league: LeagueKey; competition: string; region: string; round: number; season: number;
  home: string; away: string; homeScore: number; awayScore: number;
};

export type WorldNews = {
  stories?: SocialStory[];
  scoreboard: WorldScore[];
  transfers?: { id: string; player: string; from: string; to: string; loan: boolean; season: number }[];
  council?: { season: number; effectiveSeason: number; passed: boolean; yes: number; no: number };
  movements: { id: string; club: string; direction: 'Promoted' | 'Relegated'; destination: string; season: number }[];
  marketLeads: { id: string; name: string; formerClub: string; location: string; departure: 'Released' | 'Expired'; season?: number }[];
  collegeLeads: { id: string; name: string; school: string; points: number; rebounds: number; assists: number; season: number }[];
};

type WorldNewsInput = {
  history: WorldNewsHistory;
  team: Pick<Team, 'id' | 'name' | 'nation'>;
  league: LeagueKey;
  season: number;
  eligibleMarket?: readonly FreeAgentEntry[];
  collegeSeed?: number;
  worldSeed?: number;
  worldProgress?: number;
};

const clubsById = new Map(allStockClubs.map(club => [club.id, { name: club.name, nation: club.nation }]));
const iberianIds = new Set([...competitions.IBL.teams, ...competitions.IB2.teams].map(({ id }) => id));
const isTier = (tier: unknown): tier is 'IBL' | 'IB2' => tier === 'IBL' || tier === 'IB2';
const validStat = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const byName = (a: string, b: string) => a.localeCompare(b, 'en-GB');

// Up to one sampled fixture in each region. The Iberian divisions have their
// own save-backed rollover; never generate an alternative scoreboard for either.
const headlineLeagues: readonly (readonly LeagueKey[])[] = [
  ['NABL', 'BPL', 'APL'], ['FPL', 'GBL', 'TSL'], ['JPL', 'KPL', 'CPL'], ['OPS'],
];

/** This isolated score model cannot consume managed match RNG, record results,
 * award trophies, move players, or generate an outside league table. */
export function worldScoreboard(managedLeague: LeagueKey, season: number, seed: number | undefined, progress: number | undefined): WorldScore[] {
  if (!Number.isSafeInteger(season) || season < 1 || seed === undefined || !Number.isSafeInteger(seed) ||
    progress === undefined || !Number.isFinite(progress) || progress <= 0) return [];
  const elapsed = Math.min(1, progress);
  return headlineLeagues.flatMap(pool => {
    const league = pool.find(key => key !== managedLeague);
    if (!league) return [];
    const competition = competitions[league];
    const rounds = new Map<number, Fixture[]>();
    for (const fixture of fixturesForLeague(league, season)) {
      const fixtures = rounds.get(fixture.round);
      if (fixtures) fixtures.push(fixture);
      else rounds.set(fixture.round, [fixture]);
    }
    const roundNumbers = [...rounds.keys()].sort((a, b) => a - b);
    if (!roundNumbers.length) return [];
    const round = roundNumbers[Math.max(0, Math.floor(elapsed * roundNumbers.length) - 1)];
    const slate = rounds.get(round)!;
    const fixture = slate[seededDrawKey(`${seed}:${season}:${league}`, `world-headline:${round}`) % slate.length];
    const home = competition.teams.find(team => team.id === fixture.homeTeamId);
    const away = competition.teams.find(team => team.id === fixture.awayTeamId);
    if (!home || !away) return [];
    const { homeScore, awayScore } = worldFixtureScore(league, season, seed, fixture, stockStrength(home), stockStrength(away));
    return [{ id: fixture.id, league, competition: competition.title, region: competition.region, round, season,
      home: home.name, away: away.name, homeScore, awayScore }];
  });
}

/** Display save-backed events and separately marked sampled scores. Never return private player fields. */
export function worldNews({ history, team, league, season, eligibleMarket = [], collegeSeed, worldSeed, worldProgress }: WorldNewsInput): WorldNews {
  const news: WorldNews = { scoreboard: worldScoreboard(league, season, worldSeed, worldProgress),
    movements: [], marketLeads: [], collegeLeads: [], stories: socialState(history).stories.filter(s=>s.season<=season).slice(0,80) };
  // Announcements are derived only from actual signed AI projects, not predicted results.
  const venueLedger=history.rivalVenueDevelopment;
  if(venueLedger?.version===1 && venueLedger.through===season-1) {
    const announcements:SocialStory[]=Object.entries(venueLedger.clubs).flatMap(([clubId,record])=>{
      const project=history.arenas?.[clubId]?.site?.project;
      const name=history.formerManagedClubs?.[clubId]?.name??clubsById.get(clubId)?.name;
      if(!name||record.lastProjectSeason!==venueLedger.through||project?.stage!=='building'||!venueClasses[project.target]||!Number.isSafeInteger(project.deadline)||project.deadline<0||project.deadline>3_000_000)return [];
      const details=(project.quote?.facilities??[]).map(key=>supportFacilities[key]?.name).filter(Boolean).join(', ');
      const planned=project.retrofit?details:venueClasses[project.target].name+(details?' with '+details:'');
      if(!planned)return [];
      return [{id:`venue:${season}:${clubId}`,season,kind:'official' as const,clubId,title:`${name} announce venue investment`,author:`${name} · Club news`,body:`The board has signed a project for ${planned.toLowerCase()}. Construction is scheduled to finish ${fixtureDate(project.deadline,true)}; the current venue remains in use until then.`}];
    }).slice(0,8);
    if(announcements.length)news.stories=[...announcements,...(news.stories??[])].slice(0,80);
  }
  // A connected fictional reporter can hear that a club has made an approach.
  // Never publish its private terms, status, medical information or final consent.
  const offer=history.transferMarket?.offer;
  if(offer?.playerName&&worldSeed!==undefined&&seededDrawKey(`${worldSeed}:${season}`,`insider:${offer.id}:${offer.playerId}`)%3!==0){
    news.stories=[{id:`insider:${season}:${offer.id}:${offer.playerId}`,season,kind:'rumour' as const,title:'Insider report: club monitoring player',author:'Cameron Vale · League Wire',body:`Sources indicate ${team.name} has been exploring interest in ${offer.playerName}. No deal has been confirmed and the approach may not lead to a transfer.`},...(news.stories??[])];
  }
  // Publish only registrations. Wages, promises, medicals and rival bids stay in the office.
  const moves = transferMoves(history, season).filter(m => m.season === season).slice(-6).reverse();
  if (moves.length) news.transfers = moves.map(m => ({
    id: m.playerId, player: m.playerName, from: m.fromName, to: m.toName, loan: m.kind === 'loan', season: m.season,
  }));
  const decision = councilDecisions(history.nablCouncil).find(row => row.season <= season);
  if (decision) news.council = { season: decision.season, effectiveSeason: decision.effectiveSeason, ...tallyCouncil(decision) };
  const stored = history.iberianLastMovement, membership = history.iberianPyramid;
  if (stored && membership?.season === stored.season + 1 && stored.season >= 1 && stored.season < season &&
    Array.isArray(stored.moves) && Array.isArray(membership.IBL) && Array.isArray(membership.IB2)) {
    for (const move of stored.moves as readonly IberianMove[]) {
      if (!move || !isTier(move.from) || !isTier(move.to) || move.from === move.to || !iberianIds.has(move.clubId) ||
        !membership[move.to].includes(move.clubId) || membership[move.from].includes(move.clubId)) continue;
      const club = move.clubId === team.id ? team.name :
        history.formerManagedClubs?.[move.clubId]?.name ?? clubsById.get(move.clubId)!.name;
      const direction = move.to === 'IBL' ? 'Promoted' : 'Relegated';
      if (!news.movements.some(row => row.id === move.clubId))
        news.movements.push({ id: move.clubId, club, direction, destination: competitions[move.to].title, season: membership.season });
      if (news.movements.length >= 4) break;
    }
  }

  const seen = new Set<string>();
  for (const entry of eligibleMarket) {
    const { player, departure, rivalDepartureSeason } = entry;
    const club = departure?.clubId ? clubsById.get(departure.clubId) : undefined;
    if (!departure || !club?.nation || club.nation === team.nation || departure.clubId === team.id ||
      (departure.kind !== 'Released' && departure.kind !== 'Expired') ||
      !player?.id || !player.name || seen.has(player.id)) continue;
    seen.add(player.id);
    news.marketLeads.push({ id: player.id, name: player.name, formerClub: departure.club || club.name,
      location: club.nation, departure: departure.kind,
      ...(validStat(rivalDepartureSeason) && rivalDepartureSeason > 0 && rivalDepartureSeason <= season ? { season: rivalDepartureSeason } : {}) });
  }
  news.marketLeads.sort((a, b) => (b.season ?? 0) - (a.season ?? 0) || byName(a.name, b.name) || byName(a.id, b.id));
  news.marketLeads = news.marketLeads.slice(0, 5);

  const college = history.collegeBasketball;
  if (league !== 'NABL' || !college || collegeSeed === undefined || !Number.isSafeInteger(collegeSeed) ||
      !Number.isSafeInteger(college.season) || college.season < 1 || college.season > season ||
      !Array.isArray(college.games) || !college.games.length) return news;
  const departures = (history.nablDraftArchive ?? []).flatMap(draft => [...new Set([
    ...draft.selections.map(({ playerId }) => playerId), ...(draft.entryDepartures ?? []),
  ])].map(playerId => ({ playerId, season: draft.season })));
  const schools = new Map(collegeTeams(college.season, collegeSeed, departures, history.portraitCohort).map(school => [school.id, school]));
  let game: CollegeGame | undefined;
  for (let index = college.games.length - 1; index >= 0; index--) {
    const entry = college.games[index];
    if (entry && entry.home !== entry.away && schools.has(entry.home) && schools.has(entry.away) &&
      Array.isArray(entry.score) && entry.score.length === 2 && entry.score.every(validStat) &&
      entry.score[0] !== entry.score[1] && Array.isArray(entry.homeBox) && Array.isArray(entry.awayBox)) {
      game = entry;
      break;
    }
  }
  if (game) for (const [schoolId, box] of [[game.home, game.homeBox], [game.away, game.awayBox]] as const) {
    const school = schools.get(schoolId)!;
    for (const line of box) {
      if (!Array.isArray(line)) continue;
      const [slot, minutes, points, rebounds, assists] = line;
      if (!validStat(slot) || ![minutes, points, rebounds, assists].every(validStat) ||
        (minutes === 0 && points === 0 && rebounds === 0 && assists === 0)) continue;
      const player = school.roster[slot];
      if (!player || news.collegeLeads.some(row => row.id === player.id)) continue;
      news.collegeLeads.push({ id: player.id, name: player.name, school: school.name, points, rebounds, assists, season: college.season });
    }
  }
  news.collegeLeads.sort((a, b) => b.points - a.points || b.assists - a.assists ||
    b.rebounds - a.rebounds || byName(a.name, b.name) || byName(a.id, b.id));
  news.collegeLeads = news.collegeLeads.slice(0, 3);
  return news;
}
