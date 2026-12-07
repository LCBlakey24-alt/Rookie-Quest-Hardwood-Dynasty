import type { ReactNode } from 'react';

export function StatsTable({ label, columns, children }: {
  label: string; columns: readonly string[]; children: ReactNode;
}) {
  return <div className="table-scroll stats-table-scroll" tabIndex={0} role="region" aria-label={label}>
    <table className="nabl-table" aria-label={label}>
      <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}
