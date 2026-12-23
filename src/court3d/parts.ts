import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A small workshop for hall equipment. Pieces are cut to size, put in place and then joined, so that a stand made of sixty
// pieces costs the graphics card one drawing for each material.

type Vec = readonly [number, number, number];
const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler(), spot = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const from = new THREE.Vector3(), to = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

export class Workshop {
  private readonly made = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** Adds a finished shape, moved and turned. */
  add(material: THREE.Material, shape: THREE.BufferGeometry, [x, y, z]: Vec = [0, 0, 0], [rx, ry, rz]: Vec = [0, 0, 0]) {
    const piece = shape.index ? shape.toNonIndexed() : shape;
    if (piece !== shape) shape.dispose();
    for (const name of Object.keys(piece.attributes)) if (!['position', 'normal', 'uv'].includes(name)) piece.deleteAttribute(name);
    piece.applyMatrix4(matrix.compose(spot.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz)), one));
    this.made.set(material, [...this.made.get(material) ?? [], piece]);
    return this;
  }
  /** A box from its size and middle. Soft things get rounded edges. */
  box(material: THREE.Material, size: Vec, at: Vec, soft = 0, turned?: Vec) {
    return this.add(material, soft ? new RoundedBoxGeometry(...size, 2, soft) : new THREE.BoxGeometry(...size), at, turned);
  }
  /** A round or square bar between two points. */
  bar(material: THREE.Material, a: Vec, b: Vec, thick: number, sides = 8, thin = thick) {
    from.set(...a); to.set(...b).sub(from);
    const long = to.length(), shape = sides === 4 ? new THREE.BoxGeometry(thick, long, thin) : new THREE.CylinderGeometry(thin / 2, thick / 2, long, sides);
    turn.setFromUnitVectors(up, to.divideScalar(long));
    euler.setFromQuaternion(turn);
    return this.add(material, shape, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [euler.x, euler.y, euler.z]);
  }
  /** Everything so far, one mesh for each material. */
  finish(own: (item: { dispose: () => void }) => unknown, shadow = false) {
    const group = new THREE.Group();
    for (const [material, pieces] of this.made) {
      const joined = mergeGeometries(pieces);
      pieces.forEach(piece => piece.dispose());
      own(joined);
      const mesh = new THREE.Mesh(joined, material);
      mesh.castShadow = shadow && !material.transparent;
      group.add(mesh);
    }
    this.made.clear();
    return group;
  }
}
