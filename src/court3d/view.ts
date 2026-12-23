import * as THREE from 'three';
import { ballRadius, metre, planStage, rimHeight, type Build, type Handover, type Stage, type StagePlan, type Vec } from '../game/courtStage';
import type { Scene, Side } from '../game/courtMotion';
import type { CourtCamera } from '../game/courtBroadcast';
import { clubStrip, hash, type KitSide } from '../game/clubVisuals';
import { blend, clubTheme } from '../game/clubTheme';
import type { Team } from '../types/basketball';
import { buildHall, type Hall } from './arena';
import { athleteModel, officialModel, type Model, type Officials } from './athleteModel';
import { Athlete, type Weave } from './body';
import { crowdModel } from './crowd';
import { measurementsOf, officialLook, officialSize, playerLook, squadNumber } from './looks';
import { Polish, reflects } from './polish';
import { numbered, Referee } from './referee';
import { clothMaterials, knit, pores, skinMaterial, suitMaterial } from './surfaces';
import { arenaLettering } from '../data/clubCulture';
import { leagueForClub, type Competition } from '../data/competitions';
import { courtPartners, type Held } from '../game/kitPlacement';
import { fittingsOf, type Fittings } from '../game/arenaFittings';
import type { HallClock } from '../game/hallClock';
import { crewFor, type Fixture, type Official } from '../game/officials';
import { bannerTexture, boardTexture, floorTexture, hairTexture, kitSheet, lettering, partnerArt, ClockFace, ScoreFace, shirtTexture, signTexture, type KitSheet, wallTexture } from './textures';

export type MatchLook = { home: Team; away: Team; kits: Record<Side, KitSide>; neutral?: boolean; grade?: number; /** What the hall is fitted with, if the match recorded it. */ fittings?: Fittings; competition?: Competition; held?: Record<Side, Held>; crew: Fixture; floor: SVGSVGElement };
export type Scoreline = Parameters<ScoreFace['draw']>[0];
export type Shot = { camera: CourtCamera; follow: boolean };

const lens: Record<Exclude<CourtCamera, 'corner'>, { fov: number; follow: number }> = { broadcast: { fov: 25, follow: 18 }, tactical: { fov: 36, follow: 23 }, courtside: { fov: 40, follow: 27 }, basket: { fov: 58, follow: 40 } };

