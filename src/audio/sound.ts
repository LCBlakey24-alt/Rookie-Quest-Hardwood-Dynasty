import { defaultSound, type SoundPreferences } from '../game/presentationPreferences';
import type { MatchSound, SoundCue } from '../game/matchSound';
import { desktopBridge } from '../game/gameStorage';

// One place plays everything the game makes audible. The files come from scripts/make_audio.py. Any of this can be
// missing or refused (no sound card, a blocked page, a damaged file): the game then plays on in silence.

export type MenuSound = 'ui-press' | 'ui-page' | 'ui-confirm' | 'ui-back' | 'ui-award';
export type MusicScene = 'menu' | 'office' | 'match' | 'none';
type Channel = 'effects' | 'crowd';

const playlists: Record<Exclude<MusicScene, 'none'>, string[]> = {
  menu: ['music-tip-off'],
  office: ['music-front-office', 'music-film-room', 'music-road-trip'],
  // Reuse the game's existing authored assets; no new audio synthesized.
  match: ['music-tip-off','music-road-trip'],
};
/** Quiet between tracks, so an evening with the squad list is not wall-to-wall music. */
const restBetweenTracks = 14000;
const address = (name: string) => `${import.meta.env.BASE_URL}audio/${name}.ogg`;
// Sliders read as loudness, which the ear hears roughly as the square of the level.
const level = (percent: number) => (percent / 100) ** 2;

let settings: SoundPreferences = defaultSound;
let away = false;
let context: AudioContext | undefined;
let refused = false;
let channels: Record<Channel, GainNode> | undefined;
const files = new Map<string, Promise<AudioBuffer | undefined>>();

const audible = () => settings.on && !(away && settings.muteInBackground);
const channelLevel = (channel: Channel) => audible() ? level(settings.master) * level(settings[channel]) : 0;

/** Browsers keep a page silent until the player presses something. The desktop window is told to allow sound at once. */
const allowed = () => !!desktopBridge() || (navigator.userActivation?.hasBeenActive ?? true);

function output() {
  if (refused || !settings.on || (!context && !allowed())) return undefined;
  if (!context) {
    try {
      context = new AudioContext();
      const make = () => { const gain = context!.createGain(); gain.connect(context!.destination); return gain; };
      channels = { effects: make(), crowd: make() };
      mix();
    } catch { refused = true; return undefined; }
  }
  if (context.state === 'suspended') void context.resume().catch(() => {});
  return context;
}

function mix() {
  if (context && channels) {
    for (const name of ['effects', 'crowd'] as const) channels[name].gain.setTargetAtTime(channelLevel(name), context.currentTime, .05);
  }
  music.follow();
}

function load(audio: AudioContext, name: string) {
  let file = files.get(name);
  if (!file) {
    file = fetch(address(name)).then(answer => answer.ok ? answer.arrayBuffer() : Promise.reject(new Error(String(answer.status))))
      .then(bytes => audio.decodeAudioData(bytes)).catch(() => { files.delete(name); return undefined; });
    files.set(name, file);
  }
  return file;
}

// A repeated sound at one exact pitch grates. These steps are fixed: the game's own random numbers are never touched.
const pitches = [1, .97, 1.025, .985, 1.04];
let played = 0;

function start(name: MenuSound | MatchSound, channel: Channel, volume: number, delay = 0) {
  if (!channelLevel(channel)) return;
  const audio = output();
  if (!audio || !channels) return;
  const due = audio.currentTime + delay;
  const pitch = name === 'buzzer' || name === 'whistle' || name === 'ui-award' ? 1 : pitches[played++ % pitches.length];
  void load(audio, name).then(buffer => {
    // The first use has to fetch its file. A sound that would now be late is worse than none.
    if (!buffer || audio.currentTime > due + .35) return;
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    gain.gain.value = volume;
    source.connect(gain).connect(channels![channel]);
    source.start(Math.max(due, audio.currentTime));
  });
}

export function playMenuSound(name: MenuSound) {
  start(name, 'effects', 1);
  // Warm the remaining short UI clips after a permitted user gesture. Do not
  // play on page load, and keep late match cues suppressed as before.
  const audio = output();
  if (audio && channelLevel('effects')) {
    for (const cue of ['ui-press', 'ui-page', 'ui-confirm', 'ui-back', 'ui-award']) void load(audio, cue);
  }
}

export function playMatchSounds(cues: SoundCue[]) {
  for (const { sound, volume, delay } of cues) start(sound, sound === 'cheer' || sound === 'groan' ? 'crowd' : 'effects', volume, delay);
}

export function preloadMatchSounds() {
  const audio = output();
  if (audio) for (const name of ['swish', 'rim', 'block', 'whistle', 'buzzer', 'cheer', 'groan', 'crowd']) void load(audio, name);
}

