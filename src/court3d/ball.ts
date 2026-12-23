import * as THREE from 'three';
import { ballRadius, type Vec } from '../game/courtStage';
import type { BallDesign } from '../game/matchBall';
import { asTexture } from './textures';

// The match ball. Its seams, grooves, pebbles and lettering are worked out for each dot on screen from where that dot is on
// the ball, so they are as sharp from under the basket as from the back row, and nothing is stretched at the poles.

const pattern = `
varying vec3 vOnBall; varying mat3 vTurn;
uniform vec3 hide, band, channel, ink; uniform float twelve, grain, matt; uniform sampler2D marks;
vec3 cellNoise(vec3 cell) { cell = fract(cell * vec3(.1031, .1030, .0973)); cell += dot(cell, cell.yxz + 33.33); return fract((cell.xxy + cell.yxx) * cell.zyx); }
// Leather is pressed into small round pebbles, packed together but never in rows.
// Gives the way up the nearest one and how high its side is here.
vec4 pebble(vec3 at) {
  vec3 cell = floor(at - .5), part = at - .5 - cell, to = vec3(1.);
  for (int i = 0; i < 8; i++) { vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2), d = o + (cellNoise(cell + o) - .5) * .62 - part; if (dot(d, d) < dot(to, to)) to = d; }
  float off = min(1., length(to) / .62);
  return vec4(to / .62 * (1. - off * off) * 2.6, 1. - off * off);
}
vec3 bumped(vec3 at, vec3 out_, float height) {
  vec3 dx = dFdx(at), dy = dFdy(at), rx = cross(dy, out_), ry = cross(out_, dx);
  float det = dot(dx, rx);
  return normalize(abs(det) * out_ - sign(det) * (dFdx(height) * rx + dFdy(height) * ry));
}
float seam, raised, printed; vec3 onBall, up_;
void drawBall() {
  onBall = normalize(vOnBall);
  vec3 a = abs(onBall);
  // Two seams run right round the ball. A third loops round each side, longer from front to back than from top to bottom.
  float side = acos(min(1., a.x)), wide = max(1e-5, onBall.y * onBall.y + onBall.z * onBall.z);
  float turn = (onBall.z * onBall.z - onBall.y * onBall.y) / wide, slope = .76 * onBall.y * onBall.z / wide / max(.2, sin(side));
  float loop = .925 + .19 * turn, straight = 1. / sqrt(1. + slope * slope), strip = (1.5707963 - side) / (1.5707963 - loop);
  float away = min(min(asin(min(1., a.x)), asin(min(1., a.y))), abs(side - loop) * straight);
  if (twelve > .5) away = min(away, abs(side - mix(loop, 1.5707963, .5)) * straight);
  float dot_ = max(fwidth(away), 1e-4);
  // The valve sits in the seam at one end.
  float valve = smoothstep(.03, .022, acos(clamp(-onBall.x, -1., 1.)));
  seam = smoothstep(.024 - dot_, .024 + dot_, away) * (1. - valve * .6);
  float groove = smoothstep(.012, .05, away);
  float turnSign = onBall.x * onBall.y * onBall.z > 0. ? 1. : 0., facing = sign(onBall.x) * sign(onBall.y);
  // Lettering: the league's mark on the four large panels and a small line up the front and the back.
  vec2 big = vec2(-onBall.z * facing, asin(a.y) - .43), small = vec2(asin(a.y) - .5, (twelve > .5 ? .25 : .5) - strip);
  float shown = 0.;
  if (side < loop && abs(big.x) < .44 && abs(big.y) < .165) shown = texture2D(marks, vec2(big.x / .88 + .5, .5 + (big.y / .33 + .5) * .5)).a;
  if (turnSign > .5 && strip > 0. && strip < 1. && abs(small.x) < .4 && abs(small.y) < .2) shown = texture2D(marks, vec2(small.x / .8 + .5, (small.y / .4 + .5) * .5)).a;
  printed = shown;
  vec3 at = onBall * 50.;
  float fine = 1. - smoothstep(.3, 1.1, length(fwidth(at)));
  float shows = fine * grain * smoothstep(.024, .05, away) * (1. - shown * .55);
  vec4 bead = pebble(at);
  raised = bead.w * shows + (1. - fine) * .5 * grain;
  up_ = (bead.xyz - onBall * dot(bead.xyz, onBall)) * shows;
  float pale = twelve > .5 && strip > .5 && strip < 1. ? 1. : 0.;
  vec3 cover = mix(hide, band, pale) * (.8 + .24 * raised);
  // Hands darken a ball a little in broad patches.
  cover *= .97 + .05 * sin(onBall.x * 5.1 + 1.) * sin(onBall.y * 4.3 + 2.) * sin(onBall.z * 6.1);
  diffuseColor.rgb = mix(channel, mix(cover, ink, shown * .92), seam);
  raised = groove * .0016;
}`;

