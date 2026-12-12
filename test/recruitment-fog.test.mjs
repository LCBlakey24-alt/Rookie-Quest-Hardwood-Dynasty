import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({ appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { FreeAgentsScreen } = await vite.ssrLoadModule('/src/components/FreeAgentsScreen.tsx');
const { makeContractOffer, visibleContractReply } = await vite.ssrLoadModule('/src/game/contractNegotiation.ts');
const { ContractOffers } = await vite.ssrLoadModule('/src/components/ContractOffers.tsx');
const { availableMarket } = await vite.ssrLoadModule('/src/game/freeAgentMarket.ts');
const { recordPublicFreeAgentBoxScores } = await vite.ssrLoadModule('/src/game/careerRollover.ts');
const { publicRecruitmentIndex } = await vite.ssrLoadModule('/src/game/publicRecruitment.ts');
const { filterRecruitmentMarket, requestRecruitmentReport, toggleRecruitmentShortlist } =
  await vite.ssrLoadModule('/src/game/recruitment.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');

const [club, rival] = teams;
const [candidate, hidden] = ['Tessa Reed', 'Zed Larkin'].map((name, index) => ({
  ...rival.roster[index],
  id: `test-free-${index}`, name, archetype: 'Secret Private Playstyle',
  overall: 97, potential: 98, contract: undefined,
}));
const injured = { ...candidate, injury: { type: 'Private Injury Name', gamesRemaining: 3, severity: 'Moderate' } };
const market = [hidden, injured].map((player) => ({ player }));
const history = { ...createEmptyCareerHistory(), freeAgentMarket: market };
const recorded = { playerId: injured.id, playerName: injured.name, teamId: rival.id, teamName: rival.name, minutes: 21, points: 13, rebounds: 4, assists: 2 };
const game = { fixtureId: 'verified-box', homeTeamId: club.id, awayTeamId: rival.id,
  awayBoxScore: [recorded, { ...recorded, playerId: hidden.id, minutes: 0, points: 0 }], homeScore: 99, awayScore: 87 };

test('market excludes signed and retired IDs, and unscouted search does not match private role', () => {
  assert.deepEqual(availableMarket(history, club, [{ ...rival, roster: [hidden] }]).map(({ player }) => player.id), [injured.id]);
  assert.deepEqual(availableMarket({ ...history, retiredPlayers: [{ playerId: hidden.id }] }, club).map(({ player }) => player.id), [injured.id]);
  assert.deepEqual(filterRecruitmentMarket(market, 'Secret Private Playstyle', 'All'), []);
});

test('the public index uses only completed box-score appearances and compact historical archives', () => {
  const candidateIds = new Set(market.map(({ player }) => player.id));
  const live = publicRecruitmentIndex([], candidateIds, { season: 2,
    league: [game, game, { ...game, fixtureId: 'legacy', awayBoxScore: undefined, topPerformers: [recorded] }], playoffs: [] });
  assert.equal(live[injured.id][0].games, 1);
  assert.equal(live[injured.id][0].points, 13);
  assert.equal(live[hidden.id], undefined);
  const archive = { seasonNumber: 2, regularSeasonResults: [], playoffResults: [] };
  const closed = recordPublicFreeAgentBoxScores({ ...history, resultArchive: [archive] }, 2, [game], [], club.id);
  const reloaded = JSON.parse(JSON.stringify(closed));
  assert.deepEqual(publicRecruitmentIndex(reloaded.resultArchive, candidateIds)[injured.id], live[injured.id]);
  assert.deepEqual(reloaded.resultArchive[0].regularSeasonResults, []);
  assert.equal(reloaded.resultArchive[0].publicFreeAgentPlayers.league[0].teamId, rival.id);
});

test('list and compare show sample size without exposing scouting fields; reports disclose named uncertain notes', () => {
  const shortlist = toggleRecruitmentShortlist(history, market, injured.id);
  const html = renderToStaticMarkup(createElement(FreeAgentsScreen, { market, team: club, history: [], matchInProgress: false,
    publicGames: { season: 2, league: [game], playoffs: [] }, decisions: [], onOpenOffers() {},
    recruitment: { history: shortlist, onShortlist() {}, onReport() {} },
  }));
  assert.match(html, /13\.0 pts/);
  assert.match(html, /No verified box scores recorded/);
  assert.match(html, /Not scouted/);
  assert.ok(html.indexOf(injured.name) < html.indexOf(hidden.name));
  assert.doesNotMatch(html, /Secret Private Playstyle|Private Injury Name|Best Overall|Best Prospect|Approved only|OVR|POT/);
  const reports = requestRecruitmentReport(shortlist, { market, playerId: injured.id, scoutId: 'staff-jalen-reece',
    season: 2, gamesPlayed: 1, focus: 'Spacing' });
  const report = reports.recruitmentReports[0];
  assert.equal(report.author, 'Jalen Reece');
  assert.equal(report.background.role, injured.archetype);
  assert.match(report.health.confidence, /tentative|moderate/);
  assert.doesNotMatch(JSON.stringify(report), /Private Injury Name|gamesRemaining/);
});

test('the offer form does not prefill an estimate of hidden market quality', () => {
  const html = renderToStaticMarkup(createElement(ContractOffers, { initialPlayerId: injured.id,
    context: { team: club, clubs: teams, history, clock: { season: 2, clubGamesPlayed: 0, day: 0 }, offseason: false },
    onSubmit() {}, onConfirm() {}, onWithdraw() {},
  }));
  assert.match(html, /Annual salary/);
  assert.doesNotMatch(html, /Market wage|Rival offer|Secret Private Playstyle|Private Injury Name/);
});

test('private interest is disclosed by the reply, not a disabled form or a board warning', () => {
  const lowRep = { ...club, reputation: 38, roster: [] };
  const quietHistory = { ...history, freeAgentMarket: [{ player: { ...injured, role: 'Depth' } }] };
  const context = { team: lowRep, clubs: [lowRep, rival], history: quietHistory,
    clock: { season: 2, clubGamesPlayed: 0, day: 0 }, offseason: false };
  const terms = { annualWage: 55000, yearsRemaining: 1, promisedMinutes: 18 };
  const next = makeContractOffer(context, injured.id, terms);
  assert.equal(visibleContractReply(next.contractOffer, context.clock), false);
  assert.equal(visibleContractReply(next.contractOffer, { ...context.clock, day: 1 }), true);
  assert.equal(next.contractOffer.reply.kind, 'decline');
  assert.match(next.contractOffer.reply.reason, /not interested/);
});

test('a pending named scouting assignment stays out of the UI until a simulated step passes', () => {
  const clock = { season: 2, day: 1, clubGamesPlayed: 4 };
  const shortlist = toggleRecruitmentShortlist(history, market, injured.id);
  const query = { market, playerId: injured.id, scoutId: 'staff-jalen-reece', season: 2, gamesPlayed: 4, focus: 'Spacing', requestedAt: clock };
  const assigned = requestRecruitmentReport(shortlist, query);
  assert.equal(requestRecruitmentReport(assigned, query), assigned);
  const render = c => renderToStaticMarkup(createElement(FreeAgentsScreen, {market, team:club, history:[], matchInProgress:false,
    decisions:[], onOpenOffers() {}, recruitment:{history:JSON.parse(JSON.stringify(assigned)), clock:c, onShortlist() {}, onReport() {}} }));
  assert.match(render(clock), /is scouting/);
  assert.doesNotMatch(render(clock), /Secret Private Playstyle/);
  assert.match(render({...clock, day:2}), /Secret Private Playstyle/);
  assert.doesNotMatch(render({...clock, day:2}), /Private Injury Name/);
});

test('extra public shooting splits require enough real league games or verified postseason shot logs', () => {
  const zones = {rim:[4,6],paint:[1,3],mid:[2,5],corner:[1,3],above:[2,7]};
  const complete = {...game, awayBoxScore:[{...recorded, shooting:{zones}}]};
  const render = (league, playoffs) => renderToStaticMarkup(createElement(FreeAgentsScreen,{market,team:club,history:[],
    matchInProgress:false,publicGames:{season:2,league,playoffs},decisions:[],onOpenOffers(){},
    recruitment:{history,onShortlist(){},onReport(){}} }));
  assert.doesNotMatch(render([complete],[]), /% FG/);
  assert.match(render(Array.from({length:8},(_,i)=>({...complete,fixtureId:'shooting-'+i})), []), /42% FG.*30% 3PT/);
  assert.match(render([],[complete]), /42% FG.*30% 3PT/);
  assert.doesNotMatch(render([], [game]), /% FG/);
});
