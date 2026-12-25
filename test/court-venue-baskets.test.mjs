import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const THREE = await vite.ssrLoadModule('three');
const { Stand, basketStyle } = await vite.ssrLoadModule('/src/court3d/basket.ts');
const { fittedWith, fittingsOf } = await vite.ssrLoadModule('/src/game/arenaFittings.ts');
const { openingArena, installFacility } = await vite.ssrLoadModule('/src/game/arenaOperations.ts');
const { rimHeight } = await vite.ssrLoadModule('/src/game/courtStage.ts');
const { glassFace } = await vite.ssrLoadModule('/src/court3d/net.ts');
const wallX = 20.85, roofY = 8;
const look = (grade, make, end=1) => new Stand(end, make, 'world', { pad: '#133a66', trim: '#f1b82d' }, { signs: [], clock: new THREE.Texture() }, { grade, wallX, roofY });

test('small fictional halls have marked opaque boards and building mounts; regional and bigger start on glass', () => {
  for (const [grade, make, mount, clear] of [
    [0,1,'wall',false],[0,3,'wall',false],[1,3,'ceiling',false],[1,4,'ceiling',false],
    [1,5,'ceiling',true],[2,5,'portable',true],[3,7,'portable',true],[4,9,'portable',true],
  ]) {
    assert.deepEqual(basketStyle(grade, make), { mount, clear });
    const stand = look(grade,make);
    try {
      const board = stand.group.getObjectByName('backboard-' + (clear ? 'glass' : 'opaque'));
      assert.ok(board);
      assert.equal(board.children.some(mesh => mesh.material.transparent),clear);
      if (!clear) assert.ok(board.children.some(mesh => mesh.material.color.getHexString() === '14181d'), 'dark target markings');
    } finally { stand.dispose(); }
  }
});

test('both ends keep the same physical rim anchor, with supports attached to the wall, ceiling or floor', () => {
  for (const [grade, make] of [[0,1],[1,3],[1,5],[2,5],[4,9]]) for(const end of [-1,1]) {
    const stand = look(grade,make,end);
    try {
      stand.group.updateMatrixWorld(true);
      assert.deepEqual(stand.group.position.toArray(),[end * 12.431,rimHeight,0]);
      const board = stand.group.getObjectByName('backboard-' + (make >= 5 ? 'glass' : 'opaque'));
      const boardBounds = new THREE.Box3().setFromObject(board);
      const frontDistance = end > 0 ? boardBounds.min.x - 12.431 : -boardBounds.max.x - 12.431;
      assert.ok(Math.abs(frontDistance-glassFace) < .06, 'same board face position');
      const bounds = new THREE.Box3().setFromObject(stand.group.getObjectByName('basket-support'));
      const outward = end > 0 ? bounds.max.x : -bounds.min.x;
      if (grade === 0) assert.ok(outward >= wallX-.02, 'wall mounting plate touches wall');
      else if (grade === 1) assert.ok(bounds.max.y >= roofY-.475, 'suspended rig meets cross-beam');
      else assert.ok(bounds.min.y < .08, 'portable stand has floor-level feet');
      assert.ok(bounds.min.y >= -.02, 'no support underground');
    } finally { stand.dispose(); }
  }
});

test('installed upgrades change future snapshots but never mutate a captured match fitting record', () => {
  const old = { ...openingArena(), balance: 1000000, site: {grade:1,extraSeats:0}, levels: { ...openingArena().levels, baskets: 3 }};
  const before = fittedWith(old.levels), cannot = installFacility({...old,balance:0},'baskets',5);
  const newer = installFacility(old,'baskets',5);
  assert.equal(cannot.levels.baskets,3);
  assert.equal(newer.levels.baskets,5);
  assert.deepEqual(basketStyle(1,fittingsOf(1,before).baskets),{mount:'ceiling',clear:false});
  assert.deepEqual(basketStyle(1,fittingsOf(1,fittedWith(newer.levels)).baskets),{mount:'ceiling',clear:true});
  assert.deepEqual(basketStyle(0,fittingsOf(0).baskets),{mount:'wall',clear:false});
  assert.deepEqual(basketStyle(3,fittingsOf(3).baskets),{mount:'portable',clear:true});
});
