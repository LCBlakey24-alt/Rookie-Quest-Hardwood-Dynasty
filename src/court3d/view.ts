import * as THREE from 'three';
import { ballRadius, metre, planStage, rimHeight, type Build, type Handover, type Stage, type StagePlan, type Vec } from '../game/courtStage';
import type { Scene, Side } from '../game/courtMotion';
import type { CameraCapture } from '../game/broadcastEquipment';
import type { CourtCamera } from '../game/courtBroadcast';
import type { Take } from '../game/courtDirector';
import { clubStrip, hash, type KitSide } from '../game/clubVisuals';
import { blend, clubTheme } from '../game/clubTheme';
import type { Team } from '../types/basketball';
import { ballFor } from '../game/matchBall';
import { buildHall, type Hall } from './arena';
import { athleteModel, officialModel, type Model, type Officials } from './athleteModel';
import { MatchBall } from './ball';
import { Athlete, type Weave } from './body';
import { crowdModel } from './crowd';
import { FootShade } from './ground';
import { HallLight } from './light';
import { measurementsOf, officialLook, officialSize, playerLook, squadNumber } from './looks';
import { Polish, reflects } from './polish';
import { numbered, Referee } from './referee';
import { clothMaterials, knit, pores, skinMaterial, suitMaterial } from './surfaces';
import { arenaLettering } from '../data/clubCulture';
import { leagueForClub, type Competition } from '../data/competitions';
import { courtPartners, type Held } from '../game/kitPlacement';
import { boardsAllRound, fittingsOf, type Fittings } from '../game/arenaFittings';
import type { HallClock } from '../game/hallClock';
import { crewFor, type Fixture, type Official } from '../game/officials';
import { apronTexture, bannerTexture, boardTexture, floorTexture, hairTexture, kitSheet, lettering, partnerArt, ClockFace, ScoreFace, shirtTexture, signTexture, wallTexture, type KitSheet } from './textures';

export type MatchLook = { home: Team; away: Team; kits: Record<Side, KitSide>; neutral?: boolean; grade?: number; /** What the hall is fitted with, if the match recorded it. */ fittings?: Partial<Fittings>; cameraCapture?: CameraCapture; competition?: Competition; held?: Record<Side, Held>; crew: Fixture; floor: SVGSVGElement };
export type Scoreline = Parameters<ScoreFace['draw']>[0];
export type Shot = { camera: CourtCamera; follow: boolean; /** What the television camera is on. */ take?: Take };

const lens: Record<Exclude<CourtCamera, 'corner' | 'television'>, { fov: number; follow: number }> = { broadcast: { fov: 20.5, follow: 15 }, tactical: { fov: 36, follow: 23 }, courtside: { fov: 31, follow: 22 }, basket: { fov: 52, follow: 36 }, reverse: { fov: 23, follow: 17 }, backboard: { fov: 67, follow: 50 } };

