import { useEffect, useRef, useState } from 'react';
import { Bug, Video, X } from 'lucide-react';
import { strToU8, zipSync } from 'fflate';
import { canCaptureReport, MAX_REPORT_BYTES, ReportCapture, type ReportClip } from '../game/reportCapture';
import { desktopBridge } from '../game/gameStorage';

declare const __HARDWOOD_VERSION__: string;
declare const __HARDWOOD_BUILD__: string;
const eventName = 'hardwood:report-issue';
const supportEmail = 'rookiequestofficial@gmail.com';
type Attachment = { blob: Blob; name: string; url: string; durationMs?: number };
const supported = ['video/webm', 'video/mp4', 'image/png', 'image/jpeg', 'image/webp'];
const clipType = (blob: Blob) => blob.type.split(';')[0];
const extension = (type: string) => ({'video/webm':'webm','video/mp4':'mp4','image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[type] ?? 'bin');
export function ReportIssueButton({ screen, className = 'hd-report-trigger' }: { screen: string; className?: string }) {
  return <button type="button" className={className} aria-label="Report an issue" title="Report an issue"
    onClick={() => window.dispatchEvent(new CustomEvent(eventName, { detail: screen }))}><Bug size={16} aria-hidden="true" /><span>Report</span></button>;
}
function asAttachment(blob: Blob, index: number, durationMs?: number): Attachment {
  return { blob, name: `evidence-${index + 1}.${extension(clipType(blob))}`, url: URL.createObjectURL(blob), durationMs };
}
function discardAttachments(list: Attachment[]) { for (const item of list) URL.revokeObjectURL(item.url); }
function reportId() { return crypto.randomUUID(); }

export function ReportIssueOverlay() {
  const dialog = useRef<HTMLDialogElement>(null);
  const capture = useRef<ReportCapture | null>(null);
  const evidenceRef = useRef<Attachment[]>([]);
  const [evidence, setEvidence] = useState<Attachment[]>([]);
  const [recording, setRecording] = useState(false);
  const recordingRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState('Game');
  const [description, setDescription] = useState('');
  const [include, setInclude] = useState(false);
  const [notice, setNotice] = useState('');
  const [id, setId] = useState('');
  const [receipt, setReceipt] = useState(false);
  const [inboxAvailable, setInboxAvailable] = useState(false);
  const opening = useRef(false);
  function replaceEvidence(items: Attachment[]) {
    discardAttachments(evidenceRef.current);
    evidenceRef.current = items;
    setEvidence(items);
    setInclude(false);
  }
  useEffect(() => {
    const recorder = new ReportCapture(() => { recordingRef.current = false; setRecording(false); setNotice('Screen sharing stopped. Nothing was sent.'); });
    capture.current = recorder;
    const open = async (event: Event) => {
      if (dialog.current?.open || opening.current) return;
      opening.current = true;
      setScreen(typeof (event as CustomEvent).detail === 'string' ? (event as CustomEvent).detail.slice(0,80) : 'Game');
      setDescription(''); setNotice(''); setReceipt(false); setId(reportId());
      replaceEvidence([]);
      const wasRecording = recordingRef.current;
      recordingRef.current = false; setRecording(false);
      // Stop before opening the report: the form itself must never enter the clip.
      const clips: ReportClip[] = wasRecording ? await recorder.freeze() : [];
      replaceEvidence(clips.map((clip, index) => asAttachment(clip.blob, index, clip.durationMs)));
      if (dialog.current && !dialog.current.open) dialog.current.showModal();
      opening.current = false;
      setInboxAvailable(false);
      if (!desktopBridge()) void fetch('/api/report-issue', {cache:'no-store'})
        .then(response => response.ok ? response.json() : null)
        .then(value => setInboxAvailable(value?.available === true)).catch(() => setInboxAvailable(false));
    };
    const shortcut = (event: KeyboardEvent) => {
      if (event.altKey && event.shiftKey && event.code === 'KeyR') { event.preventDefault(); void open(new CustomEvent(eventName)); }
    };
    const clear = () => { recorder.discard(); recordingRef.current = false; setRecording(false); replaceEvidence([]); };
    window.addEventListener(eventName, open);
    window.addEventListener('keydown', shortcut);
    window.addEventListener('pagehide', clear);
    const hidden = () => { if (document.hidden && recordingRef.current) clear(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { recorder.discard(); discardAttachments(evidenceRef.current); window.removeEventListener(eventName, open); window.removeEventListener('keydown', shortcut); window.removeEventListener('pagehide', clear); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  function close() { capture.current?.discard(); replaceEvidence([]); setRecording(false); recordingRef.current = false; dialog.current?.close(); }
  async function startCapture() {
    if (!capture.current || busy) return;
    setBusy(true);
    try {
      await capture.current.start();
      recordingRef.current = true; setRecording(true);
      dialog.current?.close();
    } catch (err) { setNotice(err instanceof DOMException && err.name === 'NotSupportedError' ? 'Recording is not supported on this device. Attach a screenshot or short clip instead.' : err instanceof Error ? err.message : 'Screen sharing was cancelled.'); }
    finally { setBusy(false); }
  }
  function stopCapture() { capture.current?.discard(); recordingRef.current = false; setRecording(false); }
  const metadata = () => ({
    id, version: __HARDWOOD_VERSION__, build: __HARDWOOD_BUILD__, screen,
    device: desktopBridge() ? 'Desktop' : 'Browser',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    description: description.trim(),
  });
  const reportText = () => {
    const info = metadata();
    return `Hardwood Champions report ${info.id}\nVersion: ${info.version} (${info.build})\nScreen: ${info.screen}\nDevice: ${info.device} / ${info.viewport}\n\n${info.description}\n${include && evidence.length ? '\nEvidence is in the downloaded archive.' : ''}`;
  };
  async function download() {
    if (!description.trim()) { setNotice('Describe the issue first.'); return; }
    const files: Record<string, Uint8Array> = { 'report.txt': strToU8(reportText()) };
    if (include) for (const item of evidence) files[item.name] = new Uint8Array(await item.blob.arrayBuffer());
    const bytes = zipSync(files, { level: 0 });
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `hardwood-report-${id}.zip`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Report downloaded. Nothing has been sent yet.');
  }
  async function send() {
    if (!description.trim()) { setNotice('Describe the issue first.'); return; }
    setBusy(true); setNotice('');
    try {
      const attachments = include ? await Promise.all(evidence.map(async item => {
        const bytes = new Uint8Array(await item.blob.arrayBuffer());
        let binary = ''; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return { type: clipType(item.blob), data: btoa(binary), durationMs: item.durationMs };
      })) : [];
      const response = await fetch('/api/report-issue', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...metadata(), attachments }) });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.receipt === id) { setReceipt(true); replaceEvidence([]); setNotice(`Report received: ${id}. Thank you.`); }
      else setNotice(response.status === 429 ? 'Report limit reached. Try again later or use email.' : 'The report inbox is unavailable. Download or email your report instead. Nothing was sent.');
    } catch { setNotice('Could not reach the report inbox. Download or email your report instead.'); }
    finally { setBusy(false); }
  }
  function email() {
    if (!description.trim()) { setNotice('Describe the issue first.'); return; }
    if (include && evidence.length) { setNotice('Download the report, then attach the ZIP to your email.'); }
    window.location.href = `mailto:${supportEmail}?subject=${encodeURIComponent('Hardwood issue ' + id)}&body=${encodeURIComponent(reportText())}`;
  }
  return <>
    {recording && <aside className="hd-report-recording" role="status"><span aria-hidden="true">●</span> Recording last 15s locally <button type="button" onClick={stopCapture}>Stop & discard</button></aside>}
    <dialog ref={dialog} className="hd-report-dialog" aria-labelledby="hd-report-heading" onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
      <div className="hd-report-top"><h2 id="hd-report-heading">Report an issue</h2><button type="button" disabled={busy} aria-label="Close report" data-controller-back onClick={close}><X size={18}/></button></div>
      <p className="hd-report-context">v{__HARDWOOD_VERSION__} · {screen} · {__HARDWOOD_BUILD__}</p>
      {!receipt && <>
        <label>What happened? <textarea autoFocus value={description} maxLength={2000} onChange={event => setDescription(event.target.value)} placeholder="What did you do, and what did you expect?" rows={3} disabled={busy}/></label>
        <p>Only the build, screen, window size and your description are included by default. Please leave out passwords and personal information.</p>
        <div className="hd-report-evidence">
          {evidence.length ? <>
            <strong>Preview evidence</strong>
            <div className="hd-report-previews">{evidence.map(item => clipType(item.blob).startsWith('video/') ? <video key={item.url} src={item.url} controls muted playsInline preload="metadata"/> : <img key={item.url} src={item.url} alt="Selected screenshot"/>)}</div>
            <label className="hd-report-optin"><input type="checkbox" checked={include} onChange={event => setInclude(event.target.checked)} disabled={busy}/> Include the previewed evidence</label>
            <button type="button" disabled={busy} onClick={() => replaceEvidence([])}>Remove evidence</button>
          </> : <>
            <button type="button" disabled={busy || !canCaptureReport()} onClick={() => void startCapture()}><Video size={16}/> Enable last 15 seconds</button>
            <p>Select only this game tab, then reproduce the issue and press Report again. Video only, no microphone or audio. Nothing is uploaded until you choose to include it. On unsupported devices, attach your own screenshot or short clip.</p>
            <label>Attach evidence (optional) <input type="file" accept={supported.join(',')} disabled={busy} onChange={event => {
              const file = event.target.files?.[0]; event.target.value = '';
              if (!file) return;
              if (!supported.includes(clipType(file)) || file.size > MAX_REPORT_BYTES) { setNotice('Choose a PNG, JPEG, WebP, MP4 or WebM up to 2.5 MB.'); return; }
              replaceEvidence([asAttachment(file, 0)]);
            }}/></label>
          </>}
        </div>
        {inboxAvailable && <p>Submitted reports are kept in the private studio inbox for up to 30 days.</p>}
        {!inboxAvailable && <p>Direct submission is unavailable. Open an email to the studio, or download the report and attach it yourself.</p>}
        <div className="hd-report-actions">
          {inboxAvailable && <button type="button" disabled={busy || !description.trim()} onClick={() => void send()}>Send report</button>}
          <button type="button" disabled={busy || !description.trim()} onClick={() => void download()}>Download report</button>
          <button type="button" disabled={busy || !description.trim()} onClick={email}>Open email</button>
        </div>
      </>}
      <p role="status">{notice}</p>
      {receipt && <button type="button" onClick={close}>Done</button>}
    </dialog>
  </>;
}
