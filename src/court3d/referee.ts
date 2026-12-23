import * as THREE from 'three';
import type { Suit } from './athleteModel';
import { facing, Person, type Carry, type Look } from './body';
import type { Measured, Physique } from './physique';

// A referee: the players' own body and joints in a tucked shirt and long trousers, with a finger for every number.

/** The shirt and trousers in one referee's size, the way a player's kit is fitted. */
function tailored({ position, uv, bone, weight, index, weld, shade, shape }: Suit, build: Physique['build'], carry: Carry) {
  const flat = Float32Array.from(position);
  for (const [name, share] of Object.entries(build)) if (share && name !== 'defined') shape(name).forEach((move, i) => { flat[i] += move * share; });
  const placed = carry(flat, bone, weight), geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(placed, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(facing(placed, index, weld), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}

export class Referee extends Person {
  constructor(model: ConstructorParameters<typeof Person>[0], suit: Suit, look: Look, measured: Measured, cloth: THREE.Material, materials: ConstructorParameters<typeof Person>[3]) {
    super(model, look, measured, materials);
    this.wear(tailored(suit, this.body.build, this.carry), cloth);
  }
}

/** The shirt with this referee's own number on its back, which only the North American league's officials wear. */
export function numbered(shirt: THREE.Texture, { back: [ux, vx, uy, vy, u, v] }: Suit, number: string) {
  const picture = shirt.image as HTMLImageElement, pen = document.createElement('canvas').getContext('2d')!, { width, height } = picture;
  Object.assign(pen.canvas, { width, height });
  pen.drawImage(picture, 0, 0);
  // Metres on the back, seen from behind, become dots in the picture.
  pen.setTransform(-ux * width, -vx * height, -uy * width, -vy * height, u * width, v * height);
  pen.font = '700 .3px "Barlow Condensed", sans-serif';
  pen.textAlign = 'center';
  pen.fillStyle = '#16181c';
  pen.fillText(number, 0, .08);
  const texture = new THREE.CanvasTexture(pen.canvas);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, flipY: shirt.flipY, anisotropy: 4 });
  return texture;
}
