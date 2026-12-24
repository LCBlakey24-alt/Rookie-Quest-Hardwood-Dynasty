import * as THREE from 'three';
import type { Feet } from '../game/courtFeet';

// The soft dark patch where a shoe meets the boards. The lamps' own shadows are thin under a hall full of light, and without
// this a player seems to float. It fades as the foot leaves the floor.

type Standing = { x: number; z: number; lift: number; feet: Feet };
const patches = 3, most = 13 * patches;

export class FootShade {
  readonly mesh: THREE.InstancedMesh;
  private readonly dark = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
  private readonly place = new THREE.Matrix4();
  constructor() {
    const shape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    shape.setAttribute('dark', this.dark);
    this.mesh = new THREE.InstancedMesh(shape, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      vertexShader: 'attribute float dark; varying float vDark; varying vec2 vAt; void main() { vDark = dark; vAt = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying float vDark; varying vec2 vAt; void main() { float near = max(0., 1. - dot(vAt, vAt)); gl_FragColor = vec4(.05, .025, .012, vDark * near * near); }' }), most);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  update(people: readonly Standing[]) {
    const { mesh, dark, place } = this;
    let n = 0;
    const put = (x: number, z: number, wide: number, long: number, turn: number, shade: number) => {
      if (n >= most || shade < .02) return;
      mesh.setMatrixAt(n, place.makeRotationY(turn).scale(new THREE.Vector3(wide, 1, long)).setPosition(x, .007, z));
      dark.setX(n++, shade);
    };
    for (const { x, z, lift, feet: { left, right } } of people) {
      put(x, z, 1.25, 1.25, 0, .34 * Math.exp(-lift * 2.2));
      for (const foot of [left, right]) put(foot.x + Math.sin(foot.yaw) * .06, foot.z + Math.cos(foot.yaw) * .06, .3, .52, foot.yaw, .62 * Math.exp(-(foot.up + lift) * 11));
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = dark.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
