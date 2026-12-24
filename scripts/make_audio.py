"""Makes every sound and music file in public/audio from arithmetic: no samples, recordings or outside tools' output.

    python scripts/make_audio.py [name ...]      needs numpy, scipy and an ffmpeg with libvorbis

Everything is seeded, so a run repeats itself. The game only plays these files (src/audio/sound.ts); a missing or
unreadable one is silence. Levels are set here, so the volume sliders are the only mixing the game does.
"""
import pathlib
import subprocess
import sys

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 48000
OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'audio'
TAU = 2 * np.pi


def rng(seed):
    return np.random.default_rng(seed)


def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def band(signal, low=None, high=None, order=2):
    if low and high:
        sos = butter(order, [low, high], 'bandpass', fs=RATE, output='sos')
    elif low:
        sos = butter(order, low, 'highpass', fs=RATE, output='sos')
    else:
        sos = butter(order, high, 'lowpass', fs=RATE, output='sos')
    return sosfilt(sos, signal)


def edges(signal, attack=.002, release=.01):
    out = signal.copy()
    a, r = max(1, int(attack * RATE)), max(1, int(release * RATE))
    out[:a] *= np.linspace(0, 1, a)
    out[-r:] *= np.linspace(1, 0, r)
    return out


def peak(signal, level_db):
    return signal / np.max(np.abs(signal)) * 10 ** (level_db / 20)


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


# --- short sounds -----------------------------------------------------------

def tick(low, high, seconds=.05):
    t = clock(seconds)
    body = np.sin(TAU * np.cumsum(np.linspace(high, low, t.size)) / RATE) * np.exp(-t * 95)
    snap = band(rng(3).standard_normal(t.size), 1800, 5200) * np.exp(-t * 420)
    return edges(body + .35 * snap, .0008, .012)


def bell(note, seconds, brightness=1.6):
    t = clock(seconds)
    f = hz(note)
    return edges(np.sin(TAU * f * t + brightness * np.exp(-t * 16) * np.sin(TAU * 2 * f * t)) * np.exp(-t * 13), .003, .03)


def two_notes(first, second, gap, seconds):
    out = np.zeros(int((gap + seconds) * RATE))
    for offset, note in ((0, first), (gap, second)):
        sound = bell(note, seconds)
        start = int(offset * RATE)
        out[start:start + sound.size] += sound
    return out


def award():
    out = np.zeros(int(1.5 * RATE))
    for i, note in enumerate((67, 72, 76, 79)):
        sound = bell(note, .9 if i == 3 else .5, 1.1) * (1 if i == 3 else .7)
        start = int(i * .085 * RATE)
        out[start:start + sound.size] += sound
    return hall(np.stack([out, out], 1), 1.0, .22, bright=7000)


def swish():
    t = clock(.42)
    noise = rng(11).standard_normal(t.size)
    net = band(noise, 2400, 7600) * np.exp(-((t - .07) / .045) ** 2)
    snap = band(noise, 900, 3200) * np.exp(-((t - .15) / .03) ** 2) * .9
    fall = band(noise, 3000, 9000) * np.exp(-((t - .24) / .07) ** 2) * .28
    return edges(net + snap + fall, .004, .06)


def rim():
    t = clock(.55)
    ring = sum(a * np.sin(TAU * f * t + p) * np.exp(-t * d) for f, a, d, p in (
        (412, 1, 13, 0), (893, .55, 17, 1), (1371, .4, 22, 2), (2214, .26, 30, 3), (3127, .14, 38, 4)))
    knock = np.sin(TAU * 118 * t) * np.exp(-t * 42) * 1.3
    grit = band(rng(5).standard_normal(t.size), 1500, 6000) * np.exp(-t * 160) * .5
    return edges(ring + knock + grit, .0007, .08)


def block():
    t = clock(.3)
    slap = band(rng(7).standard_normal(t.size), 500, 4200) * np.exp(-t * 85)
    ball = np.sin(TAU * np.cumsum(120 + 90 * np.exp(-t * 60)) / RATE) * np.exp(-t * 24) * 1.1
    return edges(slap + ball, .0007, .05)


