import * as THREE from 'three';
import { rimHeight } from '../game/courtStage';
import type { Code } from '../game/officialSignals';
import { Basket, cords, glassFace, hinge, knotCount, loops, ring } from './net';
import { Workshop } from './parts';

// A basket: glass, ring, net and the stand that carries them. Sizes follow the basketball equipment rules of the league's
// rule book, and the ten makes are the ten the arena office sells, from a practice hoop to a championship system.

/** One side of a rule book's board: how wide and high the glass is, and the target behind the ring. */
const boards: Record<Code, { wide: number; high: number; under: number; target: readonly [number, number]; line: number }> = {
  world: { wide: 1.8, high: 1.05, under: .15, target: [.59, .45], line: .05 },
  college: { wide: 1.829, high: 1.067, under: .152, target: [.61, .457], line: .051 },
  pro: { wide: 1.829, high: 1.067, under: .152, target: [.61, .457], line: .051 },
};
/** Cosmetic equipment, derived only from the saved venue grade and installed basket tier. */
export function basketStyle(grade: number, make: number) {
  const mount = grade < 1 ? 'wall' : grade < 2 ? 'ceiling' : 'portable';
  return { mount, clear: make >= 5 } as const;
}
export type BasketVenue = { grade: number; wallX: number; roofY: number };
export type StandColours = { pad: string; trim: string };
export type StandPrints = { /** Partners on the padding. */ signs: THREE.Material[]; /** The clock above the board. */ clock: THREE.Texture };
/** The clocks' coloured lights around the glass. */
export type Lamps = { end: boolean; shot: boolean };

const drawn = new THREE.Matrix4(), point = new THREE.Vector3(), side = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3();

export class Stand {
  readonly group = new THREE.Group();
  /** What rocks when somebody dunks: everything the arms carry. */
  private readonly head = new THREE.Group();
  private readonly iron = new THREE.Group();
  private readonly moves = new Basket();
  private readonly cord: THREE.InstancedMesh;
  private readonly knots: THREE.InstancedMesh;
  private readonly owned: { dispose: () => void }[] = [];
  private readonly lamps?: Record<keyof Lamps, THREE.MeshBasicMaterial>;
  private readonly pivot = new THREE.Vector3();
  private thickness = 0;

