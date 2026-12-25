import { bankAppearance, headshotCount, originalHeadshots } from './careerPortraits';
import { competitions, fixturesForLeague, leagueKeys, type LeagueKey } from '../data/competitions';
import type { Player, Position, Team } from '../types/basketball';
import { seededDrawKey } from './competitionRules';
import { defaultTactics } from './tactics';
import { offensiveRoles, playerSkills, skillLabels, type Skill, type OffensiveRole } from './playerSkills';
import { resolveGameRotation } from './rotation';
import { selectFixtureRotation } from './matchdayList';
import { createSeededRng } from './rng';
import { startMatch, finishMatch, type MatchAtBreak } from './simulateGame';
import { LATEST_POSSESSION_ENGINE } from './possessionEngine';
import { gameStorage } from './gameStorage';
import { restorePendingMatch } from './managedMatch';
import { defaultRoutine } from './managerRoutine';

export const soloDrills = ['finish', 'pass', 'corner', 'perimeter', 'defensiveBoard'] as const;
export type SoloDrill = typeof soloDrills[number];
export const soloPositions: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
const archetypes: Record<Position, Player['archetype']> = {
  PG: 'Floor General', SG: 'Sharpshooter', SF: 'Two-Way Wing', PF: 'Stretch Big', C: 'Rim Protector',
};

export type SoloTarget = 'points' | 'rebounds' | 'assists' | 'games';
export type SoloMatchup = Pick<Player, 'id' | 'name' | 'position' | 'age'> & { points: number };
type SoloGame = { fixtureId: string; drill: SoloDrill; role: OffensiveRole; homeScore: number; awayScore: number; matchup?: SoloMatchup;
  minutes: number; points: number; rebounds: number; assists: number; levelReached?: number };
type SoloWorkout = { skill: Skill; fixtureId?: string };
export type SoloSeason = { league: LeagueKey; clubId: string; games: SoloGame[]; workouts?: SoloWorkout[] };
export type SoloCareer = { version: 1; id: string; seed: number; name: string; league: LeagueKey; clubId: string;
  /** Only new rookies opt in. An absent version keeps the original ratings and purchase prices. */
  progression?: 2;
  /** The rosters use the replacements in data/openingNames. Absent on rookies created before them. */
  openingNames?: 2;
  /** New rookies use the versioned global roster balance. */
  talentBalance?: 1;
  tracked?: SoloTarget;
  position: Position; number: string; face: number; games: SoloGame[]; history?: SoloSeason[]; workouts?: SoloWorkout[]; upgrades?: Partial<Record<Skill, number>>;
  halftime?: { fixtureId: string; drill: SoloDrill; role: OffensiveRole; match: MatchAtBreak } };

export function soloSeasonNumber(career: SoloCareer) {
  return (career.history?.length ?? 0) + 1;
}

export function seasonClubFixtures(club: Pick<SoloSeason, 'league' | 'clubId'>, season: number) {
  return fixturesForLeague(club.league, season).filter(g => g.homeTeamId === club.clubId || g.awayTeamId === club.clubId);
}

export function soloFixtures(career: SoloCareer) {
  return seasonClubFixtures(career, soloSeasonNumber(career));
}

export const xpPerLevel = 100;
export const pointsPerLevel = 2;
export const campSessions = 3;
export const permanentPractices = 5;
export const workoutRewards = { season: { xp: 25, gain: 1 }, offseason: { xp: 50, gain: 2 } } as const;

// Level required for each overall rating from 67 through 88. Rookie gains come quickly.
const overallLevels = [2, 3, 4, 5, 7, 9, 12, 15, 19, 23, 28, 33, 39, 45, 52, 59, 67, 75, 83, 92, 101, 110];

// Purchases and in-season workouts have independent tiers. A camp session
// is always worth two and never reprices either type of upgrade.
function upgradeTotal(career: SoloCareer, count: number) {
  if (career.progression !== 2) return count;
  const tiers = Math.floor(count / 3);
  return 3 * tiers * (tiers + 1) / 2 + count % 3 * (tiers + 1);
}

