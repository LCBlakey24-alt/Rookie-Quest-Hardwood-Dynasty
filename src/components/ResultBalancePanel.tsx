import { resultBalance, localResultBalanceExport, type ResultBalance } from '../game/resultBalance';
import type { SimulatedGameResult } from '../game/simulateGame';

function ratio(n: number, d: number) {
  return d ? `${n}/${d} (${Math.round(n / d * 100)}%)` : '—';
}
const rows: { label: string; value: (r: ResultBalance) => string }[] = [
  { label: 'Settled games', value: r => String(r.games) },
  { label: 'Average total points', value: r => r.games ? (r.totalPoints / r.games).toFixed(1) : '—' },
  { label: 'Close games (≤5)', value: r => ratio(r.close, r.games) },
  { label: 'Blowouts (≥20)', value: r => ratio(r.blowouts, r.games) },
  { label: 'Home wins (non-neutral)', value: r => ratio(r.homeWins, r.nonNeutralGames) },
  { label: 'Neutral games', value: r => String(r.neutralGames) },
  { label: 'Upsets (forecast with favourite)', value: r => ratio(r.upsets, r.forecastGames) },
  { label: 'No recorded forecast', value: r => String(r.unclassified) },
];

export function ResultBalancePanel({regular, postseason}: {
  regular: SimulatedGameResult[]; postseason: SimulatedGameResult[];
}) {
  const a = resultBalance(regular), b = resultBalance(postseason);
  function download() {
    const data = JSON.stringify(localResultBalanceExport(regular, postseason), null, 2);
    const href = URL.createObjectURL(new Blob([data], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = href;
    link.download = 'hardwood-result-balance.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  return <article className="panel" aria-label="Result balance">
    <div className="panel-header"><div><h3>Result balance</h3>
      <p className="muted">Compare all recorded league and playoff results in this save.</p></div>
      <button className="secondary-action" onClick={download}>Export local counts</button>
    </div>
    <div className="player-shot-table-wrap" role="region" aria-label="Result balance comparison" tabIndex={0}>
      <table className="player-shot-table analysis-table result-balance-table">
        <thead><tr><th scope="col">Measure</th><th scope="col">Regular season</th><th scope="col">Postseason</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.value(a)}</td><td>{row.value(b)}</td></tr>)}</tbody>
      </table>
    </div>
    <p className="muted">Even or missing pre-game forecasts are not classed as upsets. Small samples vary; a playoff upset is not evidence of bias. Export is aggregate only and never sent automatically.</p>
  </article>;
}