/** The murmur of the hall under a match. Bigger halls are louder, and it settles while play is stopped. */
export function startCrowd(grade = 2) {
  const audio = output();
  if (!audio || !channels) return undefined;
  // Keep a small-hall crowd softly audible at tip-off; leave the largest hall maximum unchanged.
  const full = .34 + .095 * Math.max(0, Math.min(4, grade));
  const gain = audio.createGain();
  gain.gain.value = 0;
  gain.connect(channels.crowd);
  let source: AudioBufferSourceNode | undefined;
  let stopped = false;
  let share = .55;
  void load(audio, 'crowd').then(buffer => {
    if (!buffer || stopped) return;
    source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    gain.gain.setTargetAtTime(full * share, audio.currentTime, .4);
  });
  return {
    settle(playing: boolean) {
      share = playing ? 1 : .55;
      if (source && !stopped) gain.gain.setTargetAtTime(full * share, audio.currentTime, .4);
    },
    stop() {
      stopped = true;
      gain.gain.setTargetAtTime(0, audio.currentTime, .25);
      source?.stop(audio.currentTime + 1.5);
    },
  };
}

const music = {
  scene: 'none' as MusicScene,
  next: { menu: 0, office: 0, match: 0 },
  player: undefined as HTMLAudioElement | undefined,
  playing: 'none' as MusicScene,
  fade: 0,
  heard: 0,
  rest: 0 as ReturnType<typeof setTimeout> | 0,
  timer: 0 as ReturnType<typeof setInterval> | 0,
  target: () => audible() && (music.scene !== 'match' || settings.matchMusic !== false)
    ? level(settings.master) * level(settings.music) * (music.scene === 'match' ? .4 : 1) : 0,

  /** Bring what is playing into line with the scene, the sliders and whether the game is in front. */
  follow() {
    const wanted = music.scene !== 'none' && music.target() > 0;
    if (wanted && !music.player && !music.rest && allowed()) music.begin();
    if (music.player || music.rest) music.timer ||= setInterval(music.step, 50);
  },
  begin() {
    if (music.scene === 'none' || typeof Audio === 'undefined') return;
    const list = playlists[music.scene];
    const track = list[music.next[music.scene]++ % list.length];
    const player = new Audio(address(track));
    player.volume = 0;
    music.player = player;
    music.playing = music.scene;
    music.fade = 0;
    const done = (pause: number) => {
      if (music.player !== player) return;
      music.player = undefined;
      music.rest = setTimeout(() => { music.rest = 0; music.follow(); }, pause);
    };
    player.addEventListener('ended', () => done(music.playing === 'match' ? 1500 : restBetweenTracks));
    player.addEventListener('error', () => done(60000));
    // Pausing a track that has not started yet also lands here, and is not a fault.
    void player.play().catch(error => { if (error?.name !== 'AbortError') done(60000); });
  },
  step() {
    const { player } = music;
    if (!player) {
      if (music.rest && music.playing !== music.scene) { clearTimeout(music.rest); music.rest = 0; }
      if (!music.rest) { clearInterval(music.timer); music.timer = 0; music.follow(); }
      return;
    }
    const target = music.target();
    const leaving = music.playing !== music.scene;
    music.fade = Math.max(0, Math.min(1, music.fade + (leaving || !target ? -.06 : .04)));
    if (target) music.heard = target;
    player.volume = Math.min(1, music.heard * music.fade);
    if (!music.fade && leaving) { player.pause(); music.player = undefined; return; }
    if (!music.fade && !target) {
      // Hold the place in the track while muted, and stop checking until something changes.
      player.pause(); clearInterval(music.timer); music.timer = 0;
    } else if (player.paused && !player.ended && target) void player.play().catch(() => {});
    if (music.fade === 1 && !leaving) { clearInterval(music.timer); music.timer = 0; }
  },
};

export function setMusicScene(scene: MusicScene) {
  music.scene = scene;
  music.follow();
}

export function applySound(value: SoundPreferences) {
  settings = value;
  mix();
}

const pageLinks = 'nav *, [role="tab"], [class*="tabs"] button';
const goingBack = /^(back|close|cancel|done|exit)\b/i;

function menuSoundFor(target: HTMLElement): MenuSound {
  const name = (target.getAttribute('aria-label') ?? target.textContent ?? '').trim();
  if (goingBack.test(name)) return 'ui-back';
  if (target.matches('.primary-action, [data-controller-primary]')) return 'ui-confirm';
  return target.matches(pageLinks) ? 'ui-page' : 'ui-press';
}

/** Menu sounds for mouse, keyboard and controller alike: all three arrive as clicks. */
export function enableSound() {
  const pressed = (event: MouseEvent) => {
    music.follow();
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('button, a[href], summary, input[type="checkbox"], input[type="radio"]') : null;
    if (target && !target.matches(':disabled, [aria-disabled="true"]')) playMenuSound(menuSoundFor(target));
  };
  const chosen = (event: Event) => { if (event.target instanceof HTMLSelectElement) playMenuSound('ui-press'); };
  const woken = () => music.follow();
  const seen = () => { away = document.hidden || !document.hasFocus(); mix(); };
  document.addEventListener('click', pressed, true);
  document.addEventListener('change', chosen, true);
  document.addEventListener('keyup', woken, true);
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('blur', seen);
  window.addEventListener('focus', seen);
  return () => {
    document.removeEventListener('click', pressed, true);
    document.removeEventListener('change', chosen, true);
    document.removeEventListener('keyup', woken, true);
    document.removeEventListener('visibilitychange', seen);
    window.removeEventListener('blur', seen);
    window.removeEventListener('focus', seen);
    setMusicScene('none');
  };
}
