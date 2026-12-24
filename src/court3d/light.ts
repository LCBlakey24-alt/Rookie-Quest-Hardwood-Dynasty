import * as THREE from 'three';

// The light in the hall. Lamps over the floor do most of the work, the boards throw some of it back up under chins and arms,
// and a row of lamps behind the play picks out shoulders. A small picture of the room itself lights whatever the lamps miss.

/** A room to be seen only in reflections: rows of lamps overhead, dim seats all round and a bright wooden floor. */
function room(floor: string, stands: string, small: boolean) {
  const scene = new THREE.Scene(), made: { dispose: () => void }[] = [];
  const panel = (w: number, h: number, at: [number, number, number], turn: [number, number, number], colour: string, strength: number) => {
    const shape = new THREE.PlaneGeometry(w, h), paint = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(strength), side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(shape, paint);
    mesh.position.set(...at);
    mesh.rotation.set(...turn);
    made.push(shape, paint);
    scene.add(mesh);
  };
  const flat: [number, number, number] = [Math.PI / 2, 0, 0], near = small ? .34 : .2;
  panel(60, 44, [0, 12, 0], flat, '#1b232d', small ? .9 : .35);
  panel(60, 44, [0, -1.2, 0], flat, floor, .62);
  for (const s of [1, -1]) {
    panel(60, 13, [0, 5.4, s * 22], [0, 0, 0], stands, near);
    panel(44, 13, [s * 30, 5.4, 0], [0, Math.PI / 2, 0], stands, near);
  }
  for (const z of [-9, -3.2, 3.2, 9]) for (const x of [-12, -4, 4, 12]) panel(4.6, 1.5, [x, 10.6, z], flat, '#fff3df', 17);
  // The camera side of a hall is lit too, or nobody at home would see a face.
  panel(30, 1.6, [0, 9.4, 17], [-.5, 0, 0], '#eaf1ff', 9);
  return { scene, dispose: () => made.forEach(item => item.dispose()) };
}

/** The lamps hang over the floor, so seats and walls get less light the further they are from it. `low` is what is left at the back. */
export function spill<T extends THREE.Material>(material: T, low: number) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.backRow = { value: low };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHall;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 inHall = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        inHall = instanceMatrix * inHall;
      #endif
      vHall = (modelMatrix * inHall).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHall;\nuniform float backRow;')
      .replace('#include <opaque_fragment>', `float beyond = length(max(vec3(abs(vHall.x) - 15.2, (vHall.y - 2.2) * .8, abs(vHall.z) - 9.2), 0.));
        outgoingLight *= mix(1., backRow, smoothstep(0., 9., beyond));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${key}|spill`;
  return material;
}

export class HallLight {
  readonly group = new THREE.Group();
  readonly key = new THREE.DirectionalLight('#fff3e0', 2.5);
  private readonly around = new THREE.HemisphereLight('#dfe9ff', '#a06a3c', .42);
  private readonly front = new THREE.DirectionalLight('#dbe7ff', 1.05);
  private readonly rim = new THREE.DirectionalLight('#ffe9cf', 1.5);
  private picture?: THREE.WebGLRenderTarget;

  constructor() {
    const { key, front, rim } = this;
    key.position.set(4, 21, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -17, right: 17, top: 11, bottom: -11, near: 4, far: 36 });
    key.shadow.bias = -.0004;
    key.shadow.normalBias = .045;
    front.position.set(-7, 8, 17);
    rim.position.set(6, 9, -17);
    this.group.add(this.around, key, front, rim);
  }

  /** Draws the room once for reflections. */
  furnish(renderer: THREE.WebGLRenderer, scene: THREE.Scene, floor: string, stands: string, small: boolean) {
    const maker = new THREE.PMREMGenerator(renderer), built = room(floor, stands, small);
    this.picture?.dispose();
    this.picture = maker.fromScene(built.scene, .035, .1, 80, { position: new THREE.Vector3(0, 1.2, 0) });
    scene.environment = this.picture.texture;
    scene.environmentIntensity = small ? .62 : .56;
    built.dispose();
    maker.dispose();
  }

  /** For a slower computer: flat light from all round in place of the picture of the room. */
  plain(scene: THREE.Scene) {
    scene.environment = null;
    this.picture?.dispose();
    this.picture = undefined;
    this.around.intensity = 2.3;
  }

  dispose() { this.picture?.dispose(); this.key.shadow.map?.dispose(); }
}