// Derive the current block from recorded workouts. No fractional player
// ratings or additional counters need to be saved across transfers.
export function workoutBlock(career: SoloCareer, sessions: number) {
  if (career.progression !== 2) return { gains: sessions, completed: 0, required: 1 };
  let gains = 0;
  while (upgradeTotal(career, gains + 1) <= sessions) gains++;
  const used = upgradeTotal(career, gains);
  return { gains, completed: sessions - used, required: upgradeTotal(career, gains + 1) - used };
}

export function soloUpgradeCost(career: SoloCareer, skill: Skill) {
  const count = career.upgrades?.[skill] ?? 0;
  return upgradeTotal(career, count + 1) - upgradeTotal(career, count);
}

export function soloGameXp(game: Pick<SoloGame, 'points' | 'rebounds' | 'assists'>) {
  return 25 + Math.min(15, game.points + game.rebounds + game.assists);
}

function careerProgress(career: SoloCareer) {
  let xp = 0;
  let gamesPlayed = 0;
  const gains: Partial<Record<Skill, number>> = { ...career.upgrades };
  const workouts: Partial<Record<Skill, number>> = {};
  const practices: Partial<Record<SoloDrill, number>> = {};
  for (const season of [...(career.history ?? []), career]) {
    gamesPlayed += season.games.length;
    for (const game of season.games) {
      xp += soloGameXp(game);
      const used = practices[game.drill] ?? 0;
      // The pregame warm-up still boosts today's lineup after this introductory period.
      if (career.progression !== 2 || used < permanentPractices) gains[game.drill] = (gains[game.drill] ?? 0) + 1;
      practices[game.drill] = used + 1;
    }
    for (const workout of season.workouts ?? []) {
      const reward = workout.fixtureId === undefined ? workoutRewards.offseason : workoutRewards.season;
      xp += reward.xp;
      if (workout.fixtureId === undefined) gains[workout.skill] = (gains[workout.skill] ?? 0) + reward.gain;
      else workouts[workout.skill] = (workouts[workout.skill] ?? 0) + 1;
    }
  }
  for (const skill of Object.keys(workouts) as Skill[]) {
    gains[skill] = (gains[skill] ?? 0) + workoutBlock(career, workouts[skill]!).gains;
  }
  const levelsGained = Math.floor(xp / xpPerLevel);
  const spent = Object.values(career.upgrades ?? {}).reduce((sum, n) => sum + upgradeTotal(career, n), 0);
  const level = 1 + levelsGained;
  const overall = career.progression === 2 ? 66 + overallLevels.filter(required => level >= required).length : Math.min(88, 65 + level);
  const nextOverallLevel = career.progression === 2 ? overallLevels[overall - 66] : overall < 88 ? level + 1 : undefined;
  return { level, overall, nextOverallLevel, xp, points: levelsGained * pointsPerLevel - spent, gamesPlayed, gains, practices, workouts };
}

export function soloPlayer(career: SoloCareer, practice?: SoloDrill): Player {
  return playerAtProgress(career, careerProgress(career), practice);
}

function playerAtProgress(career: SoloCareer, development: ReturnType<typeof careerProgress>, practice?: SoloDrill): Player {
  const player: Player = { id: 'solo-' + career.id, name: career.name, age: 18 + soloSeasonNumber(career), position: career.position,
    archetype: archetypes[career.position], overall: development.overall,
    potential: 88, role: 'Rotation', morale: 75, form: 70, plannedMinutes: Math.min(28, 14 + Math.floor(development.gamesPlayed / 2)) };
  const skills = playerSkills(career.progression === 2 ? { ...player, overall: 66 } : player);
  for (const skill of Object.keys(development.gains) as Skill[]) skills[skill] = Math.min(99, skills[skill] + development.gains[skill]!);
  if (practice) skills[practice] = Math.min(99, skills[practice] + 1);
  return { ...player, skills, appearance: career.face < originalHeadshots ? undefined : bankAppearance(career.face) };
}

