import { competitions, type LeagueKey } from '../data/competitions';
import { clubCulture } from '../data/clubCulture';
import type { Fixture, Team } from '../types/basketball';
import { fixtureDate, scheduledRoundDay } from './fixtureCalendar';
import { seasonClubFixtures, soloSeasonNumber, type SoloCareer, type SoloMatchup, type SoloTarget } from './soloCareer';

export const soloTargets: SoloTarget[] = ['points', 'rebounds', 'assists', 'games'];
const markers: Record<SoloTarget, number[]> = {
  points: [1, 25, 50, 100, 250, 500, 1000, 2000, 3000, 5000, 7500, 10000],
  rebounds: [1, 10, 25, 50, 100, 250, 500, 1000, 1500, 2000],
  assists: [1, 10, 25, 50, 100, 250, 500, 1000, 1500, 2000],
  games: [1, 10, 25, 50, 100, 250, 500, 750, 1000],
};

function goal(stat: SoloTarget, value: number) {
  const step = stat === 'points' ? 2500 : stat === 'games' ? 250 : 500;
  return markers[stat].find(n => n > value) ?? (Math.floor(value / step) + 1) * step;
}

type JournalGame = {
  season: number; league: LeagueKey; fixture: Fixture; club: Team; opponent: Team;
  game: SoloCareer['games'][number]; ours: number; theirs: number; win: boolean;
};
type Moment = { title: string; entry: JournalGame };
export type Series = { club: Team; meetings: JournalGame[]; wins: number; close: number; next?: Fixture };
export type CareerJournal = ReturnType<typeof soloJournal>;

export function journalDate(league: LeagueKey, season: number, fixture: Fixture) {
  const day = scheduledRoundDay(league, season, fixture.round);
  return day === undefined ? `Season ${season} · Round ${fixture.round}` : fixtureDate(day, true);
}

// Rebuild from completed games, including saves made before the journal existed.
// Use that season's schedule and club, never the player's current league for an old result.
export function soloJournal(career: SoloCareer) {
  const year = soloSeasonNumber(career);
  const tracking = career.tracked && soloTargets.includes(career.tracked) ? career.tracked : 'points';
  const totals = { points: 0, rebounds: 0, assists: 0, games: 0 };
  const moments: Moment[] = [];
  const games: JournalGame[] = [];
  const series = new Map<string, Series>();
  const former = new Set<string>();
  let firstDouble = false, firstTriple = false;
  let calendar: Fixture[] = [];
  for (const [i, entry] of [...(career.history ?? []), career].entries()) {
    const season = i + 1;
    calendar = seasonClubFixtures(entry, season);
    const clubs = competitions[entry.league].teams;
    const club = clubs.find(c => c.id === entry.clubId)!;
    if (season < year) former.add(club.id);
    for (const [index, game] of entry.games.entries()) {
      const fixture = calendar[index];
      const home = fixture.homeTeamId === club.id;
      const opponent = clubs.find(c => c.id === (home ? fixture.awayTeamId : fixture.homeTeamId))!;
      const ours = home ? game.homeScore : game.awayScore;
      const theirs = home ? game.awayScore : game.homeScore;
      const row: JournalGame = { season, league: entry.league, fixture, club, opponent, game, ours, theirs, win: ours > theirs };
      games.push(row);
      const record: Series = series.get(opponent.id) ?? { club: opponent, meetings: [], wins: 0, close: 0 };
      record.meetings.push(row);
      record.wins += Number(row.win);
      record.close += Number(Math.abs(ours - theirs) <= 5);
      series.set(opponent.id, record);

      for (const stat of soloTargets) {
        let target = goal(stat, totals[stat]);
        totals[stat] += stat === 'games' ? 1 : game[stat];
        // A huge performance can cross more than one mark in a single game.
        while (target <= totals[stat]) {
          const title = target === 1 ? (stat === 'games' ? 'Pro debut' : 'First career ' + stat.slice(0, -1))
            : target.toLocaleString('en-GB') + ' career ' + stat;
          moments.push({ title, entry: row });
          // Later steps exceed a single game's output. Bound the loop even on damaged saves.
          if (target >= markers[stat].at(-1)!) break;
          target = goal(stat, target);
        }
      }
      const doubles = [game.points, game.rebounds, game.assists].filter(n => n >= 10).length;
      if (doubles >= 2 && !firstDouble) {
        firstDouble = true;
        moments.push({ title: 'First double-double', entry: row });
      }
      if (doubles === 3 && !firstTriple) {
        firstTriple = true;
        moments.push({ title: 'First triple-double', entry: row });
      }
    }
  }
  const pending = calendar.slice(career.games.length);
  const next = pending[0];
  const club = competitions[career.league].teams.find(c => c.id === career.clubId)!;
  const opponent = next && competitions[career.league].teams.find(c => c.id ===
    (next.homeTeamId === career.clubId ? next.awayTeamId : next.homeTeamId));
  for (const record of series.values()) {
    record.next = pending.find(f => record.club.id !== club.id &&
      (f.homeTeamId === record.club.id || f.awayTeamId === record.club.id));
  }
  // Prioritise an imminent rematch, then competitive series with close or split results.
  const rank = (r: Series) => r.close * 2 + Math.min(r.wins, r.meetings.length - r.wins) * 2 + r.meetings.length;
  const rivals = [...series.values()].sort((a, b) =>
    Number(b.club.id === opponent?.id) - Number(a.club.id === opponent?.id) || rank(b) - rank(a));
  const targets = soloTargets.map(stat => ({ stat, value: totals[stat], next: goal(stat, totals[stat]) }));
  const latest = games.at(-1);
  const previous = career.history?.at(-1);
  const teamBefore = previous && competitions[previous.league].teams.find(c => c.id === previous.clubId);
  const headline = story(career, club, teamBefore, games, moments, opponent, former, series);
  return { year, club, opponent, rivals, latest, totals, tracking, targets, moments: moments.reverse(),
    headline, character: persona(career, games.slice(-5)), former };
}

