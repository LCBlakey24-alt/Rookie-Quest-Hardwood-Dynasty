import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spill } from './light';

// A small workshop for hall equipment. Pieces are cut to size, put in place and then joined, so that a stand made of sixty
// pieces costs the graphics card one drawing for each material.

type Vec = readonly [number, number, number];
const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler(), spot = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const from = new THREE.Vector3(), to = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

/** Whatever is made for a hall is thrown away with it. */
export type Own = <T extends { dispose: () => void }>(item: T) => T;
/** The pictures a hall is dressed with. */
export type HallPrints = { ribbon: THREE.Texture; table: THREE.Texture; screen: THREE.Texture; clock: THREE.Texture; banner: THREE.Texture; wall: THREE.Texture;
  /** The painted boards outside the lines. */ apron: THREE.Texture;
  /** One panel for each partner seen in that place. */
  signs: Record<'baskets' | 'banners', THREE.Texture[]> };
export type HallColours = { body: string; motif: string; trim: string; away: string; awayTrim: string };
/** The tools shared by everyone who builds a part of the hall. */
export type Kit = { group: THREE.Group; own: Own; paint: (colour: string, roughness?: number) => THREE.MeshStandardMaterial; shop: Workshop; next: () => number;
  /** What a polished floor would show. */ shiny: THREE.Object3D[];
  /** The same thing in many places, for the price of one. `tint` gives each its own colour. */
  many: (shape: THREE.BufferGeometry, material: THREE.Material, places: THREE.Matrix4[], tint?: (i: number) => THREE.Color) => void };
export function hallKit(own: Own, next: () => number, low = 1): Kit {
  const paints = new Map<string, THREE.MeshStandardMaterial>();
  const group = new THREE.Group();
  return { group, own, shop: new Workshop(), next, shiny: [],
    paint(colour, roughness = .8) {
      const key = colour + roughness;
      if (!paints.has(key)) paints.set(key, own(spill(new THREE.MeshStandardMaterial({ color: colour, roughness, envMapIntensity: .5 }), low)));
      return paints.get(key)!;
    },
    many(shape, material, places, tint) {
      own(shape);
      if (!places.length) return;
      const mesh = own(new THREE.InstancedMesh(shape, material, places.length));
      places.forEach((place, i) => { mesh.setMatrixAt(i, place); if (tint) mesh.setColorAt(i, tint(i)); });
      mesh.frustumCulled = false;
      group.add(mesh);
    } };
}

export class Workshop {
  private readonly made = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private readonly base = new THREE.Matrix4();
  /** Where the next pieces are measured from, and which way that place faces. */
  at(x = 0, y = 0, z = 0, facing = 0) { this.base.makeRotationY(facing).setPosition(x, y, z); return this; }
  /** Adds a finished shape, moved and turned. */
  add(material: THREE.Material, shape: THREE.BufferGeometry, [x, y, z]: Vec = [0, 0, 0], [rx, ry, rz]: Vec = [0, 0, 0]) {
    const piece = shape.index ? shape.toNonIndexed() : shape;
    if (piece !== shape) shape.dispose();
    for (const name of Object.keys(piece.attributes)) if (!['position', 'normal', 'uv'].includes(name)) piece.deleteAttribute(name);
    piece.applyMatrix4(matrix.compose(spot.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz)), one).premultiply(this.base));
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
  /** Everything so far as one shape, to be drawn in many places. */
  whole() {
    const pieces = [...this.made.values()].flat(), joined = mergeGeometries(pieces);
    pieces.forEach(piece => piece.dispose());
    this.made.clear();
    return joined;
  }
  /** Everything so far, one mesh for each material. */
  finish(own: Own | ((item: { dispose: () => void }) => unknown), shadow = false) {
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