export function soloDevelopment(career: SoloCareer) {
  const progress = careerProgress(career);
  const skills = playerAtProgress(career, progress).skills!;
  // XP remains a lifetime record. Do not offer points that no attribute can accept.
  const capacity = (Object.keys(skills) as Skill[]).reduce((sum, skill) => {
    const paid = career.upgrades?.[skill] ?? 0;
    return sum + upgradeTotal(career, paid + 99 - skills[skill]!) - upgradeTotal(career, paid);
  }, 0);
  // The full balance belongs to the save, including legacy points that cannot be spent.
  return { ...progress, spendable: Math.min(progress.points, capacity), maxed: capacity === 0 };
}

export function soloTrainingWindow(career: SoloCareer) {
  const fixture = soloFixtures(career)[career.games.length];
  const sessions = career.workouts ?? [];
  const remaining = career.halftime || soloDevelopment(career).maxed ? 0
    : fixture ? Number(!sessions.some(w => w.fixtureId === fixture.id))
    : campSessions - sessions.filter(w => w.fixtureId === undefined).length;
  const phase = fixture ? 'season' : 'offseason';
  return { phase, fixtureId: fixture?.id, remaining, ...workoutRewards[phase],
    key: [soloSeasonNumber(career), fixture?.id ?? 'camp', remaining].join('/') };
}

export function trainSoloSkill(career: SoloCareer, skill: Skill, windowKey: string): SoloCareer {
  const window = soloTrainingWindow(career);
  if (career.halftime || window.remaining <= 0 || window.key !== windowKey || !Object.hasOwn(skillLabels, skill)
    || soloPlayer(career).skills![skill]! >= 99) return career;
  return { ...career, workouts: [...(career.workouts ?? []), { skill, fixtureId: window.fixtureId }] };
}

export function upgradeSoloSkill(career: SoloCareer, skill: Skill): SoloCareer {
  if (career.halftime || !Object.hasOwn(skillLabels, skill) || soloDevelopment(career).spendable < soloUpgradeCost(career, skill)
    || soloPlayer(career).skills![skill]! >= 99) return career;
  return { ...career, upgrades: { ...career.upgrades, [skill]: (career.upgrades?.[skill] ?? 0) + 1 } };
}

type SoloOffer = { team: Team; league: LeagueKey; kind: 'Renewal' | 'League move' | 'New league'; minutes: number; starter: boolean };

export function soloOffers(career: SoloCareer): SoloOffer[] {
  if (career.halftime || career.games.length !== soloFixtures(career).length || !career.games.length) return [];
  const player = soloPlayer(career);
  const key = career.seed + '/' + soloSeasonNumber(career);
  function project(team: Team, league: LeagueKey, kind: SoloOffer['kind']): SoloOffer {
    const squad = { ...team, roster: [...team.roster, player] };
    const rotation = selectFixtureRotation(squad, resolveGameRotation(squad), competitions[league].id, undefined, player.id);
    const entry = rotation.find(row => row.playerId === player.id)!;
    return { team, league, kind, minutes: entry.minutes, starter: entry.isStarter };
  }
  function bestFit(league: LeagueKey, kind: SoloOffer['kind']) {
    return competitions[league].teams.filter(t => t.id !== career.clubId).map(t => project(t, league, kind))
      .sort((a, b) => b.minutes - a.minutes || Number(b.starter) - Number(a.starter)
        || seededDrawKey(key, a.team.id) - seededDrawKey(key, b.team.id))[0];
  }
  const otherLeagues = leagueKeys.filter(league => league !== career.league);
  const destination = otherLeagues[seededDrawKey(key, 'overseas') % otherLeagues.length];
  const current = competitions[career.league].teams.find(t => t.id === career.clubId)!;
  return [project(current, career.league, 'Renewal'), bestFit(career.league, 'League move'), bestFit(destination, 'New league')];
}

export function signSoloOffer(career: SoloCareer, clubId: string): SoloCareer {
  const offer = soloOffers(career).find(o => o.team.id === clubId);
  if (!offer) return career;
  const completed = { league: career.league, clubId: career.clubId, games: career.games, ...(career.workouts?.length ? { workouts: career.workouts } : {}) };
  return { ...career, history: [...(career.history ?? []), completed], clubId: offer.team.id, league: offer.league, games: [], workouts: undefined };
}

function fixtureSeed(career: SoloCareer, fixtureId: string) {
  // Original season-one saves may already be at halftime with the original seed.
  const season = soloSeasonNumber(career);
  return seededDrawKey(career.seed, season === 1 ? fixtureId : season + '/' + fixtureId);
}