const count = (value: number, unit: string) => value + ' ' + unit + (value === 1 ? '' : 's');

function story(career: SoloCareer, club: Team, previous: Team | undefined, games: JournalGame[], moments: Moment[],
  opponent: Team | undefined, former: Set<string>, series: Map<string, Series>) {
  if (career.halftime && opponent) {
    const { home, firstHalf } = career.halftime.match;
    const margin = (firstHalf.homeScore - firstHalf.awayScore) * (home.team.id === club.id ? 1 : -1);
    const title = margin === 0 ? 'All square at the half' : margin > 0 ? `Protect a ${margin}-point lead` : `Down by ${-margin} at the break`;
    return { title, label: 'Halftime', text: `One half left against ${opponent.name}. You can change your offensive role before the restart.` };
  }
  if (!career.games.length) {
    const title = !previous ? 'Your first contract' : previous.id === club.id ? 'Back for another season' : `A new start in ${club.city}`;
    const opening = !previous ? `You’ve signed with ${club.name} as a rookie.`
      : previous.id === club.id ? `You’ve renewed with ${club.name}.` : `You’ve moved from ${previous.name} to ${club.name}.`;
    return { title, label: 'Contract signed', text: `${opening} ${clubCulture(club)?.tradition ?? ''}` };
  }
  if (opponent && former.has(opponent.id)) return { title: `Facing ${opponent.name}`, label: 'Former club',
    text: `You played ${count(games.filter(g => g.club.id === opponent.id).length, 'game')} in their colours. Next time out, you’ll be on the other bench.` };
  const last = games.at(-1)!;
  const { points, rebounds, assists } = last.game;
  const line = `${count(points, 'point')}, ${count(rebounds, 'rebound')} and ${count(assists, 'assist')} in a ${last.ours}–${last.theirs} ${last.win ? 'win' : 'loss'} against ${last.opponent.name}.`;
  const medal = moments.at(-1);
  if (medal?.entry === last) return { label: 'Milestone reached', title: medal.title, text: line };
  if (last.game.points > games.slice(0, -1).reduce((best, row) => Math.max(best, row.game.points), 0)) {
    return { label: 'Personal best', title: `${count(points, 'point')} in one game`, text: line };
  }
  const prior = opponent && series.get(opponent.id)?.meetings.at(-1);
  if (prior && Math.abs(prior.ours - prior.theirs) <= 5) return {
    label: 'The rematch', title: `${opponent.name} again`,
    text: `You ${prior.win ? 'won' : 'lost'} by just ${count(Math.abs(prior.ours - prior.theirs), 'point')} in season ${prior.season}, round ${prior.fixture.round}. You scored ${count(prior.game.points, 'point')} in that ${prior.ours}–${prior.theirs} finish.`,
  };
  const narrow = Math.abs(last.ours - last.theirs) <= 5;
  const wins = games.filter(g => g.season === last.season && g.win).length;
  return { label: opponent ? 'Last game' : 'Season complete',
    title: !opponent ? `${count(wins, 'win')} in ${career.games.length} games`
      : narrow ? (last.win ? 'A close call' : 'Just out of reach')
        : last.win ? `${club.city} take the win` : `${last.opponent.city} get the better of you`, text: line };
}

