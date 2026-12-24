import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server, rules, preferences;
const memory = new Map();
before(async () => {
  globalThis.window = {}; window.localStorage = globalThis.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)), removeItem: key => memory.delete(key) };
  server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  rules = await server.ssrLoadModule('/src/game/matchSound.ts');
  preferences = await server.ssrLoadModule('/src/game/presentationPreferences.ts');
});
after(async () => { await server.close(); delete globalThis.localStorage; delete globalThis.window; });

const frame = (action, homeScore = 10, awayScore = 4) => ({ index: 0, period: 0, home: [], away: [], homeScore, awayScore, action: { playerId: 'p', side: 'home', ...action } });
const names = cues => cues.map(cue => cue.sound);

test('the hall cheers its own side, groans at the visitors and applauds everyone at a neutral venue', () => {
  const basket = { kind: 'make', points: 2 };
  assert.deepEqual(names(rules.playSounds(frame(basket))), ['swish', 'cheer']);
  assert.deepEqual(names(rules.playSounds(frame({ ...basket, side: 'away' }))), ['swish', 'groan']);
  assert.deepEqual(names(rules.playSounds(frame({ ...basket, side: 'away' }), true)), ['swish', 'cheer']);
  const loud = (action, home, away) => rules.playSounds(frame(action, home, away)).at(-1).volume;
  assert.ok(loud({ kind: 'make', points: 3 }, 30, 10) > loud(basket, 30, 10), 'a three is louder than a two');
  assert.ok(loud(basket, 11, 10) > loud(basket, 30, 10), 'taking the lead is louder than adding to one');
});

test('free throws are heard one at a time, with the miss last', () => {
  const cues = rules.playSounds(frame({ kind: 'freeThrows', points: 1, attempts: 2 }));
  assert.deepEqual(names(cues), ['swish', 'rim', 'cheer']);
  assert.ok(cues[1].delay > cues[0].delay);
  assert.deepEqual(names(rules.playSounds(frame({ kind: 'freeThrows', points: 0, attempts: 2 }))), ['rim']);
});

test('every kind of play has sensible sounds and none changes the play', () => {
  for (const kind of ['make', 'miss', 'block', 'rebound', 'turnover', 'steal', 'freeThrows', 'foul', 'substitution']) for (const side of ['home', 'away']) for (const neutral of [true, false]) {
    const play = frame({ kind, side, points: kind === 'make' ? 3 : kind === 'freeThrows' ? 2 : undefined, attempts: kind === 'freeThrows' ? 2 : undefined });
    const copy = structuredClone(play);
    for (const cue of rules.playSounds(play, neutral)) assert.ok(cue.volume > 0 && cue.volume <= 1 && (cue.delay ?? 0) >= 0, `${kind} ${JSON.stringify(cue)}`);
    assert.deepEqual(play, copy);
  }
});

test('a minute shown at once gets one reaction, and a period ends with the horn', () => {
  const run = [frame({ kind: 'make', points: 2 }), frame({ kind: 'make', points: 3, side: 'away' }), frame({ kind: 'miss' })];
  assert.deepEqual(names(rules.groupedSounds(run)), ['groan']);
  assert.deepEqual(rules.groupedSounds([frame({ kind: 'miss' })]), []);
  assert.deepEqual(names(rules.periodEndSounds(false, 50, 40)), ['buzzer']);
  assert.deepEqual(names(rules.periodEndSounds(true, 50, 40)), ['buzzer', 'cheer']);
  assert.deepEqual(names(rules.periodEndSounds(true, 40, 50)), ['buzzer', 'groan']);
});

test('every sound the game asks for is shipped, and all of them together stay small', () => {
  const source = readFileSync('src/audio/sound.ts', 'utf8') + readFileSync('src/game/matchSound.ts', 'utf8');
  const wanted = new Set([...source.matchAll(/'((?:ui|music)-[a-z-]+|swish|rim|block|whistle|buzzer|cheer|groan|crowd)'/g)].map(match => match[1]));
  assert.ok(wanted.size >= 16, [...wanted].join());
  let total = 0;
  for (const name of wanted) {
    const file = `public/audio/${name}.ogg`;
    assert.ok(existsSync(file), file);
    assert.equal(readFileSync(file).subarray(0, 4).toString('latin1'), 'OggS', file);
    total += statSync(file).size;
  }
  assert.ok(total < 8_000_000, `${total} bytes`);
});

test('sound settings survive a restart, and older or damaged settings fall back one value at a time', () => {
  const key = 'hardwood-display-settings-v1';
  memory.set(key, JSON.stringify({ brightness: 95, highContrast: true }));
  assert.deepEqual(preferences.readPresentation().sound, preferences.defaultSound, 'settings from before sound existed');
  assert.equal(preferences.readPresentation().brightness, 95);
  memory.set(key, JSON.stringify({ sound: { on: false, master: 30, music: 0, effects: 'loud', crowd: 900, muteInBackground: false } }));
  assert.deepEqual(preferences.readPresentation().sound,
    { on: false, master: 30, music: 0, effects: preferences.defaultSound.effects, crowd: preferences.defaultSound.crowd, muteInBackground: false, matchMusic: true });
  memory.set(key, JSON.stringify({ sound: { matchMusic:false, music:65 } }));
  assert.equal(preferences.readPresentation().sound.matchMusic,false);
  assert.equal(preferences.readPresentation().sound.music,65);
  for (const sound of [null, 7, 'x', []]) { memory.set(key, JSON.stringify({ sound })); assert.deepEqual(preferences.readPresentation().sound, preferences.defaultSound); }
});