export function startSoloFixture(career: SoloCareer, drill: SoloDrill, role: OffensiveRole): SoloCareer {
  const fixture = soloFixtures(career)[career.games.length];
  if (!fixture || career.halftime || !soloDrills.includes(drill) || !offensiveRoles.includes(role)) return career;
  const competition = competitions[career.league];
  const rookie = soloPlayer(career, drill);
  function teamFor(id: string): Team {
    const team = competition.teams.find(t => t.id === id)!;
    return id === career.clubId ? { ...team, roster: [...team.roster, rookie] } : team;
  }
  const home = fixture.homeTeamId === career.clubId;
  const tactics = { ...defaultTactics, playerRoles: { [rookie.id]: role } };
  const match = startMatch(teamFor(fixture.homeTeamId), teamFor(fixture.awayTeamId), {
    homeTactics: home ? tactics : undefined, awayTactics: home ? undefined : tactics,
    homeFeaturedPlayerId: home ? rookie.id : undefined, awayFeaturedPlayerId: home ? undefined : rookie.id,
    competitionRulesId: competition.id, neutralVenue: fixture.neutralVenue, engineVersion: LATEST_POSSESSION_ENGINE,
    rng: createSeededRng(fixtureSeed(career, fixture.id)),
  });
  return { ...career, halftime: { fixtureId: fixture.id, drill, role, match } };
}

export function finishSoloFixture(career: SoloCareer, role: OffensiveRole): SoloCareer {
  if (!career.halftime || !offensiveRoles.includes(role)) return career;
  const { match, fixtureId, drill } = career.halftime;
  const rookieId = 'solo-' + career.id;
  const home = match.home.team.id === career.clubId;
  const side = home ? 'home' : 'away';
  const tactics = { ...match[side].tactics, playerRoles: { ...match[side].tactics.playerRoles, [rookieId]: role } };
  const adjusted = { ...match, [side]: { ...match[side], tactics } };
  const result = finishMatch(adjusted, createSeededRng(fixtureSeed(career, fixtureId + '/second-half')));
  const line = (home ? result.homeBoxScore : result.awayBoxScore)?.find(entry => entry.playerId === rookieId);
  const game: SoloGame = { fixtureId, drill, role, homeScore: result.homeScore, awayScore: result.awayScore,
    minutes: line?.minutes ?? 0, points: line?.points ?? 0, rebounds: line?.rebounds ?? 0, assists: line?.assists ?? 0 };
  // Keep one compact, verified comparison. A matching position does not imply a defensive assignment.
  if (game.minutes > 0) {
    const opposition = (home ? match.away : match.home).team;
    const peers = opposition.roster.filter(p => p.position === career.position);
    const comparison = (home ? result.awayBoxScore : result.homeBoxScore)
      ?.filter(row => row.minutes > 0 && peers.some(p => p.id === row.playerId))
      .sort((a, b) => b.minutes - a.minutes)[0];
    const peer = peers.find(p => p.id === comparison?.playerId);
    if (peer && comparison) game.matchup = {
      id: peer.id, name: peer.name, position: peer.position, age: peer.age, points: comparison.points,
    };
  }
  const before = careerProgress(career);
  const after = 1 + Math.floor((before.xp + soloGameXp(game)) / xpPerLevel);
  if (after > before.level) game.levelReached = after;
  return { ...career, halftime: undefined, games: [...career.games, game] };
}

