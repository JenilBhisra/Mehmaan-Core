'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../app/landing/Icon';
import theme from '../app/landing/landing.module.css';
import type { history } from '../lib/pal/workforce';
import { businessDate, dateOffset, localDeadline } from '../lib/workforce';
import orders from './reception-orders.module.css';
import styles from './workforce-history.module.css';

type History = ReturnType<typeof history>;
type Metrics = History['metrics'];
type Metric = keyof Metrics;
type Range = { from: string; to: string };
type Format = 'number' | 'percent' | 'duration';
const periods = [['Today', 0], ['Yesterday', -1], ['Last 7 days', -6], ['Last 30 days', -29]] as const;

const labels: Record<Metric, string> = {
  assigned: 'Assignments', accepted: 'Accepted', completed: 'Collected', cancelled: 'Cancelled', pending: 'Pending',
  overdue: 'SLA breaches', onTime: 'On-time collection rate', acceptance: 'Average acceptance time',
  assignmentWait: 'Average time to assignment', preparation: 'Average preparation time', handoffWait: 'Average station handoff wait',
  pickupWait: 'Average pickup-to-loading wait', fulfillment: 'Average service fulfilment', robotWait: 'Average robot wait',
  navigation: 'Average navigation time', collection: 'Average guest collection wait',
  routineAssigned: 'Routine duties assigned', routineCompleted: 'Routine duties completed', routineRate: 'Routine completion rate',
  escalated: 'Escalated service tasks', shift: 'Shift time', break: 'Break time', available: 'Available time', busy: 'Busy time', offline: 'Offline time',
};
const lifecycle = ['assigned', 'accepted', 'completed', 'cancelled', 'pending'] as const;
const overview = ['assigned', 'completed', 'pending', 'overdue', 'onTime'] as const;
const efficiency = ['acceptance', 'assignmentWait', 'preparation', 'handoffWait', 'pickupWait', 'fulfillment', 'robotWait', 'navigation', 'collection'] as const;
const duties = ['routineAssigned', 'routineCompleted', 'routineRate', 'escalated'] as const;
const availability = ['shift', 'break', 'available', 'busy', 'offline'] as const;
const timestamp = (value: string, zone: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: zone }).format(new Date(value));
const formatDay = (date: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));
const round = (value: number) => Number(value.toFixed(1));

function DateFilters({ date, range, setRange }: { date: string; range: Range; setRange: (range: Range) => void }) {
  return <div className={`${orders.panel} ${styles.filters}`} role="group" aria-label="Date range">
    <div className={styles.presets} role="group" aria-label="Date presets">
      {periods.map(([label, offset]) => {
        const from = dateOffset(date, offset);
        const to = offset === -1 ? from : date;
        return <button key={label} type="button" className={theme.button} aria-pressed={range.from === from && range.to === to}
          onClick={() => setRange({ from, to })}>{label}</button>;
      })}
    </div>
    <div className={styles.custom}>
      <label>From <input type="date" value={range.from} onChange={event => setRange({ ...range, from: event.target.value })} /></label>
      <label>To <input type="date" value={range.to} onChange={event => setRange({ ...range, to: event.target.value })} /></label>
    </div>
  </div>;
}

function MetricValue({ value, format = 'number' }: { value?: number | null; format?: Format }) {
  if (value == null || !Number.isFinite(value)) return <>—</>;
  if (format === 'number') return <>{value}</>;
  if (format === 'percent') return <span title={`${value}%`}>{round(value)}%</span>;
  const displayed = round(value);
  const hours = Math.floor(displayed / 60);
  const minutes = round(displayed - hours * 60);
  const readable = hours ? `${hours} h${minutes ? ` ${minutes} min` : ''}` : `${minutes} min`;
  return <span title={`${value} minutes`} aria-label={`${value} minutes`}>{readable}</span>;
}

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return <section aria-label={title} className={`${orders.panel} ${className}`}>
    <header className={orders.sectionHeading}><h2>{title}</h2></header>
    {children}
  </section>;
}