export class CourtView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1000 / 546, .3, 130);
  private readonly light = new HallLight();
  private ball?: MatchBall;
  private readonly marker: THREE.Mesh;
  private readonly score = new ScoreFace();
  private readonly clock = new ClockFace();
  private readonly polish = new Polish();
  private readonly shade = new FootShade();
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
  /** What the television camera was last on, and where it stood for a close shot. */
  private showing = '';
  private readonly spot = new THREE.Vector3();
  /** Which basket the camera under the basket is at. */
  private end = 1;
  private ratio: number;
  private gone = false;

  constructor(canvas: HTMLCanvasElement, private readonly lowPower = false, private readonly lite = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: lowPower ? 'default' : 'high-performance' });
    if (lowPower) { this.polish.on=false; this.flowing=false; }
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = !lowPower;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.ratio = lowPower ? (lite ? .6 : .75) : Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.ratio);
    this.scene.background = new THREE.Color('#070b11');
    this.scene.fog = new THREE.Fog('#070b11', 38, 78);
    this.scene.add(this.light.group, this.shade.mesh);
    reflects(...this.scene.children);

    this.marker = new THREE.Mesh(this.own(new THREE.RingGeometry(.46, .56, 40)), this.own(new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .85, depthWrite: false })));
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    this.scene.add(this.marker);
    this.owned.push(this.score.texture, this.clock.texture, this.polish, this.light, this.shade, this.renderer);
  }

  private own<T extends { dispose: () => void }>(item: T) { this.owned.push(item); return item; }

  /** Dress the hall and both squads. Resolves when everything needed for a first picture has loaded. */
  async dress(match: MatchLook) {
    const { competition = leagueForClub(match.home.id) } = match;
    const shown = courtPartners(match.home, competition, match.neutral, match.held?.home);
    const artwork = [...new Set(Object.values(shown).flat().map(partner => partner.artwork))];
    const { code } = crewFor(match.crew.rules), skins = athleteModel();
    const [home, away, face, model, officials, crowd, ...loaded] = await Promise.all([kitSheet(match.home, match.kits.home, competition, match.held?.home), kitSheet(match.away, match.kits.away, competition, match.held?.away), lettering(match.home), skins, skins.then(({ skins }) => officialModel(code, skins)), this.lite ? Promise.resolve(undefined) : crowdModel(),
      ...artwork.map(partnerArt)]);
    const art = (at: keyof typeof shown) => shown[at].map(partner => loaded[artwork.indexOf(partner.artwork)]).filter(one => one !== undefined);
    const wide = Math.min(this.lowPower ? (this.lite ? 768 : 1024) : 4096, this.renderer.capabilities.maxTextureSize);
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
    if(this.lowPower) this.light.plain(this.scene);
    else this.light.furnish(this.renderer, this.scene, '#c98f55', blend(match.neutral ? '#1b2c46' : strip.body, '#39424e', .55), grade < 2);
    const fittings=fittingsOf(grade,match.neutral?undefined:match.fittings);
    if(match.cameraCapture)fittings.cameras=match.cameraCapture.level;
    this.hall = buildHall({ grade, fittings, code, ring: boardsAllRound(competition), crowd, colours: { body: match.neutral ? '#1b2c46' : strip.body, motif: strip.motif, trim: strip.trim, away: other.body, awayTrim: other.trim },
      prints: { ribbon, table, screen: this.score.texture, clock: this.clock.texture, banner, signs, wall: this.own(wallTexture()), apron: this.own(apronTexture(blend(match.neutral ? '#1b2c46' : strip.body, '#10161e', .5))) } });
    this.owned.push(this.hall);
    const boardMaterial=this.own(new THREE.MeshStandardMaterial({map:this.own(floor),color:'#d8d0c8',roughness:.6,envMapIntensity:.3}));
    const boards = new THREE.Mesh(this.own(new THREE.PlaneGeometry(1000 * metre, 546 * metre)),this.lowPower ? boardMaterial : this.polish.apply(boardMaterial));
    boards.rotation.x = -Math.PI / 2;
    boards.receiveShadow = true;
    this.ball = this.own(new MatchBall(ballFor(competition)));
    this.scene.add(boards, this.hall.group, this.ball.mesh);
    reflects(this.ball.mesh);
    reflects(...this.hall.shiny);
    return true;
  }

  plan(from: Scene, to: Scene, previous?: Stage): StagePlan {
    const builds = new Map(to.tokens.map(({ id, side }): [string, Build] => {
      const { height, reach, jump, hand } = this.measured(side, id);
      return [side + id, { stature: height / 100, reach: reach / 100, jump, hand }];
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
  /** The polish goes first, then the moving cloth, then the finer light, then pixels, then the finer shadow. Returns false once there is nothing left to give up. */
  lighten() {
    if (this.polish.on) this.polish.on = false;
    else if (this.flowing) {
      this.flowing = false;
      this.people.forEach(athlete => athlete.sway());
    } else if (this.scene.environment) this.light.plain(this.scene);
    else if (this.ratio > .75) {
      this.ratio = Math.max(.7, this.ratio * .75);
      this.renderer.setPixelRatio(this.ratio);
    } else if (this.light.key.shadow.mapSize.x > 1024) {
      this.light.key.shadow.mapSize.set(1024, 1024);
      this.light.key.shadow.map?.dispose();
      this.light.key.shadow.map = null;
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

  render(stage: Stage, shot: Shot, time: number, dt: number, extra: { name: (id: string, side: Side) => string; focus?: string; ring: string; joy: [number, number]; crew: readonly Official[]; /** Somebody hangs on the ring in this play, the one time it may give way. */ hangs: boolean }) {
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
    this.shade.update([...stage.actors, ...extra.crew.map(one => ({ ...one, lift: 0 }))]);
    this.ball?.move(stage.ball, stage.spin);
    if(!this.lowPower) for (const crowd of this.hall?.crowds ?? []) crowd.update(time, ...extra.joy);
    this.hall?.update(time, dt, stage.ball);
    const close = shot.take?.key ? stage.actors.find(actor => actor.side + actor.id === shot.take!.key) : undefined;
    if (close) this.closeUp(close, shot.take!.view, stage, extra.crew); else this.direct(stage.ball, shot, dt);
    this.swing(stage, dt, extra.hangs);
    // Nobody is drawn right in front of the lens, and from a courtside seat the nearest official keeps out of the way of the play until there is a call to give.
    for (const { who, x, z, signal } of extra.crew) {
      const { root } = this.crew[who] ?? {}, near = close ? Math.hypot(close.x - this.camera.position.x, close.z - this.camera.position.z) - .8 : shot.camera === 'courtside' && !signal ? 5.4 : 1.7;
      if (root) root.visible = Math.hypot(x - this.camera.position.x, z - this.camera.position.z) > near;
    }
    this.polish.draw(this.renderer, this.scene, this.camera, shot.camera !== 'tactical');
    this.renderer.render(this.scene, this.camera);
  }

  /** The nets answer the ball. The ring itself stays where it is unless a dunker hangs on it. */
  private swing({ actors, ball }: Stage, dt: number, hangs: boolean) {
    const pixel = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / this.renderer.domElement.height;
    this.hall?.baskets.forEach((basket, i) => {
      let pull = 0;
      if (hangs) for (const { reach, lift } of actors) if (lift > .1) for (const hand of [reach.left, reach.right]) {
        if (hand && Math.abs(Math.hypot(hand[0] - (i ? -12.431 : 12.431), hand[2]) - .24) < .06 && Math.abs(hand[1] - rimHeight) < .1) pull = Math.max(pull, reach.weight);
      }
      basket.update(dt, ball, pull, ballRadius, this.camera.position, pixel);
    });
  }

  /** One player, from far off through a long lens: from the side of the court, or from beside the basket they are shooting at. */
  private closeUp(actor: Stage['actors'][number], view: Take['view'], { actors }: Stage, crew: readonly Official[]) {
    const now = view + actor.side + actor.id, middle = actor.stature * (view === 'line' ? .8 : .7) + actor.lift;
    if (this.showing !== now) {
      this.showing = now;
      // Stand where the player's face can be seen and nobody is in the way.
      const way = actor.heading + (actor.speed > 1 ? actor.travel : 0), ahead = Math.sin(way) >= 0 ? 1 : -1, end = Math.sign(actor.x) || 1;
      const spots = view === 'line' ? [[end * 15.4, 1.9, 2.7], [end * 15.4, 1.9, -2.7], [end * 14.9, 1.7, 5.2]] : [[actor.x + ahead * 9, 1.8, 11.4], [actor.x + ahead * 12, 2.2, 10.6], [actor.x + ahead * 6, 1.8, 11.6], [actor.x + ahead * 10, 3, 12.4]];
      const others = [...actors.filter(other => other !== actor), ...crew].map(({ x, z }) => ({ x, z }));
      const blocked = ([x, , z]: number[]) => {
        const long = Math.hypot(actor.x - x, actor.z - z), dx = (actor.x - x) / long, dz = (actor.z - z) / long;
        return others.reduce((sum, other) => { const along = (other.x - x) * dx + (other.z - z) * dz, off = Math.abs((other.x - x) * dz - (other.z - z) * dx); return sum + (along > 1 && along < long - .4 ? Math.max(0, 1.1 - off) : 0); }, 0);
      };
      this.spot.set(...spots.reduce((best, spot) => blocked(spot) < blocked(best) - .05 ? spot : best) as Vec);
    }
    this.settled = false;
    this.aim.set(actor.x, middle, actor.z);
    this.stand.copy(this.spot);
    const far = this.aim.distanceTo(this.spot), tall = 2 * Math.atan((view === 'line' ? .78 : .88) / far);
    if (this.hall) this.hall.overhead.visible = this.hall.ceiling.visible = true;
    this.camera.fov = THREE.MathUtils.radToDeg(this.widened(tall));
    this.point();
  }

  /** A narrow window keeps the same width of court in shot. */
  private widened(tall: number) {
    const widest = 1000 / 546;
    return this.camera.aspect < widest ? 2 * Math.atan(Math.tan(tall / 2) * widest / this.camera.aspect) : tall;
  }
  private point() {
    this.camera.position.copy(this.stand);
    this.camera.lookAt(this.aim);
    this.camera.updateProjectionMatrix();
  }

  private direct([x, y, z]: Vec, { camera: chosen, follow, take }: Shot, dt: number) {
    const camera = chosen !== 'television' ? chosen : take?.view === 'courtside' || take?.view === 'basket' ? take.view : 'broadcast', now = chosen === 'television' ? camera : '';
    if (this.showing !== now) { this.showing = now; this.settled = false; }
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
      want.set(bound(x, 12), follow ? Math.max(1.2, y * .8) : 1.2 + Math.max(0, y - 2) * .4, bound(z, 6) * (follow ? .8 : .4) - .8);
      from.set(bound(x, 12) * .66, 2.1, 12.2);
    } else if (camera === 'reverse') {
      want.set(bound(x,13)*(follow ? .85 : .55),1.2,bound(z,6)*.35);
      from.set(want.x*.5,8,-22.6);
    } else if (camera === 'backboard') {
      // Behind the board, above the hoop, looking down the endline into play.
      if (x * this.end < (this.settled ? -2 : 0)) { this.end=-this.end; this.settled=false; }
      want.set(this.end*8.2+(bound(x,13)-this.end*8.2)*.4,1.5,bound(z,6)*.4);
      from.set(this.end*16.1,4.35,0);
    } else if (camera === 'basket') {
      // Beside the stanchion. It changes ends with the play, and a cut is clearer than a dash across the hall.
      if (x * this.end < (this.settled ? -2 : 0)) { this.end = -this.end; this.settled = false; }
      want.set(this.end * 9.4 + (bound(x, 13) - this.end * 9.4) * (follow ? .8 : .45), 1.5 + Math.max(0, y - 1.4) * (follow ? .7 : .45), bound(z, 6) * (follow ? .8 : .5));
      from.set(this.end * 15.1, 1.35, 3.3);
    } else {
      // An operator frames the half of the court the ball is in, so that everybody in the play is in the picture.
      const half = 8.3 * Math.tanh(x / 5.2);
      want.set(follow ? bound(x, 13) * .9 : half, (follow ? 1.3 : .95) + Math.max(0, y - 3.2) * .15, follow ? bound(z, 6) * .5 - .3 : bound(z, 6) * .1 - .2);
      from.set(want.x * (follow ? .62 : .46), 9, 22.6);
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
    const angle = THREE.MathUtils.radToDeg(this.widened(THREE.MathUtils.degToRad(fov)));
    this.camera.fov = this.settled ? THREE.MathUtils.lerp(this.camera.fov, angle, ease) : angle;
    this.settled = true;
    this.point();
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
