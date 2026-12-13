import type { CSSProperties } from 'react';
import type { Report } from './contracts';
import { Pill } from '../ui';
import css from './training.module.css';

const lowerIsBetter = (metric: string) => /mae|wape|rmse|mse|error|loss/u.test(metric);
const metricNames: Record<string, string> = {
  macro_f1: 'Macro F1', average_precision: 'Average precision', mae: 'Mean absolute error', f1: 'F1 score', wape: 'Weighted absolute % error',
};

export default function ModelReport({ report }: { report: Report }) {
  const active = report.details.active_comparison as { version: number; value: number } | undefined;
  const max = Math.max(report.baseline, report.candidate, active?.value ?? 0, .001);
  const series = report.details.series;
  const forecasts = series?.filter(row => row.item === series[0].item).slice(0, 14);
  const forecastPeak = Math.max(1, ...(forecasts ?? []).map(row => Math.max(row.actual, row.forecast)));
  const lower = lowerIsBetter(report.metric);
  const better = lower ? report.candidate < report.baseline : report.candidate > report.baseline;
  const tie = report.candidate === report.baseline;
  const unit = report.metric === 'mae' ? ' units' : '';
  return <div className={css.report}>
    <div className={css.reportHead}>
      <div><h3>{metricNames[report.metric] ?? report.metric.replaceAll('_', ' ')}</h3>
        <p>{report.source} · {report.split} · {report.samples.toLocaleString()} samples · {report.passed ? 'Passed gate' : 'Below gate'}</p></div>
      <span className={css.badges}><Pill tone="info">{lower ? '↓ Lower is better' : '↑ Higher is better'}</Pill>
        <Pill tone={report.passed ? 'good' : 'bad'}>{report.passed ? 'Passed gate' : 'Below gate'}</Pill></span>
    </div>
    {report.baseline_name && <p>Baseline · {report.baseline_name}{report.metric === 'mae' && ' · Lower is better'}</p>}
    <div className={css.scoreboard} role="img" aria-label={`${report.metric} candidate ${report.candidate.toFixed(3)}, baseline ${report.baseline.toFixed(3)}`}>
      {[['Candidate', report.candidate, 'var(--teal)'], ['Baseline', report.baseline, '#a9a698'],
        ...(active ? [[`Active comparator v${active.version}`, active.value, 'var(--ocean)']] : [])].map(([label, score, color], index) =>
        <div className={css.metric} key={String(label)}><span>{label}</span>
          <div><i style={{ width: Number(score) / max * 100 + '%', background: String(color), '--d': index } as CSSProperties} /></div>
          <strong>{Number(score).toFixed(3)}<small>{unit}</small></strong></div>)}
      <div className={css.axis} aria-hidden="true"><span>0</span><span>{(max / 2).toFixed(2)}</span><span>{max.toFixed(2)}</span></div>
    </div>
    <p className={css.verdict} data-good={tie ? undefined : better}>{tie ? 'Candidate and baseline scored the same on this split.' :
      better ? `Candidate ${lower ? 'error is lower than' : 'scores above'} the baseline by ${Math.abs(report.candidate - report.baseline).toFixed(3)}${unit} on this split.` :
        `The baseline ${lower ? 'error is lower' : 'scores higher'} by ${Math.abs(report.candidate - report.baseline).toFixed(3)}${unit} on this split.`}</p>
    {report.details.confusion && <details><summary>Confusion matrix and class scores</summary>
      <div className={css.scroll}><table className={css.heat}><thead><tr><th>Actual ↓ / Predicted →</th>{report.details.classes?.map(label =>
        <th key={label}>{label}</th>)}</tr></thead><tbody>{report.details.confusion.map((row, index) => {
          const rowTotal = Math.max(1, row.reduce((sum, value) => sum + value, 0));
          return <tr key={index}><th>{report.details.classes?.[index]}</th>{row.map((value, column) => <td key={column}
            style={{ '--h': value / rowTotal } as CSSProperties} data-diagonal={index === column || undefined}>{value}</td>)}</tr>;
        })}</tbody></table></div>
      {Object.entries(report.details.per_class ?? {}).filter(([, value]) => typeof value === 'object').map(([name, value]) =>
        <p key={name}>{name} · precision {value.precision.toFixed(2)} · recall {value.recall.toFixed(2)}</p>)}
    </details>}
    {series?.length ? <details><summary>Held-out forecast and observed demand</summary>
      <p>{series[0].item} · <span className={css.key} data-series="actual">Observed</span> and <span className={css.key} data-series="forecast">Forecast</span> units per day</p>
      <div className={css.forecasts} role="img" aria-label={'Daily observed versus forecast units for ' + series[0].item}>
        {forecasts?.map(row => <span key={row.day} title={row.day + ' · ' + row.actual + ' observed · ' + row.forecast + ' forecast'}>
          <i style={{ height: row.actual / forecastPeak * 100 + '%' }} />
          <i style={{ height: row.forecast / forecastPeak * 100 + '%' }} />
        </span>)}
      </div>
      <div className={css.scroll}><table><thead><tr><th>Day</th><th>Item</th><th>Actual</th><th>Forecast</th></tr></thead>
        <tbody>{series.slice(0, 20).map(row => <tr key={row.day + row.item}><td>{row.day}</td><td>{row.item}</td>
          <td>{row.actual}</td><td>{row.forecast}</td></tr>)}</tbody></table></div>
    </details> : null}
    {report.details.error_bins && <details><summary>Forecast error distribution</summary>
      <div className={css.distribution}>{Object.entries(report.details.error_bins).sort(([a], [b]) => Number(a) - Number(b))
        .map(([bin, count]) => <div key={bin} title={`${bin} to ${Number(bin) + 5}: ${count}`}>
          <i style={{ height: count / Math.max(1, ...Object.values(report.details.error_bins!)) * 68 + 'px' }} /><small>{bin}</small></div>)}</div>
    </details>}
    <details><summary>Additional metrics and slices</summary>
      <dl className={css.kv}>{Object.entries(report.details).filter(([, value]) => typeof value !== 'object').map(([key, value]) =>
        <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{String(typeof value === 'number' ? Number(value.toFixed(3)) : value)}</dd></div>)}</dl>
      {Object.entries(report.slices).map(([key, value]) => <p key={key}><b>{key}</b> · {Object.entries(value).map(([metric, n]) =>
        `${metric} ${Number(n.toFixed(3))}`).join(' · ')}</p>)}
    </details>
  </div>;
}