function MetricTable({ values, keys, format = 'number', showBars = false }: {
  values: Metrics; keys: readonly Metric[]; format?: Format; showBars?: boolean;
}) {
  const max = showBars ? Math.max(1, ...keys.map(key => values[key] ?? 0)) : 1;
  return <dl className={styles.metricTable}>
    {keys.map(key => {
      const value = values[key];
      return <div key={key}>
        <dt>{labels[key]}</dt>
        <dd><MetricValue value={value} format={key === 'routineRate' ? 'percent' : format} /></dd>
        {value != null && (key === 'routineRate' || showBars) && <dd className={styles.metricBar} aria-hidden="true">
          <meter className={`${styles.meter} ${key === 'routineRate' ? styles.routine : styles.collected}`}
            min={0} max={key === 'routineRate' ? 100 : max} value={value} />
        </dd>}
      </div>;
    })}
  </dl>;
}

function Performance({ result, range, zone }: { result: History; range: Range; zone: string }) {
  const { metrics, chart, delays } = result;
  const peak = Math.max(1, ...chart.flatMap(([, row]) => [row.assigned, row.collected]));
  const rangeMinutes = (Date.parse(localDeadline(dateOffset(range.to, 1), '00:00', zone)) -
    Date.parse(localDeadline(range.from, '00:00', zone))) / 60_000;
  const recorded = metrics.available + metrics.busy + metrics.offline;
  return <>
    <Panel title="Service overview">
      <dl className={styles.overview}>
        {overview.map(key => <div key={key} data-metric={key} data-breach={key === 'overdue' && metrics.overdue > 0}>
          <dt>{labels[key]}</dt><dd><MetricValue value={metrics[key]} format={key === 'onTime' ? 'percent' : 'number'} /></dd>
        </div>)}
      </dl>
    </Panel>
    <Panel title="Collections by business date">
      {chart.length ? <div className={styles.collectionScroll} tabIndex={0} role="group" aria-label="Collections by business date table">
        <table className={`${orders.table} ${styles.collectionTable}`}>
          <thead><tr><th scope="col">Business date</th><th scope="col">Assigned</th><th scope="col">Collected</th>
            <th scope="col">On time</th><th scope="col">Routine duties</th></tr></thead>
          <tbody>{chart.map(([day, row]) => <tr key={day}>
            <th scope="row"><time dateTime={day}>{formatDay(day)}</time></th>
            <td><span>{row.assigned}</span><meter className={styles.meter} min={0} max={peak} value={row.assigned} aria-hidden="true" /></td>
            <td><span>{row.collected}</span><meter className={`${styles.meter} ${styles.collected}`} min={0} max={peak} value={row.collected} aria-hidden="true" /></td>
            <td title={`${row.onTime} of ${row.collected} collected on time`}>{row.collected ? Math.round(row.onTime / row.collected * 100) + '%' : '—'}</td>
            <td>{row.routineDone}/{row.routine}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className={styles.inline}>No recorded activity in this range.</p>}
    </Panel>
    <div className={styles.analyticsGrid}>
      <Panel title="Request lifecycle"><MetricTable values={metrics} keys={lifecycle} /></Panel>
      <Panel title="Service efficiency" className={styles.efficiency}><MetricTable values={metrics} keys={efficiency} format="duration" showBars /></Panel>
      <Panel title="Daily duties"><MetricTable values={metrics} keys={duties} /></Panel>
      <Panel title="Shift and availability">
        <MetricTable values={metrics} keys={availability} format="duration" />
        <p className={styles.inline}>Availability tracks recorded status across the selected business dates and can include time outside active shifts.</p>
        {recorded > rangeMinutes + .01 && <p className={styles.warning}>Recorded availability exceeds the selected time window. The original values are shown for review.</p>}
      </Panel>
      <Panel title="Recorded delays">
        {delays.length ? <ul className={styles.delays}>{delays.map((row, index) => <li key={index}>
          <span>{row.reason}</span><time dateTime={row.at}>{timestamp(row.at, zone)}</time>
        </li>)}</ul> : <p className={styles.inline}>No recorded delay reasons.</p>}
      </Panel>
    </div>
  </>;
}

function eventStyle(row: History['events'][number]): { icon: IconName; tone: string } {
  if (row.kind === 'Deadline') return { icon: 'warning', tone: /overdue|exceeded|missed/i.test(row.text) ? 'overdue' : 'warning' };
  if (row.kind === 'Escalation') return { icon: 'warning', tone: 'warning' };
  if (row.kind === 'Robot') return { icon: 'robot', tone: 'robot' };
  if (row.kind === 'Guest') return { icon: 'conversation', tone: 'request' };
  if (row.kind === 'Service ticket' || row.text.endsWith(' · Completed')) return { icon: 'check-circle', tone: 'completed' };
  return { icon: row.kind === 'Shift' ? 'layers' : 'housekeeping', tone: 'routine' };
}

function ActivityTimeline({ result, zone, page, setPage }: {
  result: History; zone: string; page: number; setPage: (page: number) => void;
}) {
  const groups = new Map<string, History['events']>();
  for (const event of result.events) {
    const day = businessDate(event.at, zone);
    const rows = groups.get(day);
    if (rows) rows.push(event);
    else groups.set(day, [event]);
  }
  return <Panel title="Activity timeline">
    {Array.from(groups, ([date, rows]) => <div key={date}>
      <h3 className={styles.dateHeading}><time dateTime={date}>{formatDay(date)}</time></h3>
      <ol className={styles.timeline}>{rows.map((row, index) => {
        const { icon, tone } = eventStyle(row);
        return <li key={index}>
          <span className={styles.eventIcon} data-tone={tone}><Icon name={icon} /></span>
          <div><strong>{row.kind}</strong><p>{row.text}</p></div>
          <time dateTime={row.at}>{timestamp(row.at, zone)}</time>
        </li>;
      })}</ol>
    </div>)}
    {!result.events.length && <p className={styles.inline}>No recorded work in this range.</p>}
    {result.total > 25 && <div className={styles.pagination} role="group" aria-label="History pagination">
      <span>Page {page + 1} of {Math.ceil(result.total / 25)}</span>
      <button className={theme.button} type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous page</button>
      <button className={theme.button} type="button" disabled={(page + 1) * 25 >= result.total} onClick={() => setPage(page + 1)}>Next page</button>
    </div>}
  </Panel>;
}

export default function WorkforceHistory({ date, zone, actor, performance = false, worker }: {
  date: string; zone: string; actor: string; performance?: boolean; worker?: string;
}) {
  const [range, setRange] = useState<Range>({ from: date, to: date });
  const [page, setPage] = useState(0);
  const [response, setResponse] = useState<{ key: string; result?: History; error?: string }>();
  const key = new URLSearchParams({ ...range, page: String(page), ...(worker && { worker }) }).toString();

  useEffect(() => {
    const abort = new AbortController();
    void fetch('/api/workforce?' + key, { headers: { 'x-mehmaan-actor': actor }, signal: abort.signal, cache: 'no-store' })
      .then(async reply => {
        const data = await reply.json();
        if (!abort.signal.aborted) setResponse(reply.ok ? { key, result: data } : { key, error: data.error });
      }).catch(() => { if (!abort.signal.aborted) setResponse({ key, error: 'History is unavailable.' }); });
    return () => abort.abort();
  }, [key, actor]);

  const current = response?.key === key ? response : undefined;
  return <div className={`${orders.page} ${styles.analytics}`}>
    {!worker && <header className={orders.overview}>
      <h1>{performance ? 'Performance' : 'Work History'}</h1>
      <p>{performance ? 'Track your service efficiency, daily responsibilities and operational performance.' :
        'Review your service activity, completed actions and operational history.'}</p>
    </header>}
    <DateFilters date={date} range={range} setRange={next => { setRange(next); setPage(0); }} />
    {current?.error && <p className={styles.inline} role="alert">{current.error}</p>}
    {!current && <p className={styles.inline} role="status">{performance ? 'Loading performance…' : 'Loading work history…'}</p>}
    {current?.result && (performance
      ? <Performance result={current.result} zone={zone} range={range} />
      : <ActivityTimeline result={current.result} zone={zone} page={page} setPage={setPage} />)}
  </div>;
}
