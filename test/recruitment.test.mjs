import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const { filterRecruitmentMarket, getScoutReport, requestRecruitmentReport, savedShortlist, shortlistIds, toggleRecruitmentShortlist } =
  await vite.ssrLoadModule('/src/game/recruitment.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const market = teams[0].roster.map((player) => ({ player, departure: { club: 'Bristol Breakers' } }));
const history = createEmptyCareerHistory();
const id = 'bristol-2';
const queued = toggleRecruitmentShortlist(history, market, id);

test('search combines public identity and former club with the selected position', () => {
  assert.equal(filterRecruitmentMarket(market, ' Dante ', 'All')[0].player.id, id);
  assert.equal(filterRecruitmentMarket(market, 'dante', 'C').length, 0);
  assert.ok(filterRecruitmentMarket(market, 'bristol', 'PG').every(({ player }) => player.position === 'PG'));
});

test('saved shortlist is bounded, retains off-market names and allows deleting a departed entry', () => {
  let saved = history;
  for (const { player } of market) saved = toggleRecruitmentShortlist(saved, market, player.id);
  assert.equal(shortlistIds(saved).length, 8);
  assert.equal(toggleRecruitmentShortlist(history, market, 'unlisted'), history);
  const restored = JSON.parse(JSON.stringify(queued));
  assert.deepEqual(savedShortlist(restored), [{ id, name: 'Dante Vale' }]);
  assert.deepEqual(shortlistIds(toggleRecruitmentShortlist(restored, [], id)), []);
});

test('named reports are requested explicitly, are scoped to film fits, and accuracy depends on the employed scout', () => {
  const options = { market, playerId: id, scoutId: 'staff-jalen-reece', focus: 'Spacing', season: 1, gamesPlayed: 3 };
  assert.equal(requestRecruitmentReport(history, options), history);
  assert.equal(requestRecruitmentReport(queued, { ...options, market: [] }), queued);
  assert.equal(requestRecruitmentReport(queued, { ...options, scoutId: 'staff-lucia-costa' }), queued);
  const initial = requestRecruitmentReport(queued, options);
  const stored = JSON.parse(JSON.stringify(initial));
  const report = getScoutReport(stored, id, 'Spacing');
  assert.equal(report.author, 'Jalen Reece');
  assert.equal(report.gamesPlayed, 3);
  assert.deepEqual(report.bands.map(({ skill }) => skill), ['corner','above','freeThrow']);
  assert.equal(getScoutReport(stored, id, 'Creation'), undefined);
  assert.deepEqual(getScoutReport(requestRecruitmentReport(stored, options), id, 'Spacing'), report);
  const expert = requestRecruitmentReport(stored, { ...options, scoutId: 'staff-lucia-costa', department: { hires: ['staff-lucia-costa'] } });
  const revised = getScoutReport(expert, id, 'Spacing');
  assert.equal(revised.author, 'Lucia Costa');
  assert.ok(revised.bands[0].high - revised.bands[0].low < report.bands[0].high - report.bands[0].low);
  assert.equal(expert.recruitmentReports.length, 2);
  const withCreation = requestRecruitmentReport(expert, { ...options, focus: 'Creation' });
  assert.deepEqual(getScoutReport(withCreation, id, 'Creation').bands.map(({ skill }) => skill), ['handle','pass','finish']);
  assert.deepEqual(getScoutReport(withCreation, id, 'Spacing'), revised);
});

test('complete named report captures all 45 real core, court, movement and hand attributes without revealing exact ratings',async()=>{
 const {fullAttributeKeys,validAttributeBands}=await vite.ssrLoadModule('/src/game/scoutingAttributes.ts');
 const {scoutReportArrived}=await vite.ssrLoadModule('/src/game/recruitment.ts');
 const clock={season:1,day:1,clubGamesPlayed:3};
 const requested=requestRecruitmentReport(queued,{market,playerId:id,scoutId:'staff-jalen-reece',focus:'Complete',season:1,gamesPlayed:3,requestedAt:clock});
 const report=getScoutReport(JSON.parse(JSON.stringify(requested)),id,'Complete');
 assert.equal(scoutReportArrived(report,clock),false);
 assert.equal(scoutReportArrived(report,{...clock,day:2}),true);
 const all=validAttributeBands([...report.attributes,...report.bands.map(b=>({...b,key:b.skill}))]);
 assert.deepEqual(new Set(all.map(b=>b.key)),new Set(fullAttributeKeys));
 assert.ok(all.every(b=>b.low<b.high));assert.ok(report.physical.length);
});