export class MatchBall {
  readonly mesh: THREE.Mesh;
  private readonly owned: { dispose: () => void }[] = [];
  private spun = 0;
  constructor(design: BallDesign) {
    const own = <T extends { dispose: () => void }>(item: T) => { this.owned.push(item); return item; };
    const paint = (hex: string) => ({ value: new THREE.Color(hex) });
    const uniforms = { hide: paint(design.hide), band: paint(design.band), channel: paint(design.channel), ink: paint(design.ink),
      twelve: { value: design.panels === 12 ? 1 : 0 }, grain: { value: design.grain }, matt: { value: design.matt }, marks: { value: own(lettered(design)) } };
    const material = own(new THREE.MeshStandardMaterial({ roughness: design.matt }));
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = 'varying vec3 vOnBall; varying mat3 vTurn;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOnBall = position;\n  vTurn = normalMatrix;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', pattern.replace('drawBall() {', 'drawBall(inout vec4 diffuseColor) {') + '\nvoid main() {')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  drawBall(diffuseColor);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(.92, matt - .12 * printed, seam);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(bumped(-vViewPosition, normal, raised) - vTurn * up_ * .3 * seam);');
    };
    this.mesh = new THREE.Mesh(own(new THREE.SphereGeometry(ballRadius, 40, 28)), material);
    this.mesh.castShadow = true;
    this.mesh.quaternion.setFromEuler(new THREE.Euler(.35, .6, .2));
  }

  /** Moves the ball. A shot carries backspin and a ball on the floor turns the way it goes, always about a level axis. */
  move([x, y, z]: Vec, spin: number) {
    const { position, quaternion } = this.mesh, dx = x - position.x, dz = z - position.z, far = Math.hypot(dx, dz), change = spin - this.spun;
    this.spun = spin;
    position.set(x, y, z);
    if (far > 1e-4 && far < 2 && Math.abs(change) < 2) heading.set(-dz / far, 0, dx / far);
    if (Math.abs(change) < 2) quaternion.premultiply(turn.setFromAxisAngle(heading, change)).normalize();
  }
  dispose() { this.owned.forEach(item => item.dispose()); }
}
const heading = new THREE.Vector3(0, 0, 1), turn = new THREE.Quaternion();

/** The two pieces of lettering, one above the other. */
function lettered({ mark, under }: BallDesign) {
  const pen = Object.assign(document.createElement('canvas'), { width: 512, height: 384 }).getContext('2d')!;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = '#fff';
  const line = (text: string, y: number, height: number, slant: string) => {
    pen.font = `${slant} 800 ${height}px "Barlow Condensed", sans-serif`;
    const wide = pen.measureText(text).width, squeeze = Math.min(1, 470 / wide);
    pen.save();
    pen.translate(256, y);
    pen.scale(squeeze, 1);
    pen.fillText(text, 0, 0);
    pen.restore();
  };
  line(mark, 88, 150, 'italic');
  pen.fillRect(96, 168, 320, 7);
  line(under, 258, 62, 'normal');
  line('SIZE 7', 330, 46, 'normal');
  return asTexture(pen.canvas);
}