function persona(career: SoloCareer, recent: JournalGame[]) {
  if (!recent.length) return { title: 'Rookie', text: 'Your approach takes shape through your last five games. Your practice focus and performances both count.' };
  const assists = recent.reduce((s, r) => s + r.game.assists, 0);
  const rebounds = recent.reduce((s, r) => s + r.game.rebounds, 0);
  const points = recent.reduce((s, r) => s + r.game.points, 0);
  const sessions = recent.filter(r => r.game.drill === 'pass' || r.game.role === 'Lead Creator').length;
  const defence = recent.filter(r => r.game.drill === 'defensiveBoard' || r.game.drill === 'perimeter').length;
  const sample = recent.length === 1 ? 'your last game' : `your last ${recent.length} games`;
  if (assists && (sessions > recent.length / 2 || assists * 3 >= Math.max(points, rebounds * 2))) {
    return { title: 'Team first', text: `You set up ${count(assists, 'basket')} in ${sample}. ${sessions ? 'You chose a passing drill or the lead creator role ' + (sessions === 1 ? 'once' : sessions + ' times') + '.' : 'The ball moves when you’re on the floor.'}` };
  }
  if (rebounds && (defence > recent.length / 2 || rebounds * 2 >= points)) return { title: 'The workhorse',
    text: `You pulled down ${count(rebounds, 'rebound')} in ${sample}. ${defence ? 'You picked ' + count(defence, 'defensive drill') + ' over that stretch.' : 'Those possessions give your team another chance to score.'}` };
  if (points) return { title: 'Scorer’s instinct', text: recent.length === 1
    ? `You opened your career with ${count(points, 'point')} against ${recent[0].opponent.name}.`
    : `You put up ${count(points, 'point')} in ${sample}. Your best return in that stretch was ${count(Math.max(...recent.map(g => g.game.points)), 'point')}.` };
  return { title: 'Finding your role', text: `You finished ${sample} without a point, assist or rebound. Try a different offensive role at ${career.position}.` };
}

// Only compare games in which both players appeared. Old box scores lack the
// opponent detail, so they contribute to the club record but never to player totals.
export function soloPeer(record: Series, career: SoloCareer) {
  const peers = new Map<string, { player: SoloMatchup; games: number; own: number; theirs: number }>();
  for (const { game, theirs } of record.meetings) {
    const peer = game.matchup;
    if (!peer || !game.minutes || peer.position !== career.position || typeof peer.name !== 'string' ||
        !Number.isSafeInteger(peer.age) || peer.age <= 0 || !Number.isSafeInteger(peer.points) || peer.points < 0 || peer.points > theirs ||
        !record.club.roster.some(p => p.id === peer.id && p.name === peer.name)) continue;
    const line = peers.get(peer.id) ?? { player: peer, games: 0, own: 0, theirs: 0 };
    line.player = peer;
    line.games++;
    line.own += game.points;
    line.theirs += peer.points;
    peers.set(peer.id, line);
  }
  return [...peers.values()].sort((a, b) => b.games - a.games)[0];
}