def whistle():
    t = clock(.62)
    trill = np.sin(TAU * 34 * t)
    tone = sum(a * np.sin(TAU * np.cumsum(f * (1 + .012 * trill)) / RATE) for f, a in ((2310, 1), (2585, .7), (4620, .12)))
    air = band(rng(9).standard_normal(t.size), 1900, 5200) * .22
    shape = np.minimum(1, t / .02) * np.minimum(1, (t[-1] - t) / .07)
    return band((tone + air) * (.72 + .28 * trill) * shape, 1200, 9000)


def buzzer():
    t = clock(1.35)
    horn = sum(np.sign(np.sin(TAU * f * t)) * a for f, a in ((196, 1), (233.5, .8), (294, .5)))
    horn = band(band(horn, None, 2100), 130)
    return edges(np.tanh(horn * 1.1), .012, .16)


# --- the crowd --------------------------------------------------------------

def voices(seconds, count, seed, syllables=4.1, glide=0.0, vowel=((600, 1), (1050, .55), (2500, .2)), loop=False):
    """Many people at once: buzzy tones with a wandering pitch, shaped into vowels, each with its own rhythm and place."""
    random = rng(seed)
    t = clock(seconds)
    out = np.zeros((t.size, 2))
    for _ in range(count):
        pitch = random.choice([random.uniform(95, 150), random.uniform(165, 255)])
        # Whole cycles per loop keep the join silent.
        wobble = [round(random.uniform(.2, 1.4) * seconds) / seconds for _ in range(2)]
        bend = 1 + .05 * np.sin(TAU * (wobble[0] * t + random.random())) + .03 * np.sin(TAU * (wobble[1] * t + random.random()))
        if glide:
            bend = bend * np.linspace(1, 1 + glide, t.size)
        phase = np.cumsum(pitch * bend) / RATE
        if loop:
            phase *= np.round(phase[-1]) / phase[-1]
        buzz = 2 * (phase % 1) - 1
        rhythm = round(random.uniform(.6, 1.35) * syllables * seconds) / seconds
        gate = np.clip(np.sin(TAU * (rhythm * t + random.random())) + .35, 0, 1) if syllables else 1
        phrase = np.clip(np.sin(TAU * (round(random.uniform(.12, .45) * seconds + 1) / seconds * t + random.random())) + .55, 0, 1) if syllables else 1
        shaped = sum(band(np.tile(buzz, 2) if loop else buzz, f * random.uniform(.86, 1.16) * .82, f * 1.22)[-t.size:] * a for f, a in vowel)
        place = random.uniform(.12, .88)
        out += (shaped * gate * phrase)[:, None] * np.array([np.sqrt(1 - place), np.sqrt(place)]) * random.uniform(.4, 1)
    return out


def hall(signal, seconds=1.5, wet=.4, seed=21, bright=5200, loop=False):
    t = clock(seconds)
    random = rng(seed)
    out = np.zeros_like(signal)
    for side in range(2):
        tail = band(random.standard_normal(t.size) * np.exp(-t * 6.9 / seconds), 180, bright)
        tail /= np.sqrt(np.sum(tail ** 2))
        if loop:
            spun = fftconvolve(np.concatenate([signal[:, side]] * 2), tail)[signal.shape[0]:2 * signal.shape[0]]
        else:
            spun = fftconvolve(signal[:, side], tail)[:signal.shape[0]]
        out[:, side] = signal[:, side] * (1 - wet) + spun * wet
    return out


def looped_noise(seconds, low, high, seed):
    """Noise built from whole cycles of the loop, so its end meets its beginning."""
    size = int(seconds * RATE)
    f = np.fft.rfftfreq(size, 1 / RATE)
    out = []
    for side in range(2):
        random = rng(seed + side)
        shape = np.exp(-(np.log((f + 1e-9) / np.sqrt(low * high)) / np.log(high / low) * 2) ** 2)
        out.append(np.fft.irfft(shape * np.exp(1j * TAU * random.random(f.size)), size))
    both = np.stack(out, 1)
    return both / np.sqrt(np.mean(both ** 2))


def crowd():
    talk = voices(14, 70, 31, loop=True)
    talk = hall(talk / np.sqrt(np.mean(talk ** 2)), 1.8, .62, loop=True)
    return talk * .8 + looped_noise(14, 260, 1500, 41) * .33


