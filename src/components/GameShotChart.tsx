import { useState } from 'react';
import { shotChartData } from '../game/shotChart';
import type { ShotLine } from '../game/playerSkills';
import { CourtDiagram, courtPositions } from './CourtDiagram';

export function GameShotChart({ shooting, title = 'Game shot chart' }: { shooting?: ShotLine; title?: string }) {
  const [heat, setHeat] = useState(false);
  const chart = shotChartData(shooting);
  if (!chart) return <p>Exact shot locations were not tracked for this appearance.</p>;
  if (!chart.covered) return <p>{chart.broadAttempts ? 'No field-goal attempts had a recorded location for this appearance.' : 'No field-goal attempts in this appearance.'}</p>;
  const peak = Math.max(...chart.data.map(row => row.attempts));
  return (
    <section className="gm-game-shot-chart" aria-label={title}>
      <h4>{title}</h4>
      <button className="secondary-action" aria-pressed={heat} onClick={() => setHeat(val => !val)}>Shot heatmap</button>
      <p>{chart.covered} of {chart.broadAttempts} field-goal attempts located · {heat
        ? 'Larger, hotter circles show more attempts. Numbers are attempts by zone.'
        : 'O made · X missed. Markers are grouped by court spot, not exact coordinates.'}</p>
      <div className="gm-court-layout">
        <CourtDiagram>
          {chart.data.map(({ id, made, attempts }) => {
            const [x, y] = courtPositions[id];
            if (heat) {
              const intensity = attempts / peak;
              return <g key={id}>
                <circle cx={x} cy={y} r={12 + 7 * Math.sqrt(intensity)}
                  fill={intensity > .7 ? '#ff8b59' : intensity > .35 ? '#ffdb7f' : '#95dfe4'} />
                <text x={x} y={y + 5} fill="#0b1625" fontSize="15" fontWeight="800" textAnchor="middle">{attempts}</text>
              </g>;
            }
            // Small deterministic offsets separate attempts within the schematic zone.
            const shown = Math.min(20, attempts);
            const cols = Math.min(shown, 5);
            return <g key={id} className="gm-shot-cluster">
              {Array.from({ length: shown }, (_, i) => {
                const cx = x + (i % cols - (cols - 1) / 2) * 10;
                const cy = y + (Math.floor(i / cols) - (Math.ceil(shown / cols) - 1) / 2) * 10;
                return i < made
                  ? <circle key={i} cx={cx} cy={cy} r="3.8" className="gm-shot-made" />
                  : <path key={i} d={`M${cx - 3.5} ${cy - 3.5} l7 7 m-7 0 l7 -7`} className="gm-shot-missed" />;
              })}
              {attempts > shown && <text x={x} y={y + 25} textAnchor="middle">+{attempts - shown}</text>}
            </g>;
          })}
        </CourtDiagram>
        <div className="gm-court-readout">
          <h4>Makes / attempts</h4>
          <dl className="gm-core-list">
            {chart.data.map(({ id, label, made, attempts }) => <div key={id} className="gm-core-row">
              <dt>{label}</dt><dd>{made} / {attempts}</dd>
            </div>)}
          </dl>
        </div>
      </div>
    </section>
  );
}