  /** `end` is 1 for the basket on the right of the picture and -1 for the other. `make` goes from 1 to 10. */
  constructor(private readonly end: 1 | -1, make: number, code: Code, colours: StandColours, prints: StandPrints, venue: BasketVenue) {
    const own = <T extends { dispose: () => void }>(item: T) => { this.owned.push(item); return item; };
    const solid = (color: string, roughness: number, metalness = 0) => own(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    this.group.position.set(end * 12.431, rimHeight, 0);
    if (end < 0) this.group.rotation.y = Math.PI;
    const { wide, high, under, target, line } = boards[code], top = high - under, floor = -rimHeight;
    const pad = solid(colours.pad, .62), steel = solid('#4a545f', .45, .15), dark = solid('#20272f', .6, .1), chrome = solid('#c4cbd2', .3, .3), orange = solid('#e8531a', .4, .1);
    const back = glassFace + .014, { group, head, iron } = this;
    const style = basketStyle(venue.grade, make), fixed = style.mount !== 'portable';
    group.name = 'basket-' + style.mount;
    group.userData.basketStyle = style;

    // The board. Cheap ones are painted, better ones are clear, and the best are glass in an aluminium frame.
    const board = new Workshop(), clear = style.clear, ink = solid(clear ? '#ffffff' : '#14181d', .5);
    const pane = own(clear ? new THREE.MeshStandardMaterial({ color: make > 4 ? '#dcebf0' : '#eef1ea', roughness: make > 4 ? .04 : .3, metalness: 0, transparent: true, opacity: make > 4 ? .13 : .3, depthWrite: false, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: '#f4f5f2', roughness: .55 }));
    board.box(pane, [clear ? .013 : .024, high, wide], [glassFace + (clear ? .0065 : .012), top - high / 2, 0]);
    // [middle height, middle across, height, width] of each painted line.
    const [across_, up_] = target, lines = [[top - line / 2, 0, line, wide], [line / 2 - under, 0, line, wide], ...[1, -1].map(s => [top - high / 2, s * (wide - line) / 2, high - line * 2, line]),
      [-line / 2, 0, line, across_], [up_ - line * 1.5, 0, line, across_], ...[1, -1].map(s => [up_ / 2 - line, s * (across_ - line) / 2, up_ - line * 2, line])];
    for (const [y, z, tall, broad] of lines) board.box(ink, [clear ? .015 : .004, tall, broad], [glassFace + (clear ? .0065 : -.001), y, z]);
    if (make > 2) {
      const frame = make > 4 ? chrome : steel, x = back + .02;
      for (const s of [1, -1]) {
        board.box(frame, [.045, high, .028], [x, top - high / 2, s * (wide / 2 - .012)]);
        board.box(frame, [.045, .028, wide], [x, s > 0 ? top - .012 : .012 - under, 0]);
        // Behind the target, two uprights carry the ring's weight past the glass.
        board.box(frame, [.045, high, .04], [x, top - high / 2, s * .2]);
      }
      board.box(frame, [.045, .04, .44], [x, .06, 0]);
    }
    if (make > 1) {
      board.box(pad, [.066, .075, wide + .05], [glassFace + .008, -under - .026, 0], .014);
      for (const s of [1, -1]) board.box(pad, [.066, .42, .045], [glassFace + .008, -under + .19, s * (wide / 2 + .012)], .014);
    }
    // Red round the edge ends a period. Yellow along the top ends the shot clock.
    if (make > 8) {
      const lamp = () => own(new THREE.MeshBasicMaterial({ color: '#2b1113', toneMapped: false }));
      this.lamps = { end: lamp(), shot: lamp() };
      const { end: red, shot: yellow } = this.lamps, x = glassFace + .001, y = top - high / 2;
      for (const s of [1, -1]) {
        board.box(red, [.017, high - line * 2 - .02, .012], [x + .0055, y, s * (wide / 2 - line - .012)]);
        board.box(red, [.017, .012, wide - line * 2 - .024], [x + .0055, y + s * (high / 2 - line - .012), 0]);
      }
      board.box(yellow, [.017, .012, wide - line * 2 - .08], [x + .0055, top - line - .032, 0]);
    }
    const front = board.finish(own, true);
    front.name = 'backboard-' + (clear ? 'glass' : 'opaque');
    front.traverse(piece => { if ((piece as THREE.Mesh).material === pane && clear) piece.renderOrder = 2; });
    head.add(front);

    // The ring, on a hinge. Its middle is at the origin and its top edge at the height the rules give.
    const metal = new Workshop(), low = -ring.thick, [hx, hy] = hinge;
    metal.add(orange, new THREE.TorusGeometry(ring.radius, ring.thick, 10, 56), [0, low, 0], [Math.PI / 2, 0, 0]);
    metal.box(orange, [.1, .062, .135], [hx - .045, hy, 0], .008);
    metal.box(orange, [.05, .016, .12], [ring.radius + .012, low, 0]);
    for (const s of [1, -1]) {
      const turnTo = s * .72;
      metal.bar(orange, [Math.cos(turnTo) * ring.radius, low - .004, Math.sin(turnTo) * ring.radius], [hx - .03, hy - .012, s * .055], .015);
    }
    for (let i = 0; i < loops; i++) {
      const turnTo = i / loops * Math.PI * 2;
      metal.add(orange, new THREE.TorusGeometry(.0085, .0022, 4, 8), [Math.cos(turnTo) * (ring.radius - .003), low - .0135, Math.sin(turnTo) * (ring.radius - .003)], [0, -turnTo, 0]);
    }
    const parts = metal.finish(own, true);
    parts.position.set(-hx, -hy, 0);
    iron.position.set(hx, hy, 0);
    iron.add(parts);
    head.add(iron);
    head.add(new Workshop().box(orange, [.012, .114, .15], [glassFace - .006, -.05, 0]).box(steel, [.05, .13, .2], [back + .045, -.05, 0]).finish(own));

    const white = own(new THREE.MeshStandardMaterial({ color: '#f6f6f1', roughness: .8, emissive: '#5a5a55' }));
    this.cord = own(new THREE.InstancedMesh(own(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, .5, 0)), white, cords.length));
    this.knots = own(new THREE.InstancedMesh(own(new THREE.IcosahedronGeometry(1, 0)), white, knotCount - loops));
    for (const mesh of [this.cord, this.knots]) { mesh.frustumCulled = false; mesh.castShadow = mesh === this.cord; head.add(mesh); }

    const body = new Workshop(), arms = new Workshop();
    if (style.mount === 'wall') this.wallMount(body, { steel, dark, chrome }, venue.wallX - 12.431, back, top);
    else if (style.mount === 'ceiling') this.ceilingMount(body, { steel, dark, chrome }, venue.roofY - rimHeight, back, top);
    else this.portable(body, arms, { pad, steel, dark, chrome }, make, floor, back, top);
    // A clock on every basket from the first glass one. The dearest are made as one piece with the stand.
    if (make > 4) {
      const face = own(new THREE.MeshBasicMaterial({ map: prints.clock, toneMapped: false })), whole = make > 8, w = whole ? .82 : .66, h = w * .78, y = top + .3 + h / 2, x = whole ? 1.02 : .86;
      const shell = new THREE.Mesh(own(new THREE.BoxGeometry(whole ? w : .16, h, w)), [face, face, dark, dark, whole ? face : dark, whole ? face : dark]);
      shell.position.set(x, y, 0);
      head.add(shell);
      for (const s of whole ? [1, -1] : [0]) arms.bar(steel, [x, y - h / 2, s * .2], [fixed ? 1.1 : x, fixed ? top + .36 : .35, fixed ? .38 : s * .2], .05, 4);
      arms.box(dark, [whole ? w + .03 : .19, .025, w + .03], [x, y + h / 2 + .012, 0]).box(dark, [whole ? w + .03 : .19, .025, w + .03], [x, y - h / 2 - .012, 0]);
    }
    const support = body.finish(own, true);
    support.name = 'basket-support';
    group.add(support);
    // Building-mounted baskets keep the board/support fixed; the existing ring and net still animate.
    this.pivot.set(fixed ? 0 : 4.35, fixed ? 0 : -.7, 0);
    const carried = arms.finish(own, true);
    head.add(carried);
    const rocking = new THREE.Group();
    rocking.position.copy(this.pivot);
    head.position.copy(this.pivot).negate();
    rocking.add(head);
    group.add(rocking);
    this.rock = rocking;
    this.fixed = fixed;

    // Partners on the padding, facing the court and both sides.
    const [sign] = prints.signs, sheet = sign && own(new THREE.PlaneGeometry(1, .25));
    if (sheet && !fixed) for (const [size, x, y, z, turned] of [[.86, 3.585, floor + 1.45, 0, -Math.PI / 2], [1.62, 4.75, floor + .52, .606, 0], [1.62, 4.75, floor + .52, -.606, Math.PI]]) {
      const print = new THREE.Mesh(sheet, sign);
      print.scale.setScalar(size);
      print.position.set(x, y, z);
      print.rotation.y = turned;
      group.add(print);
    }
    this.weave(.003);
  }
  private readonly rock: THREE.Group;