def cheer():
    seconds = 3.2
    t = clock(seconds)
    swell = np.minimum(1, t / .28) ** 1.5 * np.exp(-np.maximum(0, t - .8) * 1.35)
    roar = voices(seconds, 60, 51, syllables=0, glide=-.06, vowel=((750, 1), (1250, .8), (2700, .35)))
    roar = roar / np.sqrt(np.mean(roar ** 2))
    random = rng(53)
    noise = np.stack([band(random.standard_normal(t.size), 500, 3400) for _ in range(2)], 1)
    noise /= np.sqrt(np.mean(noise ** 2))
    claps = np.zeros((t.size, 2))
    grain = clock(.03)
    for _ in range(420):
        at = int(random.uniform(.15, seconds - .5) * RATE)
        clap = band(random.standard_normal(grain.size), 900, random.uniform(2600, 5200)) * np.exp(-grain * 190)
        place = random.uniform(.05, .95)
        claps[at:at + grain.size] += clap[:, None] * np.array([1 - place, place])
    claps /= np.sqrt(np.mean(claps ** 2))
    mix = hall((roar * .75 + noise * .5 + claps * .35) * swell[:, None], 1.6, .45)
    return np.stack([edges(mix[:, side], .02, .4) for side in range(2)], 1)


def groan():
    seconds = 1.9
    t = clock(seconds)
    shape = np.minimum(1, t / .16) * np.exp(-np.maximum(0, t - .45) * 2.4)
    sound = voices(seconds, 46, 61, syllables=0, glide=-.24, vowel=((430, 1), (820, .6), (2300, .08)))
    mix = hall(sound * shape[:, None], 1.5, .45)
    return np.stack([edges(mix[:, side], .02, .3) for side in range(2)], 1)


# --- music ------------------------------------------------------------------

class Song:
    def __init__(self, tempo, bars, swing=0.0, tail=3.0):
        self.beat = 60 / tempo
        self.swing = swing
        self.bars = bars
        self.size = int((bars * 4 * self.beat + tail) * RATE)
        self.parts = {}

    def at(self, bar, beat):
        half = beat * 2
        late = self.swing * self.beat if abs(half - round(half)) < 1e-6 and round(half) % 2 else 0
        return int(((bar * 4 + beat) * self.beat + late) * RATE)

    def add(self, part, bar, beat, sound, place=.5, level=1.0):
        track = self.parts.setdefault(part, np.zeros((self.size, 2)))
        start = self.at(bar, beat)
        if start >= self.size:
            return
        sound = sound[:self.size - start]
        track[start:start + sound.size] += sound[:, None] * np.array([np.cos(place * np.pi / 2), np.sin(place * np.pi / 2)]) * level * 1.414


def keys(note, seconds, touch=1.0):
    """A soft electric piano: one sine bending another, with a small metal tine at the front of the note."""
    t = clock(seconds + .5)
    f = hz(note)
    decay = np.exp(-t * (1.1 + (note - 48) * .025))
    tone = np.sin(TAU * f * t + (1.15 * touch) * np.exp(-t * 3.2) * np.sin(TAU * f * t))
    tine = .16 * touch * np.sin(TAU * f * 7.02 * t) * np.exp(-t * 26) if f * 7 < 9000 else 0
    held = np.where(t < seconds, 1, np.exp(-(t - seconds) * 11))
    return edges((tone + tine) * decay * held, .004, .03) * touch


def low(note, seconds, touch=1.0):
    t = clock(seconds + .08)
    f = hz(note)
    tone = np.sin(TAU * f * t) + .32 * np.sin(TAU * 2 * f * t) * np.exp(-t * 5) + .1 * np.sin(TAU * 3 * f * t) * np.exp(-t * 9)
    held = np.where(t < seconds, 1, np.exp(-(t - seconds) * 60))
    return edges(tone * np.exp(-t * 1.3) * held, .006, .02) * touch


def strings(note, seconds, seed, bright=1500):
    t = clock(seconds + .9)
    random = rng(seed + note)
    tone = sum(2 * ((hz(note) * 2 ** (random.uniform(-9, 9) / 1200) * t + random.random()) % 1) - 1 for _ in range(6)) / 6
    held = np.minimum(1, t / .55) * np.where(t < seconds, 1, np.exp(-(t - seconds) * 4.5))
    return edges(band(tone, 150, bright) * held, .01, .1)


