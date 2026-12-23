import * as THREE from 'three';
import type { NetShape } from './cloth';

// How skin and cloth take the light. Both start from three.js's own physically based material and add what makes them read
// as skin and as cloth: light that spreads under the skin, soft shade in the folds, and a pattern too fine to model.

const add = (source: string, after: string, more: string) => source.replace(after, `${after}\n${more}`);

/** A tile of tiny slopes for the light to catch, from a height at each of its dots. It wraps at every edge. */
function slopes(size: number, height: (x: number, y: number) => number, steep: number) {
  const data = new Uint8Array(size * size * 4), at = (x: number, y: number) => height((x + size) % size, (y + size) % size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const across = (at(x - 1, y) - at(x + 1, y)) * steep, up = (at(x, y - 1) - at(x, y + 1)) * steep, long = Math.hypot(across, up, 1);
    data.set([across, up, 1].map(n => Math.round((n / long * .5 + .5) * 255)).concat(255), (y * size + x) * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Match mesh: rows of small holes between raised ribs, each row half a step along from the last. */
export function knit() {
  const size = 64, cell = 16;
  const texture = slopes(size, (x, y) => {
    const row = Math.floor(y / cell), across = ((x + (row % 2) * cell / 2) % cell) / cell - .5, up = (y % cell) / cell - .5;
    return -Math.exp(-(across * across + up * up * .8) * 26);
  }, 1.7);
  // Four holes to a tile and about four millimetres from one to the next.
  texture.repeat.set(74, 84);
  return texture;
}

/** Pores and fine creases: soft cells of different sizes, never quite in line. */
export function pores() {
  const size = 128, cells = 22, spots = Array.from({ length: cells * cells }, (_, i) => {
    const chance = (n: number) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
    return [(i % cells + .15 + chance(1) * .7) / cells, (Math.floor(i / cells) + .15 + chance(2) * .7) / cells];
  });
  const texture = slopes(size, (x, y) => {
    const u = x / size, w = y / size, column = Math.floor(u * cells), row = Math.floor(w * cells);
    let near = 9, next = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const [px, py] = spots[((row + b + cells) % cells) * cells + (column + a + cells) % cells];
      let dx = Math.abs(px - u), dy = Math.abs(py - w);
      dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const far = Math.hypot(dx, dy) * cells;
      if (far < near) { next = near; near = far; } else if (far < next) next = far;
    }
    return Math.min(.5, next - near);
  }, .8);
  texture.repeat.set(34, 34);
  return texture;
}

// Shade worked out once for the figure, from how much of the hall each point can see. Skin glows a little in its own folds.
const softShade = (glow: string) => `
  vec3 soft = pow(vec3(max(vFinish.x, .02)), ${glow});
  reflectedLight.indirectDiffuse *= soft;
  float sheltered = computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), vFinish.x, material.roughness);
  reflectedLight.indirectSpecular *= sheltered;
  reflectedLight.directSpecular *= mix(.35, 1., vFinish.x);`;

/** Skin, eyes, socks and trainers. `finish` on each point is how open it is to the light and how rough it is. */
export function skinMaterial(map: THREE.Texture, hair: THREE.Texture, fine: THREE.Texture) {
  const material = new THREE.MeshStandardMaterial({ map, normalMap: fine, normalScale: new THREE.Vector2(.16, .16), vertexColors: true });
  material.onBeforeCompile = shader => {
    shader.uniforms.hairMap = { value: hair };
    shader.vertexShader = add(add(shader.vertexShader, '#include <common>', 'attribute vec4 fuzz;\nattribute vec2 finish;\nvarying vec4 vFuzz;\nvarying vec2 vFinish;'), '#include <begin_vertex>', 'vFuzz = fuzz;\nvFinish = finish;');
    let look = add(shader.fragmentShader, '#include <common>', 'uniform sampler2D hairMap;\nvarying vec4 vFuzz;\nvarying vec2 vFinish;\nfloat flesh = 0.;');
    // Hairlines, brows, beards and the second colour of the trainers: painted where the hair picture says, in this player's own colour.
    look = add(look, '#include <color_fragment>', `float grown = texture2D(hairMap, vMapUv).r;
      diffuseColor.rgb = mix(diffuseColor.rgb, vFuzz.rgb * mix(.45, 1.12, smoothstep(.55, 1., grown)), min(1., grown * 1.6) * vFuzz.a);`);
    look = add(look, '#include <roughnessmap_fragment>', 'roughnessFactor = vFinish.y;\nflesh = step(.3, vFinish.y) * step(vFinish.y, .6);');
    // Light that enters skin comes out again a few millimetres away, and red travels furthest. So the edge of a shadow on skin
    // is soft and warm. After "Real-Time Approximations to Subsurface Scattering", GPU Gems, chapter 16.
    look = add(look, '#include <lights_physical_pars_fragment>', `
      void RE_Direct_Skin(const in IncidentLight light, const in vec3 at, const in vec3 facing, const in vec3 eye, const in vec3 coat, const in PhysicalMaterial material, inout ReflectedLight result) {
        RE_Direct_Physical(light, at, facing, eye, coat, material, result);
        float turned = (dot(facing, light.direction) + .18) / 1.18;
        float edge = smoothstep(0., .28, turned) * smoothstep(.62, .28, turned) * flesh;
        result.directDiffuse += light.color * edge * vec3(.16, .035, .012) * BRDF_Lambert(material.diffuseColor);
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Skin`);
    shader.fragmentShader = look.replace('#include <aomap_fragment>', softShade('mix(vec3(1.), vec3(.72, .98, 1.08), flesh)'));
  };
  return material;
}

/** The part of a program that lets the coarse net of moving cloth carry the kit drawn over it. */
const drifting = ({ nets, rings, round }: NetShape) => `
  attribute vec3 spot;
  uniform highp sampler2D drift;
  vec3 drifted(float block) {
    vec2 at = vec2(spot.x / 240. * ${round}., (spot.z + block * ${nets}.) * ${rings + 2}. + spot.y / 30. + 1.), low = floor(at), part = at - low;
    ivec2 a = ivec2(int(low.x) % ${round}, int(low.y)), b = ivec2((a.x + 1) % ${round}, a.y + 1);
    return mix(mix(texelFetch(drift, a, 0).xyz, texelFetch(drift, ivec2(b.x, a.y), 0).xyz, part.x), mix(texelFetch(drift, ivec2(a.x, b.y), 0).xyz, texelFetch(drift, b, 0).xyz, part.x), part.y);
  }`;

/** One player's kit: how it looks, and the shadow it throws. `drift` is the picture that its moving cloth is written to. */
export function clothMaterials(map: THREE.Texture, weave: THREE.Texture, drift: THREE.Texture, net: NetShape) {
  const look = new THREE.MeshStandardMaterial({ map, normalMap: weave, normalScale: new THREE.Vector2(.3, .3), side: THREE.DoubleSide, roughness: .74 });
  look.onBeforeCompile = shader => {
    shader.uniforms.drift = { value: drift };
    shader.vertexShader = add(shader.vertexShader, '#include <common>', `${drifting(net)}\nattribute float shade;\nvarying vec2 vFinish;`)
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nobjectNormal = normalize(objectNormal + drifted(1.));')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += drifted(0.);\nvFinish = vec2(shade, 1.);')
      // A bulging shoulder may press a centimetre or two through the strap over it. Cloth facing the eye wins that close contest.
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 nearer = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + .022 * smoothstep(.1, .5, normalize(transformedNormal).z), 1.);
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;`);
    let surface = add(shader.fragmentShader, '#include <common>', 'varying vec2 vFinish;');
    // The print is on the outside. Inside, it only shows through.
    surface = add(surface, '#include <map_fragment>', 'if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))), .25) * .62;');
    // Loose fibres catch the light where cloth curves away from the eye.
    surface = surface.replace('#include <aomap_fragment>', `${softShade('vec3(1.)')}
      float away = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 3.);
      reflectedLight.directDiffuse += (diffuseColor.rgb * .55 + .03) * away * reflectedLight.indirectDiffuse;`);
    shader.fragmentShader = surface;
  };
  const shadow = new THREE.MeshDepthMaterial();
  shadow.onBeforeCompile = shader => {
    shader.uniforms.drift = { value: drift };
    shader.vertexShader = add(shader.vertexShader, '#include <common>', drifting(net)).replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += drifted(0.);');
  };
  return { look, shadow };
}

/** A referee's shirt and trousers: a close weave with drawn folds and soft shade in the creases. */
export function suitMaterial(map: THREE.Texture, folds: THREE.Texture) {
  const material = new THREE.MeshStandardMaterial({ map, normalMap: folds, normalScale: new THREE.Vector2(.85, .85), side: THREE.DoubleSide, roughness: .86 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = add(add(shader.vertexShader, '#include <common>', 'attribute float shade;\nvarying vec2 vFinish;'), '#include <begin_vertex>', 'vFinish = vec2(shade, 1.);');
    shader.fragmentShader = add(shader.fragmentShader, '#include <common>', 'varying vec2 vFinish;').replace('#include <aomap_fragment>', softShade('vec3(1.)'));
  };
  return material;
}