export const soloSavePrefix = 'hardwood-solo-v1:';
export function readSoloCareers() {
  const careers: SoloCareer[] = [];
  const storage = gameStorage();
  const keys = storage.keys().filter(k => k.startsWith(soloSavePrefix)).sort().reverse();
  for (const key of keys) {
    try {
      const c = JSON.parse(storage.getItem(key)!) as SoloCareer;
      if (c?.version !== 1 || key !== soloSavePrefix + c.id || !Object.hasOwn(competitions, c.league)
        || !competitions[c.league].teams.some(t => t.id === c.clubId) || !soloPositions.includes(c.position)
        || typeof c.name !== 'string' || !c.name.trim() || !Number.isInteger(c.seed) || !/^\d{1,2}$/.test(c.number)
        || !Number.isInteger(c.face) || c.face < 0 || c.face >= headshotCount || !Array.isArray(c.games)) continue;
      if (c.progression !== undefined && c.progression !== 2) continue;
      if (c.openingNames !== undefined && c.openingNames !== 2) continue;
      if (c.talentBalance !== undefined && c.talentBalance !== 1) continue;
      if (c.history !== undefined && !Array.isArray(c.history)) continue;
      const validSeason = (entry: SoloSeason, year: number, complete: boolean) => {
        if (!Object.hasOwn(competitions, entry.league) || !competitions[entry.league].teams.some(t => t.id === entry.clubId)
          || !Array.isArray(entry.games)) return false;
        const fixtures = seasonClubFixtures(entry, year);
        if (entry.workouts !== undefined) {
          if (!Array.isArray(entry.workouts)) return false;
          const available = new Set(fixtures.slice(0, entry.games.length + 1).map(f => f.id));
          let camps = 0;
          for (const w of entry.workouts) {
            if (!Object.hasOwn(skillLabels, w.skill)) return false;
            if (w.fixtureId !== undefined) {
              if (!available.delete(w.fixtureId)) return false;
            } else if (entry.games.length !== fixtures.length || ++camps > campSessions) return false;
          }
        }
        return (!complete || entry.games.length === fixtures.length) && entry.games.length <= fixtures.length
          && entry.games.every((g, i) => g.fixtureId === fixtures[i].id && soloDrills.includes(g.drill)
            && offensiveRoles.includes(g.role) && g.homeScore !== g.awayScore
            && g.points <= (fixtures[i].homeTeamId === entry.clubId ? g.homeScore : g.awayScore)
            && [g.minutes, g.points, g.rebounds, g.assists, g.homeScore, g.awayScore].every(n => Number.isSafeInteger(n) && n >= 0));
      };
      if (!validSeason(c, soloSeasonNumber(c), false) || (c.history && !c.history.every((entry, i) => validSeason(entry, i + 1, true)))) continue;
      if (c.upgrades !== undefined && (!c.upgrades || typeof c.upgrades !== 'object' || Array.isArray(c.upgrades)
        || Object.entries(c.upgrades).some(([key, n]) => !Object.hasOwn(skillLabels, key) || !Number.isSafeInteger(n) || n < 0 || n > 99)
        || careerProgress(c).points < 0)) continue;
      if (c.halftime) {
        const fixture = soloFixtures(c)[c.games.length];
        const { fixtureId, drill, role, match } = c.halftime;
        if (!fixture || fixtureId !== fixture.id || !soloDrills.includes(drill) || !offensiveRoles.includes(role)
          || match?.home?.team?.id !== fixture.homeTeamId || match?.away?.team?.id !== fixture.awayTeamId
          || !restorePendingMatch({ fixtureId, match, playoff: false, preparedRoutine: defaultRoutine }, c.clubId, [])) continue;
        const side = match.home.team.id === c.clubId ? match.home : match.away;
        const id = 'solo-' + c.id;
        if (!side.team.roster.some(p => p.id === id) || !side.rotation.some(r => r.playerId === id)) continue;
      }
      careers.push(c);
    } catch { /* A damaged slot does not hide the other players. */ }
  }
  return { careers, unreadable: keys.length - careers.length };
}

export function listSoloCareers(): SoloCareer[] {
  return readSoloCareers().careers;
}

export function saveSoloCareer(next: SoloCareer, previous?: SoloCareer) {
  const key = soloSavePrefix + next.id;
  const storage = gameStorage();
  const prior = storage.getItem(key);
  if (prior !== (previous ? JSON.stringify(previous) : null)) throw new Error('This player was updated elsewhere. Reopen the career to continue.');
  if (previous && next.progression !== previous.progression) throw new Error('This player must keep their original development rules.');
  if (!Number.isInteger(next.face) || next.face < 0 || next.face >= headshotCount ||
      (next.face >= originalHeadshots && next.face !== previous?.face)) throw new Error('Choose a rookie headshot.');
  storage.setItem(key, JSON.stringify(next));
}