def brass(note, seconds, touch=1.0):
    t = clock(seconds + .16)
    random = rng(note)
    tone = sum(2 * ((hz(note) * 2 ** (c / 1200) * t + random.random()) % 1) - 1 for c in (-7, 0, 6)) / 3
    shine = np.minimum(1, t / .05) * (.45 + .55 * np.exp(-t * 3))
    held = np.where(t < seconds, 1, np.exp(-(t - seconds) * 22))
    return edges((band(tone, 140, 900) * (1 - shine * .5) + band(tone, 140, 3200) * shine * .6) * held, .018, .04) * touch


def pluck(note, seconds, touch=1.0):
    t = clock(max(seconds, .6))
    f = hz(note)
    tone = sum(np.sin(TAU * f * k * t) * np.exp(-t * (3.6 + 2.4 * k)) / k ** 1.5 for k in (1, 2, 3, 4, 5) if f * k < 12000)
    return edges(tone, .002, .08) * touch


def kick(depth=1.0):
    t = clock(.34)
    return edges(np.sin(TAU * np.cumsum(46 + 92 * np.exp(-t * 38)) / RATE) * np.exp(-t * 10.5), .001, .05) * depth


def snare(seed=1, body=1.0):
    t = clock(.26)
    skin = np.sin(TAU * 184 * t) * np.exp(-t * 30) * .7 * body
    wires = band(rng(seed).standard_normal(t.size), 1100, 7200) * np.exp(-t * 19) * .55
    return edges(skin + wires, .001, .04)


def rimshot():
    t = clock(.09)
    return edges(np.sin(TAU * 1720 * t) * np.exp(-t * 95) + .5 * np.sin(TAU * 520 * t) * np.exp(-t * 60), .0006, .02)


def hat(seconds=.05, seed=2):
    t = clock(seconds + .02)
    return edges(band(rng(seed).standard_normal(t.size), 7200) * np.exp(-t * (3.6 / seconds)), .0008, .01)


def tom(note):
    t = clock(.6)
    f = hz(note)
    return edges(np.sin(TAU * np.cumsum(f * (1 + .5 * np.exp(-t * 24))) / RATE) * np.exp(-t * 6.5), .002, .08)


def clap():
    t = clock(.24)
    noise = band(rng(8).standard_normal(t.size), 900, 5200)
    shape = sum(np.where(t >= o, np.exp(-(t - o) * 140), 0) for o in (0, .011, .023)) + np.where(t >= .03, np.exp(-(t - .03) * 20), 0) * .6
    return edges(noise * shape, .001, .04)


def finish(song, levels, wet, echo=None, fade=2.6):
    mix = np.zeros((song.size, 2))
    sent = np.zeros((song.size, 2))
    for part, track in song.parts.items():
        track = track * levels[part]
        if echo and part in echo:
            step = int(song.beat * echo[part] * RATE)
            for n, amount in ((1, .32), (2, .15), (3, .07)):
                moved = np.zeros_like(track)
                moved[step * n:] = track[:-step * n][:, ::(-1 if n % 2 else 1)]
                track = track + moved * amount
        mix += track
        sent += track * wet.get(part, 0)
    room = hall(sent, 2.1, 1.0, seed=77, bright=6000)
    mix = mix + room
    # Lift the top: soft synthesis is dark, and small speakers lose the low end anyway.
    mix = np.stack([band(mix[:, side], 38) + 1.5 * band(mix[:, side], 1800) + 1.4 * band(mix[:, side], 5500) for side in range(2)], 1)
    mix = mix / np.sqrt(np.mean(mix ** 2)) * .16
    mix = np.tanh(mix * 1.15) / 1.15
    n = int(fade * RATE)
    mix[-n:] *= (np.linspace(1, 0, n) ** 1.6)[:, None]
    mix[:int(.01 * RATE)] *= np.linspace(0, 1, int(.01 * RATE))[:, None]
    return mix


def comp(song, bar, chord, pattern, seed):
    random = rng(seed + bar)
    for beat, length, touch in pattern:
        for i, note in enumerate(chord):
            song.add('keys', bar, beat + i * .012, keys(note, length * song.beat, touch * random.uniform(.88, 1.04)), .38 + .06 * i, .24)


