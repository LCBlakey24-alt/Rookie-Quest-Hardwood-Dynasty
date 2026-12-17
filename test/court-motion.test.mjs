import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType:'custom',
  optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { playScene, tipScene, playerPath, ballPath, shotSpots } = await load('courtMotion');
const { courtSpots } = await load('courtSkills');
const frame = {
  period:0, homeScore:3, awayScore:0, index:2,
  home:['a','b','c','d','e'], away:['p','q','r','s','t'],
  action:{ side:'home', kind:'make', playerId:'b', points:3, handlerId:'a', defenderId:'t', assistId:'a', spot:'threeLeftWing' },
};

test('every shot spot and defensive set stays in bounds with ten readable players', () => {
  for (const { id } of courtSpots) for (const defence of ['Zone','Man-to-Man','Press']) {
    for (const period of [0,1,2,3,4,5]) {
      const play = {...frame,period,action:{...frame.action,spot:id,defence}};
      const scene = playScene(play,2);
      assert.deepEqual(scene,playScene(play,2));
      assert.equal(scene.tokens.length,10);
      const focus = scene.tokens.find(t=>t.id==='b').at;
      const [x,y] = shotSpots[id];
      assert.deepEqual(focus,period<2 ? [x,y] : [1000-x,546-y]);
      assert.deepEqual(scene.ball,period<2 ? [912,273] : [88,273]);
      for (const token of scene.tokens) {
        const [tx,ty] = token.at;
        assert.ok(tx >= 58 && tx <= 942 && ty >= 48 && ty <= 498);
        for (const other of scene.tokens) if (token !== other) {
          assert.ok(Math.hypot(tx-other.at[0],ty-other.at[1]) >= 50, id);
        }
      }
    }
  }
});

test('a shot moves from the passer through an airborne arc to the hoop and the runners arrive at their spots', () => {
  const from = tipScene(frame);
  const scene = playScene(frame,2);
  const flight = ballPath(from,scene);
  assert.deepEqual(flight[0].at,from.ball);
  assert.ok(flight.some(p => p.height > 40));
  assert.deepEqual(flight.at(-1).at,scene.ball);
  assert.equal(flight.at(-1).height,0);
  for (const t of scene.tokens) {
    const path = playerPath(t,from,scene);
    assert.deepEqual(path[0].at,from.tokens.find(p => p.id===t.id).at);
    assert.deepEqual(path.at(-1).at,t.at);
  }
});

test('blocks, steals, defensive boards and college second halves use the attacking basket', () => {
  for (const kind of ['block','steal','rebound','foul']) {
    const action = { kind,side:'away',playerId:'p',secondaryId:kind==='rebound'?undefined:'a',offensive:false };
    const scene = playScene({...frame,action,period:1},1);
    assert.equal(scene.attack,'home');
    assert.equal(scene.right,false);
    assert.ok(scene.ball[0] < 500);
  }
});