  private readonly fixed: boolean;

  /** Wall-mounted frame: painted bracket plates, paired cantilevers and diagonal braces behind the board. */
  private wallMount(body: Workshop, { steel, dark, chrome }: Record<'steel' | 'dark' | 'chrome', THREE.Material>, wall: number, back: number, top: number) {
    const inner = wall - .18, high = top + 1.45, low = top + .5;
    for (const z of [-.36, .36]) {
      body.box(dark, [.14, 1.85, .32], [wall - .08, (high + low) / 2, z]);
      body.bar(steel, [inner, high, z], [back + .10, top - .07, z], .10, 4);
      body.bar(steel, [inner, low, z], [back + .10, .04, z], .10, 4);
      body.bar(steel, [inner, high, z], [back + .10, .04, z], .065, 4);
      body.box(chrome, [.18, top + .12, .08], [back + .08, top / 2, z]);
    }
    for (const y of [top - .07, .04]) body.bar(steel, [back + .08, y, -.7], [back + .08, y, .7], .065, 4);
  }

  /** A suspended frame meeting the hall's dedicated cross-beam rather than terminating in mid-air. */
  private ceilingMount(body: Workshop, { steel, dark, chrome }: Record<'steel' | 'dark' | 'chrome', THREE.Material>, roof: number, back: number, top: number) {
    for (const z of [-.38, .38]) {
      body.box(dark, [.50, .16, .26], [1.1, roof - .43, z]);
      body.bar(steel, [1.1, roof - .43, z], [1.1, top + .36, z], .13, 4);
      body.bar(steel, [1.1, top + .36, z], [back + .08, top - .08, z], .10, 4);
      body.bar(steel, [1.1, top + .36, z], [back + .08, .04, z], .09, 4);
      body.box(chrome, [.18, top + .12, .08], [back + .08, top / 2, z]);
    }
    for (const y of [top + .36, roof - .65]) body.bar(steel, [1.1, y, -.38], [1.1, y, .38], .09, 4);
    for (const y of [top - .08, .04]) body.bar(steel, [back + .08, y, -.7], [back + .08, y, .7], .065, 4);
  }

