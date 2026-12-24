import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType:'custom',
  optimizeDeps:{ noDiscovery:true, include:[] }, server:{ middlewareMode:true, watch:null, ws:false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { playScene, crowdedTransition, sceneAt, setupScene, tipScene, playerPath, ballPath, shotSpots,
  shotRelease, releaseAt, jumpPath, trackingPath, framing } = await load('courtMotion');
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

const gap = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const point = (scene,id) => scene.tokens.find(t => t.id === id).at;

test('a cut to a highlight begins in the attacking half and feeds a moving receiver before the shot', () => {
  for (const {id} of courtSpots) for (const period of [0,2]) {
    const finish = playScene({...frame,period,action:{...frame.action,spot:id}},2);
    const start = setupScene(finish);
    assert.deepEqual(start,setupScene(finish));
    assert.ok(start.tokens.every(t => finish.right ? t.at[0] > 500 : t.at[0] < 500));
    assert.ok(gap(start.ball,point(start,'a')) < 30);
    const ball = ballPath(start,finish);
    assert.deepEqual(ball[0].at,start.ball);
    assert.deepEqual(ball.at(-1).at,finish.ball);
    assert.ok(ball.every((p,i) => p.offset <= 1 && (!i || p.offset > ball[i-1].offset)));
    assert.ok(ball.some(p => p.offset < shotRelease && p.height < -10), 'missing dribble');
    assert.ok(ball.some(p => p.offset > .3 && p.offset < shotRelease && p.height > 10), 'missing pass');
    const release = ball.find(p => p.offset === shotRelease);
    assert.ok(gap(release.at,point(finish,'b')) < 30);
    const paths = finish.tokens.map(t => playerPath(t,start,finish));
    for (const [j,route] of paths.entries()) {
      assert.deepEqual(route[0].at,point(start,finish.tokens[j].id));
      assert.deepEqual(route.at(-1).at,finish.tokens[j].at);
      for (const [i,{at,offset}] of route.entries()) {
        assert.ok(offset < 1 && (!i || offset > route[i-1].offset));
        assert.ok(at[0] >= 58 && at[0] <= 942 && at[1] >= 50 && at[1] <= 496);
        for (let k=0; k<j; k++) assert.ok(gap(at,paths[k][i].at) > 40, id);
      }
    }
  }
});

test('players accelerate into separate lanes, plant to shoot and stagger their arrivals', () => {
  const start = tipScene(frame), finish = playScene(frame,2);
  const route = id => playerPath(finish.tokens.find(t => t.id === id),start,finish);
  const cut = route('b');
  const speeds = cut.slice(1).map((step,i) => gap(step.at,cut[i].at));
  assert.ok(speeds[0] < Math.max(...speeds)*.5);
  assert.ok(cut.some(({at}) => gap(cut[0].at,at) + gap(at,cut.at(-1).at) > gap(cut[0].at,cut.at(-1).at)+2));
  const arrival = id => route(id).find(step => gap(step.at,point(finish,id)) < .01).offset;
  assert.ok(arrival('b') <= shotRelease);
  assert.ok(arrival('t') >= arrival('b'));
  assert.ok(arrival('d') > arrival('t'));
});

test('a rebound follows the actual miss and a substitution keeps the remaining players in place on seek', () => {
  const missed = {...frame,action:{...frame.action,kind:'miss',points:undefined,assistId:undefined}};
  const board = {...frame,index:3,action:{kind:'rebound',side:'away',playerId:'p',offensive:false}};
  const sub = {...frame,index:4,away:['p','q','r','s','u'],action:{kind:'substitution',side:'away',playerId:'t',secondaryId:'u'}};
  const frames = [missed,board,sub];
  const first = sceneAt(frames,0,2), second = sceneAt(frames,1,2), third = sceneAt(frames,2,2);
  assert.deepEqual(second,playScene(board,2,first));
  assert.deepEqual(third,playScene(sub,2,second));
  const bounce = ballPath(first,second);
  assert.deepEqual(bounce[0].at,first.ball);
  assert.deepEqual(bounce.at(-1).at,second.ball);
  assert.ok(gap(first.ball,point(second,'p')) < 55);
  for (const t of second.tokens) {
    if (t.id !== 'p') assert.ok(gap(t.at,point(first,t.id)) < 145);
    assert.deepEqual(t.at,point(third,t.id === 't' ? 'u' : t.id));
  }
  assert.deepEqual(second.ball,third.ball);
  assert.deepEqual(ballPath(second,third),[]);
});

test('a foul stops play with the attacker and a lost dribble bounces loose', () => {
  const foul = playScene({...frame,action:{kind:'foul',side:'away',playerId:'p',secondaryId:'b'}},2);
  assert.ok(gap(foul.ball,point(foul,'b')) < 30);
  const turnover = playScene({...frame,action:{kind:'turnover',side:'home',playerId:'b'}},2);
  const flight = ballPath(setupScene(turnover),turnover);
  assert.ok(turnover.tokens.every(t => gap(turnover.ball,t.at) > 48));
  const bounces = flight.filter(p => p.offset > shotRelease && !p.height);
  assert.equal(bounces.length,3);
  assert.deepEqual(bounces.at(-1).at,turnover.ball);
});

test('an obstructed route is cut to a clean setup without moving the recorded shot', () => {
  const end = playScene(frame,2);
  const blocked = { ...end, tokens:end.tokens.map(token => ({...token, at:[500,273]})) };
  assert.equal(crowdedTransition(blocked,end),true);
  const setup = setupScene(end);
  assert.equal(crowdedTransition(setup,end),false);
  assert.deepEqual(ballPath(setup,end).at(-1).at,end.ball);
  assert.deepEqual(point(end,'b'),shotSpots.threeLeftWing);
});

const apex = (start,finish,id) => jumpPath(finish.tokens.find(p => p.id === id),start,finish)
  .reduce((best,p) => p.lift > best.lift ? p : best);

test('a break gives the runners more time, then the shooter elevates and the closeout arrives', () => {
  const start = playScene({...frame,action:{kind:'steal',side:'home',playerId:'a',secondaryId:'q'}},2);
  const finish = playScene(frame,2);
  const release = releaseAt(start,finish);
  assert.ok(release > shotRelease);
  const shooter = apex(start,finish,'b'), guard = apex(start,finish,'t');
  const ball = ballPath(start,finish);
  assert.equal(shooter.offset,release);
  assert.equal(shooter.lift,ball.find(p => p.offset === release).height);
  assert.ok(guard.offset > release && guard.offset < ball.at(-1).offset);
  assert.ok(gap(point(finish,'b'),point(finish,'t')) <= 65);
  assert.ok(gap(point(finish,'t'),finish.ball) < gap(point(finish,'b'),finish.ball));
  const recovering = finish.tokens.filter(token => {
    const path = playerPath(token,start,finish);
    return gap(path.find(p => p.offset > release).at,token.at) > 2;
  });
  assert.ok(recovering.length >= 3, 'off-ball movement stopped at release');
});

test('a defender meets a blocked shot or secures a rebound at the apex and lands with the ball', () => {
  for (const kind of ['block','rebound']) {
    const start = playScene({...frame,action:{...frame.action,kind:'miss',points:undefined}},2);
    const finish = playScene({...frame,action:{kind,side:'away',playerId:'p',
      ...(kind === 'block' ? {secondaryId:'b',spot:'threeLeftWing'} : {offensive:false})}},2,start);
    const flight = ballPath(start,finish);
    const top = apex(start,finish,'p');
    const contact = flight.find(p => p.offset === top.offset);
    assert.deepEqual(contact.at,finish.ball);
    assert.equal(contact.height,top.lift);
    assert.equal(flight.at(-1).height,0);
    assert.ok(flight.every((p,i) => p.offset <= 1 && (!i || p.offset > flight[i-1].offset)));
  }
});

test('ball tracking eases between exact stills without dribble shake or clipping a corner shooter', () => {
  const start = tipScene(frame);
  for (const spot of ['threeRightCorner','threeLeftCorner','threeTop']) for (const period of [0,2]) {
    const finish = playScene({...frame,period,action:{...frame.action,spot}},2);
    const flight = ballPath(start,finish);
    const pan = trackingPath(start,finish,flight,false);
    assert.deepEqual(pan[0].at,framing(start));
    assert.deepEqual(pan.at(-1).at,framing(finish));
    assert.deepEqual(pan,trackingPath(start,finish,flight.map(p => ({...p,height:0})),false));
    assert.ok(pan.every((p,i) => !i || (p.offset > pan[i-1].offset && gap(p.at,pan[i-1].at) < 95)));
    const focus = pan.find(p => p.offset >= shotRelease).at;
    const screenY = point(finish,'b')[1] * 1.3 - focus[1] * .3;
    assert.ok(screenY > 60 && screenY < 546-42, spot);
  }
});

test('automatic changes in the five dissolve into a new setup and preserve the shot', () => {
  const start = playScene(frame,2);
  const finish = playScene({...frame,away:['z','q','r','s','t']},2);
  assert.equal(crowdedTransition(start,finish),true);
  const setup = setupScene(finish);
  assert.equal(crowdedTransition(setup,finish),false);
  assert.deepEqual(playerPath(finish.tokens.find(t => t.id === 'z'),setup,finish)[0].at,point(setup,'z'));
  assert.deepEqual(finish.ball,start.ball);
});

const { courtCamera, courtReaction, flatCamera, playerSignature } = await load('courtBroadcast');

test('camera choices are reversible and damaged preferences fall back to the sideline', () => {
  for (const camera of ['television','tactical','broadcast','corner','courtside','basket']) assert.equal(courtCamera(camera),camera);
  // The television camera and the two close ones exist only in 3D. The flat court shows its usual view instead.
  assert.deepEqual(['television','tactical','broadcast','corner','courtside','basket'].map(flatCamera),['broadcast','tactical','broadcast','corner','broadcast','broadcast']);
  for (const unknown of [null,'','wrong','constructor']) assert.equal(courtCamera(unknown),'television');
  assert.equal(flatCamera(courtCamera(null)),'broadcast');
});

test('the bench responds to the resolved play only, with repeatable individual signatures', () => {
  const before = structuredClone(frame);
  assert.equal(courtReaction(undefined,false),undefined);
  assert.equal(courtReaction(frame,true),undefined);
  const made = courtReaction(frame,false);
  assert.equal(made.label,'+3');
  assert.equal(made.side,'home');
  assert.deepEqual(made.star,playerSignature('b'));
  const transferred = {...frame,index:9,action:{...frame.action,side:'away'},away:frame.home,home:frame.away,
    homeScore:0,awayScore:3};
  assert.deepEqual(courtReaction(transferred,false).star,made.star);
  assert.equal(courtReaction(transferred,false).side,'away');
  const gestures = new Set(Array.from({length:80},(_,i) => playerSignature('fictional-'+i).gesture));
  assert.equal(gestures.size,6);
  const routine = {...frame,homeScore:30,action:{...frame.action,points:2,spot:'midCentre'}};
  assert.equal(courtReaction(routine,false).big,false);
  assert.equal(courtReaction(routine,false).star,undefined);
  const stop = courtReaction({...frame,action:{kind:'block',side:'away',playerId:'p',secondaryId:'b'}},false);
  assert.equal(stop.side,'away');
  assert.equal(stop.big,true);
  assert.equal(stop.star,undefined);
  for (const kind of ['turnover','miss','substitution','foul','rebound']) {
    assert.equal(courtReaction({...frame,action:{kind,side:'home',playerId:'a'}},false),undefined);
  }
  assert.deepEqual(frame,before);
});

test('an isolation jumper steps inside the catch-and-shoot line then plants at the exact recorded spot', () => {
  const finish = playScene({...frame,action:{...frame.action,handlerId:'b',assistId:undefined,spot:'threeTop'}},2);
  const start = setupScene(finish);
  const before = structuredClone(finish);
  const shooter = finish.tokens.find(t => t.id === 'b');
  const path = playerPath(shooter,start,finish);
  assert.ok(path.some(step => step.at[0] > shooter.at[0]+5));
  assert.deepEqual(path.find(step => step.offset >= shotRelease).at,shotSpots.threeTop);
  assert.deepEqual(finish,before);
});
