import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

// Synthetic arena bed. Isolate even the noise generator from the simulation's random stream.
function startAmbience(context: AudioContext) {
  const buffer = context.createBuffer(2, context.sampleRate * 6, context.sampleRate);
  let seed = 1493;
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) {
      seed = Math.imul(seed, 16807) >>> 0;
      samples[i] = (seed / 2147483648 - 1) * (.76 + .2 * Math.sin(10 * Math.PI * i / samples.length));
    }
  }
  const sound = context.createBufferSource();
  sound.buffer = buffer;
  sound.loop = true;
  const level = context.createGain();
  level.gain.value = 0;
  for (const hz of [350,630,1140]) {
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = hz;
    band.Q.value = 2;
    sound.connect(band).connect(level);
  }
  level.connect(context.destination);
  sound.start();
  return level;
}

export function CrowdSound({ playing, score, grade }: { playing: boolean; score: number; grade?: number }) {
  const [bed, setBed] = useState<GainNode | null>(null);
  const [failed, setFailed] = useState(false);
  const previous = useRef(score);
  const context = useRef<AudioContext | null>(null);
  useEffect(() => () => { void context.current?.close(); context.current = null; }, []);
  useEffect(() => {
    const cheer = previous.current < score;
    previous.current = score;
    if (!bed) return;
    const now = bed.context.currentTime;
    const volume = playing ? .04 + (grade ?? 2) * .008 : 0;
    bed.gain.cancelScheduledValues(now);
    bed.gain.setTargetAtTime(volume * (cheer ? 2.35 : 1), now, .08);
    if (cheer) bed.gain.setTargetAtTime(volume, now + .3, .42);
  }, [playing, score, grade, bed]);
  async function toggle() {
    if (context.current) {
      void context.current.close();
      context.current = null;
      setBed(null);
      return;
    }
    try {
      const audio = new AudioContext();
      context.current = audio;
      await audio.resume();
      if (audio === context.current) setBed(startAmbience(audio));
    } catch {
      void context.current?.close();
      context.current = null;
      setFailed(true);
    }
  }
  if (!window.AudioContext || failed) return <span>Audio unavailable</span>;
  return <button type="button" className="secondary-action" aria-pressed={!!bed} onClick={toggle}>
    {bed ? <Volume2 aria-hidden="true"/> : <VolumeX aria-hidden="true"/>} Crowd sound
  </button>;
}
