'use client';

import Link from 'next/link';
import { useState, useEffect, type CSSProperties } from 'react';
import CanonicalHotelView from '../../CanonicalHotelView';
import type { OperationsReport } from '../../../lib/intelligence/operations';
import { Meter, Num, Pill, Tag, fmt, humanize, when } from '../ui';
import css from './operations.module.css';

const actions = ['acknowledged', 'investigating', 'confirmed', 'false-positive', 'resolved'] as const;
const words = (value: string) => value.replaceAll('-', ' ');
const roomColors: Record<string, string> = { occupied: 'var(--ocean)', available: 'var(--good)', reserved: 'var(--gold)', cleaning: 'var(--copper)', maintenance: 'var(--bad)' };
const roomNotes: Record<string, string> = { occupied: 'Guest in stay', available: 'Ready to assign', reserved: 'Held for arrival',
  cleaning: 'Not assignable until released', maintenance: 'Out of service' };
const workColors = { orders: 'var(--teal)', requests: 'var(--gold)', cleaning: 'var(--copper)' };
type ModelState = { models: { task: string; version: number; available: boolean }[];
  predictions: { id: string; version: number; time: string; item: string;
    output: { prediction: number; baseline: number; target_date: string } }[] };

export default function Operations() {
  const [data, setData] = useState<OperationsReport>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [sku, setSku] = useState('');
  const [shadow, setShadow] = useState<{ prediction?: number; baseline?: number | null; version?: number; id?: string; target_date?: string; fallback?: string }>();
  const [predicting, setPredicting] = useState(false);
  const [observed, setObserved] = useState('');
  const [modelState, setModelState] = useState<ModelState | null>();
  const [category, setCategory] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        if (document.hidden) return;
        const response = await fetch('/api/pal?operations=1', { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error('Sign in to Reception in hotel mode to open hotel operations.');
        const next: OperationsReport = await response.json();
        setData(previous => previous && previous.timestamp > next.timestamp ? previous : next);
        setError('');
      } catch (reason) { if (!controller.signal.aborted) setError((reason as Error).message); }
      finally { if (!controller.signal.aborted) timer = setTimeout(() => void load(), 7000); }
    }
    void load();
    void fetch('/api/core/operations/models', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Unavailable');
      setModelState(await response.json());
    }).catch(() => { if (!controller.signal.aborted) setModelState(null); });
    return () => { controller.abort(); clearTimeout(timer); };
  }, []);
  async function review(id: string, status: typeof actions[number]) {
    setBusy(id);
    setError('');
    try {
      const response = await fetch('/api/pal', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'review-operation', id, status }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setData(body);
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(''); }
  }
  const item = data?.forecast.find(item => item.id === sku) ?? data?.forecast.find(item => item.expected !== null) ?? data?.forecast[0];
  const chartMax = Math.max(1, item?.expected ?? 0, ...(item?.history.map(point => point.allocated) ?? []));
  const counts = ['occupied', 'available', 'reserved', 'cleaning', 'maintenance'];
  const total = data?.rooms.length ?? 0;
  const roomCount = (status: string) => data?.rooms.filter(room => room.status === status).length ?? 0;
  const gaugeMax = item ? Math.max(1, item.usable, (item.expected ?? 0) + (item.reserve ?? 0)) * 1.12 : 1;
  const verdict = !item ? null : item.expected === null ? ['neutral', 'Not enough usable history for an estimate.'] as const :
    item.shortage ? ['bad', `Additional stock required: ${item.shortage} more units are needed to cover the estimated allocations.`] as const :
      item.restock ? ['warn', `Covers the estimated allocations. Restock ${item.restock} units to maintain the ${item.reserve}-unit low-stock reserve.`] as const :
        ['good', 'Sufficient stock for the estimated allocations and the low-stock reserve.'] as const;
  const severityRank = (severity: string) => severity === 'urgent' ? 0 : severity === 'watch' ? 1 : 2;
  const alerts = [...(data?.alerts ?? [])].sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
  const categories = [...new Set(alerts.map(alert => alert.category))];
  const shown = alerts.filter(alert => !category || alert.category === category);
  const workPeak = Math.max(1, ...(data?.workload.map(floor => floor.pending) ?? []));
  const step = chartMax > 20 ? 10 : chartMax > 8 ? 5 : 2;
  const ticks = Array.from({ length: Math.floor(chartMax / step) + 1 }, (_, index) => index * step);
  return <div className={css.workspace}>
    {error && <p role="alert" className={css.alert}>{error}</p>}
    {data ? <>
      <section className={`${css.panel} ${css.readiness}`} aria-label="Room readiness">
        <header><div><h2>Room readiness</h2><p>Current PAL room states · {total} rooms · updated {when(data.timestamp, 'relative')}</p></div>
          <div className={css.occupancy}><strong><Num value={total ? Math.round(roomCount('occupied') / total * 100) : null} suffix="% occupied" /></strong>
            <small>{roomCount('occupied')} of {total} rooms</small></div></header>
        <div className={css.roomStrip} role="img" aria-label={counts.map(status => `${roomCount(status)} ${status}`).join(', ')}>
          {counts.flatMap(status => data.rooms.filter(room => room.status === status)).map((room, index) =>
            <i key={room.room} title={`Room ${room.room} · ${room.status}`} style={{ background: roomColors[room.status] ?? 'var(--muted)', '--d': index } as CSSProperties} />)}
        </div>
        <div className={css.counts} aria-label="Canonical room status counts">{counts.map(status => <div key={status} style={{ '--c': roomColors[status] } as CSSProperties}>
          <span>{status}</span><strong><Num value={roomCount(status)} /></strong><small>{roomNotes[status]}</small>
        </div>)}</div>
        <p className={css.insight}>{roomCount('available')} room{roomCount('available') === 1 ? '' : 's'} can be assigned now.
          {roomCount('cleaning') + roomCount('maintenance') > 0 && ` ${roomCount('cleaning')} in cleaning and ${roomCount('maintenance')} in maintenance are not yet assignable.`}</p>
      </section>
      <section className={css.panel} aria-label="Predictive inventory">
        <header><div><h2>Predictive inventory</h2><p>Next operational day · Recorded PAL inventory allocations</p></div>
          <label className={css.itemPicker}>Item <select value={item?.id ?? ''} disabled={predicting} onChange={event => { setSku(event.target.value); setShadow(undefined); }}>
            {data.forecast.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select></label></header>
        {item && <div className={css.inventory} key={item.id}>
          {verdict && <p className={css.verdict} data-tone={verdict[0]}><b>{item.name}</b> {verdict[1]}</p>}
          <div className={css.kpis}>{([['Usable stock', item.usable, 'units on hand', 'var(--teal)'], ['Estimated allocations', item.expected, 'units next day', 'var(--gold)'],
            ['Shortage', item.shortage, 'units uncovered', item.shortage ? 'var(--bad)' : 'var(--good)'], ['Suggested restock', item.restock, `incl. ${item.reserve}-unit reserve`, 'var(--ocean)']] as const).map(([label, value, note, color]) =>
            <div key={label} style={{ '--c': color } as CSSProperties}><span>{label}</span><strong><Num value={value} /></strong><small>{value === null ? 'Insufficient history' : note}</small></div>)}</div>
          {item.expected !== null && <div className={css.gauge}>
            <Meter value={item.usable} max={gaugeMax} tone={item.shortage ? 'bad' : item.restock ? 'warn' : 'good'}
              label={`${item.usable} usable units against ${item.expected} estimated allocations and a ${item.reserve}-unit reserve`}
              marker={[{ at: item.expected, label: `Estimated allocations ${item.expected}` }, { at: item.expected + item.reserve, label: `Allocations + reserve ${item.expected + item.reserve}` }]} />
            <div className={css.gaugeKey}><span><i data-k="stock" />Usable stock {item.usable}</span><span><i data-k="mark" />Estimated allocations {item.expected}</span>
              <span><i data-k="mark" />Allocations + reserve {fmt(item.expected + item.reserve, 1)}</span></div>
          </div>}
          <p>{item.coverage} of 7 days usable · {item.expected === null ? item.fallback : item.baseline}</p>
          <div className={css.chartFrame}>
            <div className={css.chartHead}><h3>Daily allocations, last seven days</h3>
              <span><Tag kind="historical">Recorded allocations</Tag>{item.expected !== null && <Tag kind="predicted">Next-day estimate · historical mean</Tag>}</span></div>
            <div className={css.chartBody}>
              <div className={css.yAxis} aria-hidden="true">{[...ticks].reverse().map(tick => <span key={tick} style={{ bottom: tick / chartMax * 100 + '%' }}>{tick}</span>)}</div>
              <div className={css.chart} aria-label="Historical recorded allocations and next-day forecast">
                {ticks.map(tick => <hr key={tick} style={{ bottom: tick / chartMax * 100 + '%' }} aria-hidden="true" />)}
                {item.expected !== null && <hr className={css.meanLine} style={{ bottom: item.expected / chartMax * 100 + '%' }} aria-hidden="true" />}
                {item.history.map((point, index) => <div key={point.date} data-state={point.censored ? 'censored' : point.covered ? 'recorded' : 'missing'}>
                  <span>{point.covered ? point.allocated : '—'}</span>
                  <i style={{ height: (point.covered || point.censored ? (point.allocated / chartMax) * 100 : 0) + '%', '--d': index } as CSSProperties} />
                  <small title={point.censored ? 'Stockout-censored' : point.covered ? 'Recorded' : 'Coverage missing'}>{point.date.slice(5)}</small></div>)}
                {item.expected !== null && <div data-forecast="true"><span>{item.expected}</span><i style={{ height: (item.expected / chartMax) * 100 + '%' }} /><small>Forecast</small></div>}
              </div>
            </div>
            <div className={css.chartKey}><span><i data-k="recorded" />Recorded day (units allocated)</span><span><i data-k="censored" />Stockout-censored · excluded</span>
              <span><i data-k="missing" />No coverage</span>{item.expected !== null && <span><i data-k="forecast" />Next-day estimate (mean of usable days)</span>}</div>
          </div>
          <p className={css.source}>{item.fallback} · Source {item.provenance ?? 'PAL recorded allocations'} · The estimate is the {item.baseline}, not the trained demand model.</p>
          <div className={css.actions}>
          <details key={'reconcile:' + item.id}><summary>Record a reconciled allocation day</summary>
            <form className="stay-actions" onSubmit={async event => {
              event.preventDefault();
              setObserved('');
              const fields = new FormData(event.currentTarget);
              try {
                const response = await fetch('/api/pal', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ op: 'observe-allocation-day', day: fields.get('day'), item: item.id, reconciled: true }) });
                const result = await response.json();
                setObserved(response.ok ? `Recorded ${result.allocated} allocated units for ${result.day}.` : result.error);
              } catch { setObserved('The observation request failed.'); }
            }}>
              <label>Completed inventory day <select name="day" defaultValue="" required>
                <option value="" disabled>Choose a day</option>{item.history.filter(point => point.covered).map(point => <option key={point.date}>{point.date}</option>)}
              </select></label>
              <label className={css.confirm}><input type="checkbox" required /> I reconciled this day’s inventory allocations.</label>
              <button type="submit">Record measured outcome</button>
            </form>
            {observed && <p role="status">{observed}</p>}
          </details>
          {['water-bottle', 'chai', 'coffee', 'towel'].includes(item.id) && <details key={item.id}>
            <summary>Compare the demand model in shadow mode</summary>
            <p>Shadow mode records a prediction from the trained demand model next to the historical baseline. It does not change stock or orders.</p>
            <form className="stay-actions" onSubmit={async event => {
              event.preventDefault();
              setPredicting(true);
              setShadow(undefined);
              const fields = new FormData(event.currentTarget);
              try {
                const response = await fetch('/api/pal', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ op: 'shadow-demand', item: item.id, occupancy: Number(fields.get('occupancy')), scenario: fields.get('scenario') }) });
                const report = await response.json();
                setShadow(response.ok ? report : { fallback: report.error });
              } catch { setShadow({ fallback: 'The comparison request failed.' }); }
              finally { setPredicting(false); }
            }}>
              <label>Estimated occupied rooms today <input name="occupancy" type="number" min="3" max="24" required /></label>
              <label>Documented operating conditions <select name="scenario" required defaultValue="">
                <option value="" disabled>Select a scenario</option>{['normal', 'festival', 'shortage', 'congestion', 'mixed'].map(value => <option key={value}>{value}</option>)}
              </select></label>
              <button type="submit" disabled={predicting}>Compare model</button>
            </form>
            {shadow && !shadow.fallback && <div className={css.shadow}>
              <div><small>Demand model v{shadow.version}</small><strong>{shadow.prediction}</strong><span>units · model prediction</span></div>
              <div><small>Historical baseline</small><strong>{Number(shadow.baseline).toFixed(2)}</strong><span>units · observed mean</span></div>
            </div>}
            {shadow && <p role="status">{shadow.fallback ?? `Shadow prediction for ${shadow.target_date}: ${shadow.prediction} units · Baseline ${Number(shadow.baseline).toFixed(2)} · Model v${shadow.version} · Record ${shadow.id}`}</p>}
          </details>}
          </div>
        </div>}
      </section>
      <section className={css.panel} aria-label="Operational alerts"><header><div><h2>Operational alerts</h2>
        <p>Rule-based conditions from current PAL records · urgent first · each needs a staff review</p></div>
        <div className={css.alertTotals}>{(['urgent', 'watch'] as const).map(severity => <span key={severity} data-severity={severity}>
          <b>{alerts.filter(alert => alert.severity === severity).length}</b>{severity}</span>)}
          <span><b>{alerts.filter(alert => !alert.review).length}</b>unreviewed</span></div></header>
        {categories.length > 1 && <div className={css.chips} aria-label="Filter alerts by category">
          <button type="button" aria-pressed={!category} onClick={() => setCategory('')}>All <b>{alerts.length}</b></button>
          {categories.map(name => <button type="button" key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>
            {humanize(name)} <b>{alerts.filter(alert => alert.category === name).length}</b></button>)}</div>}
        {data.alerts.length ? <ul className={css.alerts}>{shown.map(alert => <li key={alert.id} data-severity={alert.severity}>
          <div className={css.alertHead}><span className={css.severity} data-severity={alert.severity}>{alert.severity}</span>
            <small>{humanize(alert.category)}</small>{alert.review && <Pill tone="good">{words(alert.review.status)}</Pill>}</div>
          <strong>{alert.title}</strong><p>{alert.evidence}</p>
          <label>Review <select aria-label={`Review ${alert.title}`} value={alert.review?.status ?? ''} disabled={Boolean(busy)}
            onChange={event => void review(alert.id, event.target.value as typeof actions[number])}>
            <option value="" disabled>Unreviewed</option>{actions.map(action => <option value={action} key={action}>{words(action)}</option>)}
          </select></label>
        </li>)}</ul> : <p className={css.emptyState}>No current conditions meet the alert rules.</p>}
        {data.reviewHistory?.length > 0 && <details><summary>Recent reviews</summary><ul className={css.history}>{data.reviewHistory.map(review =>
          <li key={`${review.id}:${review.at}`}><strong>{review.title} · {words(review.status)}</strong>
            <p>{review.evidence} · {new Date(review.at).toLocaleString()}</p></li>)}</ul></details>}
      </section>
      <div className={css.columns}>
        <section className={css.panel} aria-label="Floor workload"><header><div><h2>Floor workload</h2><p>Open orders, service requests and housekeeping per floor</p></div></header>
          <p className={css.recommend}>{data.recommendation}</p>
          <ul className={css.floors}>{data.workload.map(floor => <li key={floor.floor}>
            <div className={css.floorHead}><strong>{floor.name} · {floor.pending} open</strong><small>{floor.claimed} claimed or handed off</small></div>
            <div className={css.workBar} role="img" aria-label={`${floor.orders} orders, ${floor.requests} service, ${floor.cleaning} housekeeping`}>
              {([['orders', floor.orders], ['requests', floor.requests], ['cleaning', floor.cleaning]] as const).map(([kind, value], index) => value > 0 &&
                <i key={kind} title={`${value} ${kind === 'requests' ? 'service requests' : kind === 'cleaning' ? 'housekeeping tasks' : 'orders'}`}
                  style={{ width: value / workPeak * 100 + '%', background: workColors[kind], '--d': index } as CSSProperties} />)}
            </div>
            <Meter value={floor.claimed} max={Math.max(1, floor.pending)} tone="info" label={`${floor.claimed} of ${floor.pending} claimed`} />
            <p>{floor.occupied} occupied · {floor.orders} orders · {floor.requests} service · {floor.cleaning} housekeeping · {floor.maintenance} maintenance rooms</p></li>)}</ul>
          <div className={css.chartKey}><span><i style={{ background: workColors.orders }} />Orders</span><span><i style={{ background: workColors.requests }} />Service</span>
            <span><i style={{ background: workColors.cleaning }} />Housekeeping</span><span><i style={{ background: 'var(--ocean)' }} />Claimed share</span></div>
        </section>
        <section className={css.panel} aria-label="Housekeeping queue"><header><div><h2>Housekeeping queue</h2>
          <p>{data.tasks.filter(task => task.status === 'ready').length} rooms released after inspection.</p></div>
          <Pill tone={data.tasks.some(task => task.status !== 'ready') ? 'warn' : 'good'}>{data.tasks.filter(task => task.status !== 'ready').length} open</Pill></header>
          {data.tasks.some(task => task.status !== 'ready') ? <ul className={css.queue}>{data.tasks.filter(task => task.status !== 'ready').map(task =>
            <li key={task.id} data-status={task.status}><b>Room {task.room}</b><span>{task.status === 'cleaned' ? 'Ready for inspection' : task.status}</span></li>)}</ul> :
            <p className={css.emptyState}>No open tasks.</p>}
          <Link href="/login?tab=rooms" className={css.link}>Open Reception rooms →</Link>
        </section>
      </div>
      <section className={css.panel} aria-label="Operational model availability"><header><div><h2>Model availability</h2>
        <p>Registry state for the operational model families · shown exactly as reported</p></div></header>
        {modelState === null ? <p className={css.emptyState}>The model service is unavailable. PAL inventory estimates remain available.</p> : modelState ?
          <ul className={css.models}>{['demand', 'anomaly'].map(task => {
            const model = modelState.models.find(row => row.task === task);
            return <li key={task} data-ok={model?.available || undefined}><span>{humanize(task)}</span>
              <strong>{model ? 'v' + model.version : '—'}</strong>
              <Pill tone={!model ? 'neutral' : model.available ? 'good' : 'bad'}>{model ? model.available ? 'Artifact verified' : 'Artifact unavailable or incompatible' : 'No active model'}</Pill>
              <small>{task} · {model ? `v${model.version} · ${model.available ? 'Artifact verified' : 'Artifact unavailable or incompatible'}` : 'No active model in this hotel scope'}</small></li>;
          })}</ul> : <p className={css.emptyState}>Checking the model registry…</p>}
        <h3 className={css.subhead}>Recent shadow predictions <Tag kind="predicted" /></h3>
        {modelState?.predictions.length ? <div className={css.tableWrap}><table className={css.table}>
          <thead><tr><th>Item</th><th>Prediction</th><th>Baseline</th><th>Model</th><th>Recorded</th><th>Outcome evidence</th></tr></thead>
          <tbody>{modelState.predictions.map(run => {
            const day = data.forecast.find(item => item.id === run.item)?.history.find(day => day.date === run.output.target_date);
            return <tr key={run.id}><td>{run.item}</td><td><b>{run.output.prediction}</b> units</td><td>{Number(run.output.baseline).toFixed(1)}</td>
              <td>v{run.version}</td><td>{new Date(run.time).toLocaleString()}</td>
              <td>{day?.covered ? `${day.allocated} recorded allocations · Absolute error ${Math.abs(run.output.prediction - day.allocated).toFixed(2)} units` :
                'Awaiting a complete, uncensored observation in the retained forecast window.'}</td></tr>;
          })}</tbody></table></div> : <p className={css.emptyState}>No shadow predictions loaded.</p>}
      </section>
      <section className={css.panel} aria-label="Canonical hotel operations"><header><div><h2>Room readiness map</h2>
        <p>Select a floor or room to see its open housekeeping, orders and service requests.</p></div></header>
        <div className={css.chartKey}>{counts.map(status => <span key={status}><i style={{ background: roomColors[status] }} />{humanize(status)}</span>)}</div>
        <CanonicalHotelView status={Object.fromEntries(data.rooms.map(room => [room.room, room.status]))}
          details={Object.fromEntries(data.rooms.map(room => [room.room,
            [...data.tasks.filter(task => task.room === room.room && task.status !== 'ready').map(task => `Housekeeping · ${task.status}`),
              `${data.roomWork[room.room].orders} open orders`, `${data.roomWork[room.room].requests} open service requests`]]))} />
      </section>
    </> : !error && <p role="status" className={css.emptyState}>Loading hotel operations…</p>}
  </div>;
}