def groove(song, bar, kicks, snares, hats, seed, fill=False):
    random = rng(seed * 101 + bar)
    for beat, touch in kicks:
        song.add('kick', bar, beat, kick(touch))
    for beat in snares:
        song.add('snare', bar, beat, snare(seed), .52)
    for beat in hats:
        accent = 1 if beat % 1 == 0 else .62
        song.add('hat', bar, beat, hat(.05 if beat % 2 != 1.5 else .11, seed), .64, accent * random.uniform(.8, 1.05))
    if fill:
        for i, beat in enumerate((3, 3.25, 3.5, 3.75)):
            song.add('snare', bar, beat, snare(seed, 1.2), .4 + i * .06, .45 + i * .14)


def melody(song, bar, notes, voice, place=.42, level=1.0, part='lead'):
    for beat, note, length in notes:
        song.add(part, bar + int(beat // 4), beat % 4, voice(note, length * song.beat), place, level)


def half(notes, which):
    """The first or second four bars of an eight-bar tune, so it always sits on the chords it was written for."""
    return [(beat - 16 * which, note, length) for beat, note, length in notes if beat // 16 == which]


EIGHTHS = [n / 2 for n in range(8)]


def front_office():
    """82 beats a minute in F. Eight bars of chords that walk down and home again, four times round."""
    song = Song(82, 32, swing=.09)
    chords = [(53, (57, 60, 64, 67)), (52, (55, 59, 62, 67)), (50, (53, 57, 60, 64)), (48, (55, 58, 62, 65)),
              (46, (53, 57, 60, 62)), (45, (55, 60, 64, 67)), (43, (53, 58, 62, 65)), (48, (52, 58, 62, 69))]
    tune_a = [(0, 72, 1.5), (1.5, 69, .5), (2, 67, 1.5), (4.5, 71, .5), (5, 74, 1), (6, 71, 1.5), (8, 72, 1), (9, 69, .5), (9.5, 65, 2),
              (12.5, 67, .5), (13, 70, 1), (14, 74, 1.5), (16, 72, 2), (18, 69, 1), (19, 65, .5), (20, 67, 1.5), (21.5, 72, .5), (22, 76, 1.5),
              (24, 74, 1), (25, 70, 1), (26, 65, 1.5), (28.5, 67, .5), (29, 69, 1), (30, 70, 1), (31, 67, 1)]
    tune_b = [(0, 76, 1), (1, 72, .5), (1.5, 69, 2), (4, 74, 1), (5, 71, .5), (5.5, 67, 2), (8, 69, .5), (8.5, 72, .5), (9, 77, 1.5), (11, 76, .5),
              (12, 74, 2), (14.5, 70, .5), (15, 67, 1), (16, 69, 1), (17, 72, .5), (17.5, 74, 2), (20, 76, 1), (21, 72, .5), (21.5, 67, 2),
              (24, 70, .5), (24.5, 74, .5), (25, 77, 1.5), (27, 74, .5), (28, 76, 1), (29, 74, .5), (29.5, 69, .5), (30, 70, 1.5)]
    for bar in range(32):
        root, chord = chords[bar % 8]
        part = bar // 8
        comp(song, bar, chord, [(0, 1.4, .9), (2.5, 1.2, .62)] if bar % 2 == 0 else [(0, 1.0, .85), (1.5, .4, .5), (2.5, 1.3, .66)], 5)
        for beat, note, length in ((0, root, 1.3), (1.5, root, .4), (2.5, root + 7 if root < 47 else root - 5, .9), (3.5, root + 12 if root < 46 else root, .4)):
            song.add('bass', bar, beat, low(note - 12 if note > 50 else note, length * song.beat))
        if bar >= 2:
            groove(song, bar, [(0, 1), (1.75, .5), (2.5, .85)], [1, 3], EIGHTHS, 4, fill=bar % 8 == 7 and part < 3)
        if part in (2, 3):
            for i, note in enumerate(chord[1:]):
                song.add('pad', bar, 0, strings(note, 3.8 * song.beat, 70 + bar), .25 + .25 * i)
    melody(song, 8, tune_a, pluck)
    melody(song, 16, tune_b, lambda n, s: keys(n, s, 1.1), .55, .8)
    melody(song, 24, tune_a[:-4], pluck)
    song.add('bass', 32, 0, low(41, 2.5)); comp(song, 32, (57, 60, 64, 67, 72), [(0, 3, .8)], 5)
    return finish(song, {'keys': .8, 'bass': .36, 'kick': .55, 'snare': .34, 'hat': .17, 'pad': .13, 'lead': .34},
                  {'keys': .22, 'snare': .2, 'pad': .5, 'lead': .34}, {'lead': .75})


def film_room():
    """74 beats a minute in A minor: late, quiet, mostly space."""
    song = Song(74, 28, swing=.07)
    chords = [(45, (55, 60, 64, 71)), (41, (57, 60, 64, 67)), (50, (53, 57, 60, 64)), (40, (56, 62, 65, 71)),
              (45, (55, 60, 64, 71)), (43, (55, 59, 62, 69)), (41, (55, 57, 60, 64)), (40, (56, 62, 64, 71))]
    tune = [(1, 76, 1), (2, 74, .5), (2.5, 71, 2), (5, 72, 1), (6, 69, 2), (9, 72, .5), (9.5, 74, .5), (10, 77, 2), (13, 74, 1), (14, 71, .5), (14.5, 68, 2),
            (17, 71, 1), (18, 72, .5), (18.5, 76, 2), (21, 74, 1), (22, 71, 2), (25, 72, .5), (25.5, 69, .5), (26, 67, 2), (29, 68, 1), (30, 71, 1.5)]
    for bar in range(28):
        root, chord = chords[bar % 8]
        comp(song, bar, chord, [(0, 3.2, .72)] if bar % 2 else [(0, 2.2, .75), (2.5, 1.2, .45)], 15)
        song.add('bass', bar, 0, low(root, 2.2 * song.beat))
        song.add('bass', bar, 2.5, low(root + (7 if root < 43 else -5), 1.2 * song.beat, .8))
        for i, note in enumerate(chord[:3]):
            song.add('pad', bar, 0, strings(note - 12 if note > 60 else note, 3.9 * song.beat, 170 + bar, 1000), .2 + .3 * i)
        if bar >= 4:
            song.add('kick', bar, 0, kick(.85)); song.add('kick', bar, 2.75, kick(.5))
            song.add('rim', bar, 1, rimshot(), .6); song.add('rim', bar, 3, rimshot(), .6)
            for beat in EIGHTHS:
                song.add('hat', bar, beat, hat(.04, 6), .35, .8 if beat % 1 else .45)
    soft = lambda n, s: keys(n, s, .95)
    melody(song, 4, half(tune, 1), soft, .58, .9)
    melody(song, 8, [(b, n - 12, l) for b, n, l in tune], pluck, .4)
    melody(song, 16, tune, soft, .58, .9)
    melody(song, 24, half(tune, 0), pluck, .42, .8)
    song.add('bass', 28, 0, low(45, 3)); comp(song, 28, (55, 60, 64, 71), [(0, 3.4, .7)], 15)
    return finish(song, {'keys': .78, 'bass': .36, 'pad': .2, 'kick': .42, 'rim': .12, 'hat': .11, 'lead': .36},
                  {'keys': .34, 'pad': .6, 'rim': .4, 'lead': .5}, {'lead': 1})


def road_trip():
    """98 beats a minute in C minor with a raised sixth: the brighter one."""
    song = Song(98, 36, swing=.03)
    chords = [(48, (58, 62, 63, 67)), (53, (57, 60, 62, 67)), (48, (58, 62, 63, 67)), (53, (57, 60, 63, 67)),
              (44, (55, 60, 63, 67)), (46, (56, 60, 62, 65)), (48, (58, 62, 63, 67)), (43, (59, 62, 65, 68))]
    hook = [(0, 67, .5), (.5, 70, .5), (1, 72, 1), (2.5, 70, .5), (3, 67, 1), (4.5, 69, .5), (5, 72, 1), (6, 74, .5), (6.5, 72, 1),
            (8, 75, 1), (9, 74, .5), (9.5, 72, .5), (10, 70, 1.5), (12.5, 69, .5), (13, 67, 1), (14, 65, 1.5),
            (16, 63, .5), (16.5, 67, .5), (17, 72, 1), (18.5, 70, .5), (19, 67, 1), (20.5, 65, .5), (21, 68, 1), (22, 74, 1.5),
            (24, 75, 1), (25, 72, .5), (25.5, 70, .5), (26, 67, 1.5), (28.5, 65, .5), (29, 68, 1), (30, 71, 1), (31, 74, .5)]
    for bar in range(36):
        root, chord = chords[bar % 8]
        comp(song, bar, chord, [(0, .35, .8), (.75, .3, .55), (2.5, .35, .75), (3.25, .3, .5)], 25)
        for beat, note, length in ((0, root, .7), (.75, root, .25), (1.5, root + 12, .35), (2, root, .6), (2.75, root + 10, .3), (3.5, root + 7, .35)):
            song.add('bass', bar, beat, low(note - 12, length * song.beat, .95))
        if bar >= 4:
            groove(song, bar, [(0, 1), (.75, .45), (2, .8), (2.75, .6)], [1, 3], [n / 4 for n in range(16)], 14, fill=bar % 8 == 3)
        if bar >= 20:
            song.add('clap', bar, 1, clap(), .5); song.add('clap', bar, 3, clap(), .5)
            for i, note in enumerate(chord[1:]):
                song.add('pad', bar, 0, strings(note + 12, 3.8 * song.beat, 270 + bar, 2400), .2 + .3 * i)
    melody(song, 4, half(hook, 1), pluck, .45)
    melody(song, 8, hook, pluck, .45)
    melody(song, 16, [(b, n - 12, l) for b, n, l in hook], lambda n, s: brass(n, s * .9, .8), .55, .55)
    melody(song, 24, hook, lambda n, s: keys(n, s, 1.15), .56, .85)
    melody(song, 32, half(hook, 0), pluck, .45)
    song.add('bass', 36, 0, low(36, 2)); comp(song, 36, (58, 62, 63, 67), [(0, 2.6, .8)], 25)
    return finish(song, {'keys': .8, 'bass': .34, 'kick': .5, 'snare': .34, 'hat': .12, 'clap': .15, 'pad': .11, 'lead': .36},
                  {'keys': .16, 'snare': .16, 'clap': .2, 'pad': .5, 'lead': .28}, {'lead': .75})


def tip_off():
    """The title screen: 94 beats a minute in D minor, big drums, low strings and a rising brass call."""
    song = Song(94, 32)
    chords = [(38, (57, 62, 65)), (34, (58, 62, 65)), (41, (57, 60, 65)), (36, (55, 60, 64)),
              (38, (57, 62, 65)), (43, (58, 62, 67)), (34, (58, 62, 65)), (45, (57, 61, 64))]
    call = [(0, 62, .75), (.75, 65, .25), (1, 69, 2), (3.5, 67, .5), (4, 65, 1.5), (5.5, 62, .5), (6, 65, 2), (8, 65, .75), (8.75, 67, .25), (9, 72, 2),
            (11.5, 69, .5), (12, 67, 3), (16, 62, .75), (16.75, 65, .25), (17, 69, 2), (19.5, 72, .5), (20, 74, 1.5), (21.5, 70, .5), (22, 67, 2),
            (24, 65, 1), (25, 70, 1), (26, 74, 2), (28, 73, 1), (29, 76, 1), (30, 69, 2)]
    for bar in range(32):
        root, chord = chords[bar % 8]
        part = bar // 8
        for i, note in enumerate((root + 12,) + chord):
            song.add('pad', bar, 0, strings(note, 3.95 * song.beat, 370 + bar, 900 + 350 * part), .15 + .23 * i)
        if part >= 1:
            for beat in (0, .5, 1, 1.5, 2, 2.5, 3, 3.5):
                song.add('bass', bar, beat, low(root, .4 * song.beat, 1 if beat % 1 == 0 else .7))
        else:
            song.add('bass', bar, 0, low(root, 3.6 * song.beat))
        if part >= 1 or bar >= 4:
            song.add('kick', bar, 0, kick(1)); song.add('kick', bar, 2, kick(.8)); song.add('kick', bar, 2.75, kick(.55))
        if part >= 1:
            for beat in (1, 3):
                song.add('snare', bar, beat, snare(24, 1.2)); song.add('clap', bar, beat, clap())
            for n in range(16):
                song.add('hat', bar, n / 4, hat(.04, 26), .6, .9 if n % 4 == 0 else .5)
        if bar % 4 == 3:
            for i, note in enumerate((50, 50, 47, 45, 43, 38)):
                song.add('tom', bar, 2 + i / 3, tom(note), .25 + .1 * i, .6 + .08 * i)
        if part in (0, 2):
            for n, step in enumerate((0, 1, 2, 1, 0, 2, 1, 2)):
                song.add('arp', bar, n / 2, pluck(chord[step] + 12, .5 * song.beat, .8), .3 + .05 * n)
    horn = lambda n, s: brass(n, s * .95)
    melody(song, 8, call, horn, .5)
    melody(song, 24, call, horn, .45)
    melody(song, 24, [(b, n + 12, l) for b, n, l in call], lambda n, s: brass(n, s * .95, .5), .6)
    song.add('tom', 32, 0, tom(38)); song.add('kick', 32, 0, kick(1)); song.add('bass', 32, 0, low(38, 2.4))
    for i, note in enumerate((50, 57, 62, 65, 69)):
        song.add('pad', 32, 0, strings(note, 1.6, 470, 1800), .15 + .17 * i)
    return finish(song, {'pad': .3, 'bass': .32, 'kick': .55, 'snare': .36, 'clap': .2, 'hat': .11, 'tom': .5, 'arp': .13, 'lead': .42},
                  {'pad': .4, 'snare': .24, 'clap': .24, 'tom': .4, 'arp': .4, 'lead': .36}, {'arp': .75})


# name: (maker, target loudness for music and beds or None, peak level in dB, ogg quality)
SOUNDS = {
    'ui-press': (lambda: tick(520, 760), None, -17, 3),
    'ui-page': (lambda: tick(300, 460, .07), None, -17, 3),
    'ui-confirm': (lambda: two_notes(76, 81, .07, .26), None, -16, 3),
    'ui-back': (lambda: two_notes(76, 71, .06, .2), None, -18, 3),
    'ui-award': (award, None, -11, 4),
    'swish': (swish, None, -8, 4),
    'rim': (rim, None, -9, 4),
    'block': (block, None, -8, 4),
    'whistle': (whistle, None, -14, 4),
    'buzzer': (buzzer, None, -12, 4),
    'cheer': (cheer, None, -5, 4),
    'groan': (groan, None, -9, 4),
    'crowd': (crowd, None, -9, 4),
    'music-tip-off': (tip_off, -18, -1.5, 4),
    'music-front-office': (front_office, -19, -1.5, 4),
    'music-film-room': (film_room, -20, -1.5, 4),
    'music-road-trip': (road_trip, -19, -1.5, 4),
}


def loudness(samples):
    """Integrated loudness (EBU R128) as ffmpeg measures it."""
    run = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(RATE), '-ac', str(samples.shape[1]), '-i', '-',
                          '-af', 'ebur128', '-f', 'null', '-'], input=samples.astype('<f4').tobytes(), capture_output=True, check=True)
    line = [l for l in run.stderr.decode().splitlines() if l.strip().startswith('I:')][-1]
    return float(line.split()[1])


def main(names):
    OUT.mkdir(parents=True, exist_ok=True)
    for name in names or SOUNDS:
        make, target, top, quality = SOUNDS[name]
        samples = make()
        if samples.ndim == 1:
            samples = samples[:, None]
        if target is not None:
            samples = samples * 10 ** ((target - loudness(samples)) / 20)
            if np.max(np.abs(samples)) > 10 ** (top / 20):
                limit = 10 ** (top / 20)
                samples = np.tanh(samples / limit) * limit
        else:
            samples = peak(samples, top)
        assert np.all(np.isfinite(samples)) and np.max(np.abs(samples)) < 1, name
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', str(samples.shape[1]), '-i', '-',
                        '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libvorbis', '-q:a', str(quality), str(OUT / f'{name}.ogg')],
                       input=samples.astype('<f4').tobytes(), check=True)
        print(f'{name}: {samples.shape[0] / RATE:.2f} s, {samples.shape[1]} channel(s), {(OUT / f"{name}.ogg").stat().st_size // 1024} KB')


if __name__ == '__main__':
    main(sys.argv[1:])
