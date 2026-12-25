// Each independently playable segment has its own container header. Keeping at
// most three short segments avoids shipping broken slices of one long WebM.
export const REPORT_SEGMENT_MS = 5000;
export const MAX_REPORT_BYTES = 2_500_000;
export const MAX_REPORT_SEGMENTS = 3;
export type ReportClip = { blob: Blob; durationMs: number };
export function retainRecentClips(previous: ReportClip[], clip: ReportClip): ReportClip[] {
  if (!clip.blob.size || clip.durationMs <= 0 || clip.durationMs > REPORT_SEGMENT_MS + 1000 || clip.blob.size > MAX_REPORT_BYTES) return previous;
  const next = [...previous, clip].slice(-MAX_REPORT_SEGMENTS);
  while (next.reduce((sum, item) => sum + item.blob.size, 0) > MAX_REPORT_BYTES || next.reduce((sum, item) => sum + item.durationMs, 0) > 15_000) next.shift();
  return next;
}
export function canCaptureReport() {
  return typeof navigator.mediaDevices?.getDisplayMedia === 'function' && typeof MediaRecorder !== 'undefined';
}
export class ReportCapture {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private clips: ReportClip[] = [];
  private running = false;
  private finish: ((clips: ReportClip[]) => void) | null = null;
  private generation = 0;
  private onEnd: () => void;
  constructor(onEnd: () => void) { this.onEnd = onEnd; }
  async start() {
    if (this.running || !canCaptureReport()) throw new Error('Screen recording is unavailable on this device.');
    const generation = ++this.generation;
    // Native permission prompt; browser-tab only, no microphone, system audio or camera.
    const options = { video: { displaySurface: 'browser', frameRate: { ideal: 15, max: 20 }, width: { ideal: 960, max: 1280 }, height: { ideal: 540, max: 720 } }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude' };
    const stream = await navigator.mediaDevices.getDisplayMedia(options);
    if (generation !== this.generation) { stream.getTracks().forEach(track => track.stop()); throw new Error('Capture cancelled.'); }
    const video = stream.getVideoTracks()[0];
    if (!video || video.getSettings().displaySurface !== 'browser') {
      stream.getTracks().forEach(track => track.stop());
      throw new Error('Choose the Hardwood Champions browser tab, not your whole screen or another window.');
    }
    this.stream = stream; this.clips = []; this.running = true;
    video.addEventListener('ended', () => { this.discard(); this.onEnd(); }, { once: true });
    try { this.record(); } catch (error) { this.discard(); throw error; }
  }
  private record() {
    if (!this.running || !this.stream) return;
    const mimeType = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(this.stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 700_000 });
    this.recorder = recorder;
    const start = performance.now(), chunks: Blob[] = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      if (this.recorder !== recorder) return;
      clearTimeout(this.timer);
      const durationMs = Math.round(performance.now() - start);
      this.clips = retainRecentClips(this.clips, { blob: new Blob(chunks, { type: recorder.mimeType }), durationMs });
      this.recorder = null;
      if (this.running) {
        try { this.record(); } catch { this.discard(); this.onEnd(); }
      } else {
        const resolve = this.finish;
        this.finish = null;
        const clips = this.clips;
        this.release();
        resolve?.(clips);
      }
    };
    recorder.onerror = () => { this.discard(); this.onEnd(); };
    recorder.start();
    this.timer = setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, REPORT_SEGMENT_MS);
  }
  freeze(): Promise<ReportClip[]> {
    this.running = false;
    clearTimeout(this.timer);
    if (!this.recorder || this.recorder.state === 'inactive') {
      const clips = this.clips; this.release(); return Promise.resolve(clips);
    }
    return new Promise(resolve => {
      this.finish = resolve;
      this.recorder?.stop();
      // A broken encoder must not leave the user's screen shared.
      this.timer = setTimeout(() => { this.discard(); resolve([]); }, 1500);
    });
  }
  private release() {
    clearTimeout(this.timer);
    this.recorder = null;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.clips = [];
  }
  discard() {
    ++this.generation;
    this.running = false;
    const resolve = this.finish;
    this.finish = null;
    const recorder = this.recorder;
    this.recorder = null;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    this.release();
    resolve?.([]);
  }
}
