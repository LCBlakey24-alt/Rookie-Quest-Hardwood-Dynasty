import { desktopBridge } from './game/gameStorage';

// What a player can send with a bug report. It describes the build and the fault only:
// no career data, names or file paths from this device.
export function problemReport(error: unknown, componentStack = ''): string {
  const fault = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown problem');
  let build = 'Web build';
  try {
    const info = desktopBridge()?.info();
    if (info) build = `Desktop ${info.version} (${info.platform}${info.packaged ? '' : ', development'})`;
  } catch { /* The shell is not answering; the report still says what failed. */ }
  const stack = (fault.stack ?? '').split('\n').slice(0, 14).join('\n');
  const where = componentStack.trim().split('\n').slice(0, 10).map(line => line.trim()).join('\n');
  return [
    'Hardwood Champions problem report',
    `Time: ${new Date().toISOString()}`,
    `Build: ${build}`,
    `Window: ${window.innerWidth}x${window.innerHeight}, ${document.body.className.match(/density-[\w-]+/)?.[0] ?? 'default layout'}`,
    `Problem: ${fault.name}: ${fault.message}`,
    stack && `Trace:\n${stack}`,
    where && `Screen parts:\n${where}`,
  ].filter(Boolean).join('\n');
}

export type SavedReport = { ok: boolean; file?: string; message?: string };

/** Desktop only: appends the report to Logs/problems.log beside the saves. */
export async function saveProblemReport(kind: string, text: string): Promise<SavedReport | null> {
  const report = desktopBridge()?.reportProblem;
  if (!report) return null;
  try { return await report(kind, text); }
  catch { return { ok: false, message: 'The problem report could not be saved to this PC.' }; }
}

// Faults that do not blank the screen (a button handler, a rejected promise) are still
// worth a line in the desktop log, so a playtester's file shows what led up to a crash.
export function watchProblems(): () => void {
  if (!desktopBridge()?.reportProblem) return () => {};
  const seen = new Set<string>();
  const note = (kind: string, fault: unknown) => {
    const text = problemReport(fault);
    const key = text.split('\n').find(line => line.startsWith('Problem: ')) ?? text;
    if (seen.has(key) || seen.size >= 12) return;
    seen.add(key);
    void saveProblemReport(kind, text);
  };
  const onError = (event: ErrorEvent) => note('error', event.error ?? event.message);
  const onRejection = (event: PromiseRejectionEvent) => note('rejected promise', event.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
