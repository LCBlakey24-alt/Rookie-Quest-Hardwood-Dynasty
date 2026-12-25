import React from 'react';
import { ReportIssueButton } from './ReportIssue';
import { desktopBridge } from '../game/gameStorage';
import { problemReport, saveProblemReport, type SavedReport } from '../problemReport';

type Props = { children: React.ReactNode };
type State = { failed: boolean; report: string; saved: SavedReport | null; note: string };

// Catches a screen that cannot be drawn. Without this the whole window goes blank, and a
// fullscreen controller player has no way back. It deliberately uses nothing from the
// career, so the fault that broke the game cannot break this screen too.
export class GameErrorBoundary extends React.Component<Props, State> {
  state: State = { failed: false, report: '', saved: null, note: '' };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    const report = problemReport(error, info.componentStack ?? '');
    this.setState({ report });
    // Pop-ups the game opened outside React (the pad keyboard) would sit on top of this screen.
    document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(dialog => dialog.close());
    delete document.body.dataset.controllerLost;
    void saveProblemReport('screen', report).then(saved => this.setState({ saved }));
  }

  private copy = async () => {
    try {
      await navigator.clipboard.writeText(this.state.report);
      this.setState({ note: 'Problem report copied.' });
    } catch {
      this.setState({ note: 'Could not copy. Open "Problem details" below and select the text.' });
    }
  };

  private openFolder = async () => {
    const problem = await desktopBridge()?.openSavesFolder().catch(() => 'failed');
    this.setState({ note: problem ? 'The saves folder could not be opened.' : 'Saves folder opened.' });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    const desktop = desktopBridge();
    const { report, saved, note } = this.state;
    return (
      <main className="hd-crash" aria-labelledby="hd-crash-title">
        <section className="hd-crash-card" role="alert">
          <img className="hd-crash-logo" src={`${import.meta.env.BASE_URL}branding/hardwood-champions/hardwood-champions-logo-dark.svg`}
            width="1752" height="538" alt="Hardwood Champions" />
          <h1 id="hd-crash-title">This screen hit a problem</h1>
          <p>The game could not show the screen you were opening, so it stopped here. The problem itself wrote nothing to your career.</p>
          <p>Restart the game and choose <strong>Continue</strong> to carry on from your last checkpoint. If it stops in the same place again,
            <strong> Load Career → Recover previous checkpoint</strong> opens the checkpoint before that one.</p>
          <div className="hd-crash-actions">
            <button type="button" className="hd-crash-main" id="hd-crash-restart" data-controller-primary autoFocus
              onClick={() => window.location.reload()}>Restart Game</button>
            <ReportIssueButton screen="Crash screen" />
            <button type="button" id="hd-crash-copy" onClick={() => void this.copy()}>Copy Problem Report</button>
            {desktop && <button type="button" id="hd-crash-folder" onClick={() => void this.openFolder()}>Open Saves Folder</button>}
            {desktop && <button type="button" id="hd-crash-quit" onClick={() => desktop.quit()}>Quit to Desktop</button>}
          </div>
          <p className="hd-crash-status" role="status">
            {note || (saved?.ok && saved.file ? `A problem report was saved to ${saved.file}`
              : saved ? (saved.message ?? 'The problem report could not be saved to this PC.') : '')}
          </p>
          <details className="hd-crash-details">
            <summary>Problem details</summary>
            <pre tabIndex={0}>{report}</pre>
          </details>
        </section>
      </main>
    );
  }
}