  /** A wheeled stand with a weighted base, two pairs of parallel arms and a ram that folds it away. */
  private portable(body: Workshop, arms: Workshop, { pad, steel, dark, chrome }: Record<'pad' | 'steel' | 'dark' | 'chrome', THREE.Material>, make: number, floor: number, back: number, top: number) {
    const grand = make > 7;
    body.box(dark, [2.06, .16, 1.14], [4.72, floor + .17, 0], .02).box(steel, [1.9, .3, 1.04], [4.75, floor + .4, 0], .02);
    // Padding: a tall front that leans back a little, and a skirt round the base.
    body.box(pad, [.12, 2.1, 1.02], [3.7, floor + 1.09, 0], .045, [0, 0, -.06]);
    for (const s of [1, -1]) {
      if (grand) {
        // The best stands hide the ironwork behind a sloping cover.
        const cover = new THREE.Shape([[0, .1], [2.02, .1], [2.02, .74], [.62, 1.98], [.1, 2.1]].map(([x, y]) => new THREE.Vector2(x, y)));
        body.add(pad, new THREE.ExtrudeGeometry(cover, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 1 }), [3.7, floor, s * .565 - .025]);
      } else body.box(pad, [2.02, .62, .07], [4.72, floor + .42, s * .565], .03);
      body.bar(steel, [4.05, floor + .5, s * .3], [4.35, -.62, s * .3], .13, 4).bar(steel, [5.35, floor + .5, s * .3], [4.75, -.18, s * .3], .09, 4).bar(steel, [4.35, -.66, s * .3], [4.75, -.18, s * .3], .09, 4);
      for (const x of [3.95, 5.5]) body.add(dark, new THREE.CylinderGeometry(.085, .085, .06, 14), [x, floor + .085, s * .48], [Math.PI / 2, 0, 0]);
      // Screw feet hold the stand down.
      for (const x of [3.86, 5.62]) body.bar(chrome, [x, floor, s * .64], [x, floor + .2, s * .64], .035).add(dark, new THREE.CylinderGeometry(.06, .07, .03, 14), [x, floor + .015, s * .64]);
      // Lower and upper arms stay parallel, so the board stays upright at every height.
      arms.bar(steel, [4.35, -.7, s * .19], [1.02, -.02, s * .19], .1, 4, .07).bar(steel, [4.75, -.22, s * .19], [1.42, .46, s * .19], .08, 4, .06);
      arms.bar(steel, [1.02, -.02, s * .19], [1.42, .46, s * .19], .08, 4, .06).bar(steel, [1.02, -.02, s * .19], [back + .04, -.02, s * .19], .09, 4, .07);
      // Stays from the arms to the corners of the board.
      arms.bar(steel, [1.42, .46, s * .19], [back + .04, top - .1, s * .62], .045).bar(steel, [1.42, .46, s * .19], [back + .04, .34, s * .2], .05).bar(steel, [1.02, -.02, s * .19], [back + .04, .02, s * .72], .04);
    }
    body.box(pad, [2, .06, 1.16], [4.74, floor + (grand ? .72 : .6), 0], .025);
    if (grand) body.box(pad, [1.86, .05, 1.1], [5.02, floor + 1.36, 0], .02, [0, 0, -.725]);
    for (const [x, y] of [[4.35, -.7], [4.75, -.22]]) { body.bar(chrome, [x, y, -.38], [x, y, .38], .06); }
    for (const [x, y] of [[1.02, -.02], [1.42, .46], [2.7, -.36], [3.1, .11]]) arms.bar(steel, [x, y, -.22], [x, y, .22], .06);
    arms.box(pad, [1.24, .16, .56], [back + .68, -.13, 0], .035);
    // The ram and, on the dearer makes, a second one.
    for (const z of grand ? [.09, -.09] : [0]) body.bar(dark, [4.72, floor + .55, z], [3.72, -1.18, z], .1, 12).bar(chrome, [3.72, -1.18, z], [3.05, -.44, z], .055, 12);
  }

  /** Lights the edges of the glass. */
  signal({ end, shot }: Lamps) {
    this.lamps?.end.color.set(end ? '#ff1f2d' : '#2b1113');
    this.lamps?.shot.color.set(shot ? '#ffd21f' : '#2b2611');
  }

  /** Moves on by `dt` seconds. The ball is where the recording puts it, and only the basket gives way. */
  update(dt: number, [x, y, z]: readonly [number, number, number], pull: number, radius: number, eye: THREE.Vector3, pixel: number) {
    const { end, moves } = this, was = moves.awake;
    moves.update(dt, [(x - end * 12.431) * end, y - rimHeight, z * end], pull, radius);
    // Thin cord far from the camera is drawn as wide as a good part of a pixel, or it would shimmer and vanish.
    const thick = Math.max(.0027, eye.distanceTo(this.group.position) * pixel * .42);
    if (moves.awake || was || Math.abs(thick - this.thickness) > this.thickness * .04) this.weave(thick);
    this.iron.rotation.z = moves.tilt;
    this.rock.rotation.z = this.fixed ? 0 : moves.sway / 3.6;
  }

  private weave(thick: number) {
    const { at } = this.moves, { cord, knots } = this;
    this.thickness = thick;
    cords.forEach(([a, b], i) => {
      point.fromArray(at, a * 3);
      along.fromArray(at, b * 3).sub(point);
      const long = along.length() || 1e-6;
      along.divideScalar(long);
      side.set(along.y, -along.x, 0);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      across.crossVectors(side, along);
      drawn.makeBasis(side.multiplyScalar(thick), along.multiplyScalar(long), across.multiplyScalar(thick)).setPosition(point);
      cord.setMatrixAt(i, drawn);
    });
    for (let i = loops; i < knotCount; i++) knots.setMatrixAt(i - loops, drawn.makeScale(thick * 1.75, thick * 1.75, thick * 1.75).setPosition(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]));
    cord.instanceMatrix.needsUpdate = knots.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.owned.forEach(item => item.dispose()); }
}
