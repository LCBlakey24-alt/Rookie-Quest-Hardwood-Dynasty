import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { advanceStaffPipeline, candidatesForDepartment, normaliseDepartment, staffCandidates } = await mod('game/staffDepartment');
const { makeCareerAppearance } = await mod('game/careerPortraits');
const { staffAptitude } = await mod('game/careerPipeline');
const { teams } = await mod('data/teams');

const cohort = { version: 1, seed: 909, firstSeason: 1 };

// staffAptitude draws from a per-ID RNG, so pick retiree IDs until one clears
// the 72-rating pipeline bar; the suffix keeps the player's real ID prefix.
function retire(base, appearance) {
  for (let i = 0; i < 40; i++) {
    const id = i ? `${base}${i}` : base;
    const player = { ...teams[0].roster[0], id, name: 'Marcus Vale', age: 36, appearance };
    const { teaching, spottingTalent } = staffAptitude(player);
    if (Math.max(teaching, spottingTalent) >= 72) return player;
  }
  throw new Error('No retiree cleared the pipeline bar');
}

test('a retiring player joins the staff pipeline with his saved face, and it survives save normalisation', () => {
  const player = retire('intake-9-4', undefined);
  const face = makeCareerAppearance(player.id, cohort);
  player.appearance = face;
  const { department } = advanceStaffPipeline(undefined, [player], 12, 4242);
  const alumni = department?.pipeline?.find(({ id }) => id === 'staff-alumni-' + player.id);
  assert.ok(alumni, 'The retiree joined the pipeline');
  assert.equal(alumni.formerPlayerId, player.id);
  assert.deepEqual(alumni.appearance, face);
  // The portrait follows the save through JSON and normalisation.
  const restored = normaliseDepartment(JSON.parse(JSON.stringify(department)));
  const kept = restored?.pipeline?.find(({ id }) => id === 'staff-alumni-' + player.id);
  assert.deepEqual(kept?.appearance, face);
  assert.ok(candidatesForDepartment(restored).some(row => row.id === alumni.id && row.appearance?.seed === face.seed));
});

test('a stock-roster retiree keeps his player ID so the illustrated face redraws, and named staff carry no face', () => {
  const player = retire('bristol-3', undefined);
  const { department } = advanceStaffPipeline(undefined, [player], 8, 77);
  const alumni = department?.pipeline?.find(({ id }) => id === 'staff-alumni-' + player.id);
  assert.ok(alumni, 'The retiree joined the pipeline');
  assert.equal(alumni.formerPlayerId, player.id);
  assert.equal(alumni.appearance, undefined);
  for (const member of staffCandidates) {
    assert.equal(member.appearance, undefined, member.id);
    assert.equal(member.formerPlayerId, undefined, member.id);
  }
});

test('staff keep their job-specific clothing through the transition from candidate to employee', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createElement } = await import('react');
  const { StaffPortrait } = await vite.ssrLoadModule('/src/components/StaffPortrait.tsx');
  const { PlayerPortrait } = await vite.ssrLoadModule('/src/components/PlayerPortrait.tsx');
  const { outfitForRole } = await mod('game/staffOutfits');
  const { hiringRoles } = await mod('game/staffDepartment');
  assert.deepEqual(Object.keys(outfitForRole).sort(), [...hiringRoles, 'General Manager'].sort());
  const team = teams[0];
  const appearance = { version: 1, seed: 451 };
  const member = { id: 'staff-alumni-example', name:'Jules Carter', role:'Head Scout', formerPlayerId:'example', appearance };
  const render = (props) => renderToStaticMarkup(createElement(StaffPortrait, props));
  const neutral = render({member});
  const signed = render({member,team});
  const moved = render({member:{...member,role:'Physio'},team:teams[1]});
  assert.match(neutral,/data-staff-outfit="vest"/);
  assert.doesNotMatch(neutral,/data-staff-club=/);
  assert.match(signed,/data-staff-club="bristol-breakers"/);
  assert.match(moved,/data-staff-outfit="pullover"/);
  assert.doesNotMatch(moved,/data-staff-club="bristol-breakers"/);
  const player = renderToStaticMarkup(createElement(PlayerPortrait,{player:{id:'example',name:member.name,appearance},team}));
  const face = html => html.match(/data-face-recipe="([^"]+)"/)[1];
  assert.equal(face(player),face(moved));
  assert.equal(face(signed),face(neutral));
  assert.doesNotMatch(signed,/data-uniform-source=/);
  assert.doesNotMatch(player,/data-staff-outfit=|-collar/);
  for (const [role, outfit] of Object.entries(outfitForRole)) {
    const html = render({ member: { ...member, role }, team });
    const garment = html.indexOf(`data-staff-outfit="${outfit}"`);
    const neckline = html.match(/<clipPath id="([^"]+-collar)"><path transform="([^"]+)"/);
    assert.ok(neckline, role);
    assert.ok(html.includes(`<g transform="${neckline[2]}"><g data-staff-outfit="${outfit}"`), role);
    const head = html.indexOf(`clip-path="url(#${neckline[1]})"`);
    assert.ok(garment >= 0 && garment < head && head < html.indexOf('-neck)'), role);
  }
});


test('original staff and future specialists have distinct stable offline faces instead of monograms', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createElement } = await import('react');
  const { StaffPortrait } = await vite.ssrLoadModule('/src/components/StaffPortrait.tsx');
  const original = staffCandidates[0];
  const second = staffCandidates[1];
  const draw = (member, team) => renderToStaticMarkup(createElement(StaffPortrait,{member,team}));
  const base = draw(original);
  const moved = draw({...original,role:'Physio'},teams[1]);
  const colleague = draw(second);
  const getFace = html => html.match(/data-face-recipe="([^"]+)"/)?.[1];
  assert.ok(getFace(base), 'A real facial recipe rather than initials');
  assert.equal(getFace(base),getFace(moved), 'Changing club and job cannot reroll a face');
  assert.notEqual(getFace(base),getFace(colleague), 'Distinct staff keep distinct features');
  assert.match(base,/data-staff-portrait="staff-nia-okafor"/);
  assert.match(base,/data-staff-outfit="polo"/);
  assert.match(moved,/data-staff-outfit="pullover"/);
  const nextClass=advanceStaffPipeline(undefined,[],42,417).department.pipeline;
  const future=nextClass.find(row=>row.role==='Physio');
  assert.ok(future);
  assert.ok(getFace(draw(future)));
  assert.equal(getFace(draw(future)),getFace(draw({...future,age:future.age+1})));
});