export class CourtView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1000 / 546, .3, 130);
  private readonly key: THREE.DirectionalLight;
  private readonly ball: THREE.Mesh;
  private readonly marker: THREE.Mesh;
  private readonly score = new ScoreFace();
  private readonly clock = new ClockFace();
  private readonly polish = new Polish();
  private readonly people = new Map<string, Athlete>();
  private readonly sizes = new Map<string, ReturnType<typeof measurementsOf>>();
  private readonly owned: { dispose: () => void }[] = [];
  private model?: Model;
  private officials?: Officials;
  private readonly crew: Referee[] = [];
  private paints?: { skin: Record<'dark' | 'light', THREE.Material>; hair: Record<Weave, THREE.Material>; cloth: ConstructorParameters<typeof Athlete>[4]['cloth'] };
  /** Whether loose cloth moves by itself. */
  private flowing = true;
  private hall?: Hall;
  private match?: MatchLook;
  private sheets?: Record<Side, KitSheet>;
  private readonly aim = new THREE.Vector3(0, 1.2, 0);
  private readonly stand = new THREE.Vector3();
  private settled = false;
  /** Which basket the camera under the basket is at. */
  private end = 1;
  private ratio: number;
  private gone = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.ratio);
    this.scene.background = new THREE.Color('#070b11');
    this.scene.fog = new THREE.Fog('#070b11', 38, 78);
    this.scene.add(new THREE.HemisphereLight('#e8f1ff', '#7a4e2a', 1.25));
    this.key = new THREE.DirectionalLight('#fff4e2', 2.6);
    this.key.position.set(5, 21, 7);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    Object.assign(this.key.shadow.camera, { left: -17, right: 17, top: 11, bottom: -11, near: 4, far: 36 });
    this.key.shadow.bias = -.0004;
    this.key.shadow.normalBias = .045;
    const fill = new THREE.DirectionalLight('#cfe0ff', .7);
    fill.position.set(-9, 12, 14);
    this.scene.add(this.key, fill);
    reflects(...this.scene.children);

    this.ball = new THREE.Mesh(this.own(new THREE.SphereGeometry(ballRadius, 24, 16)), this.own(new THREE.MeshStandardMaterial({ map: this.own(leather()), roughness: .75 })));
    this.ball.castShadow = true;
    this.marker = new THREE.Mesh(this.own(new THREE.RingGeometry(.46, .56, 40)), this.own(new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .85, depthWrite: false })));
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    this.scene.add(this.ball, this.marker);
    reflects(this.ball);
    this.owned.push(this.score.texture, this.clock.texture, this.polish, this.renderer);
  }

  private own<T extends { dispose: () => void }>(item: T) { this.owned.push(item); return item; }

  /** Dress the hall and both squads. Resolves when everything needed for a first picture has loaded. */
  async dress(match: MatchLook) {
    const { competition = leagueForClub(match.home.id) } = match;
    const shown = courtPartners(match.home, competition, match.neutral, match.held?.home);
    const artwork = [...new Set(Object.values(shown).flat().map(partner => partner.artwork))];
    const { code } = crewFor(match.crew.rules), skins = athleteModel();
    const [home, away, face, model, officials, crowd, ...loaded] = await Promise.all([kitSheet(match.home, match.kits.home, competition, match.held?.home), kitSheet(match.away, match.kits.away, competition, match.held?.away), lettering(match.home), skins, skins.then(({ skins }) => officialModel(code, skins)), crowdModel(),
      ...artwork.map(partnerArt)]);
    const art = (at: keyof typeof shown) => shown[at].map(partner => loaded[artwork.indexOf(partner.artwork)]).filter(one => one !== undefined);
    const wide = Math.min(4096, this.renderer.capabilities.maxTextureSize);
    const floor = await floorTexture(match.floor, face, wide);
    if (this.gone) { [floor, officials.shirt, officials.folds, ...Object.values(model.skins)].forEach(picture => picture.dispose()); return false; }
    this.model = model;
    this.officials = officials;
    this.own(officials.shirt);
    this.own(officials.folds);
    const hair = this.own(model.skins.hair), fine = this.own(pores()), weave = this.own(knit());
    const locks = (weave: Weave) => this.own(new THREE.MeshStandardMaterial({ map: this.own(hairTexture(weave)), vertexColors: true, alphaTest: .3, alphaToCoverage: true, roughness: .85 }));
    this.paints = { skin: { dark: this.own(skinMaterial(this.own(model.skins.dark), hair, fine)), light: this.own(skinMaterial(this.own(model.skins.light), hair, fine)) }, hair: { strands: locks('strands'), curls: locks('curls'), rows: locks('rows') },
      cloth: (map, drift, net) => clothMaterials(map, weave, drift, net) };
    this.match = match;
    this.sheets = { home, away };
    const theme = clubTheme(match.home), strip = clubStrip(match.home, 'home'), other = away.strip;
    const plain = { family: '"Barlow Condensed", sans-serif', weight: 700 };
    const body = match.neutral ? '#152238' : blend(theme.primary, '#0b1118', .3), ink = match.neutral ? '#fdb802' : '#ffffff';
    const names = match.neutral ? [match.home.name, match.away.name] : [match.home.name, arenaLettering(match.home, competition)], partners = art('boards'), seats = art('table');
    const between = [...names, ...names].flatMap((name, i) => partners.length ? [name, partners[i % partners.length]] : [name]);
    const ribbon = this.own(boardTexture(between, match.neutral ? plain : face, body, ink, strip.trim, 4096, 110));
    const table = this.own(boardTexture([seats[0] ?? match.home.shortName, match.home.name, seats[1] ?? match.home.shortName], match.neutral ? plain : face, body, ink, strip.trim, 1536, 188));
    const printed = (at: 'baskets' | 'banners') => [...new Set(art(at))].map(one => this.own(signTexture(one, strip.trim)));
    const signs = { baskets: printed('baskets'), banners: printed('banners') };
    const banner = this.own(bannerTexture(match.home.shortName, match.neutral ? plain : face, body, ink, strip.trim, strip.motif));
    const grade = match.neutral ? 3 : match.grade ?? 1;
    this.hall = buildHall(grade, fittingsOf(grade, match.neutral ? undefined : match.fittings), code, { body: match.neutral ? '#1b2c46' : strip.body, motif: strip.motif, trim: strip.trim, away: other.body, awayTrim: other.trim },
      { ribbon, table, screen: this.score.texture, clock: this.clock.texture, banner, signs, wall: this.own(wallTexture()) }, crowd, true);
    this.owned.push(this.hall);
    const boards = new THREE.Mesh(this.own(new THREE.PlaneGeometry(1000 * metre, 546 * metre)), this.polish.apply(this.own(new THREE.MeshStandardMaterial({ map: this.own(floor), roughness: .38, metalness: 0 }))));
    boards.rotation.x = -Math.PI / 2;
    boards.receiveShadow = true;
    this.scene.add(boards, this.hall.group);
    reflects(...this.hall.shiny);
    return true;
  }

  plan(from: Scene, to: Scene, previous?: Stage): StagePlan {
    const builds = new Map(to.tokens.map(({ id, side }): [string, Build] => {
      const { height, reach, jump } = this.measured(side, id);
      return [side + id, { stature: height / 100, reach: reach / 100, jump }];
    }));
    const handover: Handover | undefined = previous && { ball: previous.ball, actors: previous.actors };
    return planStage(from, to, builds, handover);
  }

  private measured(side: Side, id: string) {
    const key = side + id, known = this.sizes.get(key) ?? measurementsOf(this.match?.[side].roster.find(player => player.id === id) ?? { id });
    this.sizes.set(key, known);
    return known;
  }

  private athlete(side: Side, id: string, name: string) {
    const key = side + id;
    let athlete = this.people.get(key);
    if (!athlete && this.match && this.sheets && this.model && this.paints) {
      const team = this.match[side], player = team.roster.find(row => row.id === id) ?? { id };
      const shirt = this.own(shirtTexture(this.sheets[side], name.trim().split(/\s+/u).at(-1) ?? '', squadNumber(team, id)));
      athlete = new Athlete(this.model, playerLook(player, team, this.match.kits[side]), this.measured(side, id), shirt, this.paints);
      this.people.set(key, athlete);
      this.owned.push(athlete);
      this.scene.add(athlete.root);
      reflects(athlete.root);
    }
    return athlete;
  }

  /** The three referees, in the shirt their rule book gives them. Built together, because all three are always on the floor. */
  private dressCrew(crew: readonly Official[]) {
    if (this.crew.length || !this.officials || !this.match || !this.paints) return;
    const { model, suit, shirt, folds } = this.officials, { crew: { seed, rules } } = this.match, plain = this.own(suitMaterial(shirt, folds)), pro = crewFor(rules).code === 'pro';
    for (const { who, stature } of crew) {
      // Numbers go up to 99 and no two of a crew share one.
      const number = String(hash(`official-number:${seed}`) % 30 + 1 + who * 23), cloth = pro ? this.own(suitMaterial(this.own(numbered(shirt, suit, number)), folds)) : plain;
      const referee = this.own(new Referee(model, suit, officialLook(seed, who), officialSize(seed, who, stature), cloth, this.paints));
      this.crew.push(referee);
      this.scene.add(referee.root);
      reflects(referee.root);
    }
  }

  resize(width: number, height: number) {
    this.renderer.setSize(Math.max(2, width), Math.max(2, height), false);
    this.camera.aspect = width / Math.max(1, height);
  }
  /** The polish goes first, then the moving cloth, then pixels, then the finer shadow. Returns false once there is nothing left to give up. */
  lighten() {
    if (this.polish.on) this.polish.on = false;
    else if (this.flowing) {
      this.flowing = false;
      this.people.forEach(athlete => athlete.sway());
    } else if (this.ratio > .75) {
      this.ratio = Math.max(.7, this.ratio * .75);
      this.renderer.setPixelRatio(this.ratio);
    } else if (this.key.shadow.mapSize.x > 1024) {
      this.key.shadow.mapSize.set(1024, 1024);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    } else return false;
    return true;
  }

  /** What the scoreboard and the clocks above the baskets say. */
  scoreline(board: Scoreline, colours: [string, string], clock?: HallClock) {
    this.score.draw({ ...board, time: clock?.time }, colours);
    this.clock.draw(clock?.time ?? '', clock?.shot);
    this.hall?.baskets.forEach(basket => basket.signal({ end: clock?.over ?? false, shot: clock?.shot === 0 }));
  }
  /** The next frame should cut to the action, as a director does, rather than swing across the hall. */
  cut() { this.settled = false; }

  render(stage: Stage, shot: Shot, time: number, dt: number, extra: { name: (id: string, side: Side) => string; focus?: string; ring: string; joy: [number, number]; crew: readonly Official[]; /** The play ends in a dunk, the one time anybody may pull on the ring. */ dunk: boolean }) {
    const present = new Set<string>();
    this.marker.visible = false;
    for (const actor of stage.actors) {
      const key = actor.side + actor.id, athlete = this.athlete(actor.side, actor.id, extra.name(actor.id, actor.side));
      if (!athlete) continue;
      present.add(key);
      athlete.root.visible = true;
      athlete.pose(actor, time);
      if (this.flowing) athlete.sway(dt);
      if (key === extra.focus) {
        this.marker.visible = true;
        this.marker.position.set(actor.x, .012, actor.z);
        (this.marker.material as THREE.MeshBasicMaterial).color.set(extra.ring);
      }
    }
    for (const [key, athlete] of this.people) if (!present.has(key)) athlete.root.visible = false;
    this.dressCrew(extra.crew);
    for (const official of extra.crew) this.crew[official.who]?.pose({ ...official, reach: official.reach && { right: official.reach, weight: 1 } }, time);
    this.ball.position.set(...stage.ball);
    this.ball.rotation.set(stage.spin, stage.spin * .13, .3);
    for (const crowd of this.hall?.crowds ?? []) crowd.update(time, ...extra.joy);
    this.direct(stage.ball, shot, dt);
    this.swing(stage, dt, extra.dunk);
    // Nobody is drawn right in front of the lens.
    for (const { root } of this.crew) root.visible = Math.hypot(root.position.x - this.camera.position.x, root.position.z - this.camera.position.z) > 1.7;
    this.polish.draw(this.renderer, this.scene, this.camera, shot.camera !== 'tactical');
    this.renderer.render(this.scene, this.camera);
  }

  /** The nets answer the ball. The ring itself stays where it is unless a dunker hangs on it. */
  private swing({ actors, ball }: Stage, dt: number, dunk: boolean) {
    const pixel = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / this.renderer.domElement.height;
    this.hall?.baskets.forEach((basket, i) => {
      let pull = 0;
      if (dunk) for (const { reach, lift } of actors) if (lift > .1) for (const hand of [reach.left, reach.right]) {
        if (hand && Math.abs(Math.hypot(hand[0] - (i ? -12.431 : 12.431), hand[2]) - .24) < .06 && Math.abs(hand[1] - rimHeight) < .1) pull = Math.max(pull, reach.weight);
      }
      basket.update(dt, ball, pull, ballRadius, this.camera.position, pixel);
    });
  }

  private direct([x, y, z]: Vec, { camera, follow }: Shot, dt: number) {
    const bound = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));
    const want = new THREE.Vector3(), from = new THREE.Vector3();
    if (camera === 'tactical') {
      want.set(follow ? bound(x, 9) : 0, 0, follow ? bound(z, 4) * .7 : .2);
      from.set(want.x, 25, want.z + 3.2);
    } else if (camera === 'corner') {
      want.set(bound(x, 12) * (follow ? .85 : .55) - (follow ? 0 : 1), follow ? 1.3 : .7, bound(z, 6) * (follow ? .6 : .3));
      from.set(-17.4, 7.6, 14.2);
    } else if (camera === 'courtside') {
      // Someone kneeling by the near touchline.
      want.set(bound(x, 12.5), follow ? Math.max(1.2, y * .8) : 1.25 + Math.max(0, y - 2) * .3, bound(z, 6) * (follow ? .8 : .4) - .8);
      from.set(bound(x, 12) * .72, 1.5, 11.2);
    } else if (camera === 'basket') {
      // Beside the stanchion. It changes ends with the play, and a cut is clearer than a dash across the hall.
      if (x * this.end < (this.settled ? -2 : 0)) { this.end = -this.end; this.settled = false; }
      want.set(this.end * 9.4 + (bound(x, 13) - this.end * 9.4) * (follow ? .8 : .45), 1.5 + Math.max(0, y - 1.4) * (follow ? .7 : .45), bound(z, 6) * (follow ? .8 : .5));
      from.set(this.end * 15.1, 1.35, 3.3);
    } else {
      want.set(bound(x, 13) * (follow ? .88 : .6), (follow ? 1.35 : 1.25) + Math.max(0, y - 3.2) * .12, bound(z, 6) * (follow ? .35 : .1) - .6);
      from.set(bound(x, 13) * (follow ? .62 : .4), 8.4, 22.5);
    }
    // From the corner one basket is twice as far away as the other, so that camera zooms with the play.
    const away = from.distanceTo(want), fov = camera !== 'corner' ? lens[camera][follow ? 'follow' : 'fov']
      : follow ? bound(480 / away, 28) : bound(700 / away, 40);
    if (this.hall) {
      this.hall.overhead.visible = camera !== 'tactical';
      this.hall.ceiling.visible = camera === 'courtside' || camera === 'basket';
    }
    // An operator eases after the ball instead of being bolted to it.
    const ease = this.settled ? 1 - Math.exp(-dt * 2.6) : 1;
    this.aim.lerp(want, ease);
    this.stand.lerp(from, ease);
    // A narrow window keeps the same width of court in shot.
    const tall = THREE.MathUtils.degToRad(fov), widest = 1000 / 546;
    const angle = this.camera.aspect < widest ? 2 * Math.atan(Math.tan(tall / 2) * widest / this.camera.aspect) : tall;
    this.camera.fov = this.settled ? THREE.MathUtils.lerp(this.camera.fov, THREE.MathUtils.radToDeg(angle), ease) : THREE.MathUtils.radToDeg(angle);
    this.settled = true;
    this.camera.position.copy(this.stand);
    this.camera.lookAt(this.aim);
    this.camera.updateProjectionMatrix();
  }

  /** Where a point in the hall falls on the picture, as fractions of its width and height. */
  project(point: Vec): [number, number] {
    const p = new THREE.Vector3(...point).project(this.camera);
    return [(p.x + 1) / 2, (1 - p.y) / 2];
  }

  dispose() {
    this.gone = true;
    this.owned.forEach(item => item.dispose());
    this.owned.length = 0;
    this.renderer.forceContextLoss();
  }
}

function leather() {
  const pen = document.createElement('canvas').getContext('2d')!;
  pen.canvas.width = 512; pen.canvas.height = 256;
  pen.fillStyle = '#d4641f';
  pen.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 5200; i++) {
    pen.fillStyle = i % 2 ? 'rgba(90,30,5,.16)' : 'rgba(255,170,100,.14)';
    pen.fillRect((i * 97.31) % 512, (i * 53.77 + i * i * .013) % 256, 2, 2);
  }
  pen.strokeStyle = '#2a130a';
  pen.lineWidth = 5;
  pen.beginPath();
  pen.moveTo(0, 128); pen.lineTo(512, 128);
  for (const x of [128, 384]) { pen.moveTo(x, 0); pen.lineTo(x, 256); }
  for (let x = 0; x <= 512; x += 4) pen[x ? 'lineTo' : 'moveTo'](x, 128 + Math.cos(x / 512 * Math.PI * 4) * 74);
  for (let x = 0; x <= 512; x += 4) pen[x ? 'lineTo' : 'moveTo'](x, 128 - Math.cos(x / 512 * Math.PI * 4) * 74);
  pen.stroke();
  const texture = new THREE.CanvasTexture(pen.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
