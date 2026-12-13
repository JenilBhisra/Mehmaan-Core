'use client';

import { useEffect, useState } from 'react';
import type { OperationsReport } from '../../lib/intelligence/operations';
import type { Health, Summary } from './contracts';
import type { Lab } from './training/contracts';
import { readCore } from './useActivity';
import { Pill, statusTone } from './ui';
import css from './core.module.css';

type Source = [name: string, status: string, evidence: string];
type Memory = { memories: { updated_at: string }[] };
const recorded = (value: string | number | null | undefined) => value ? new Date(value).toLocaleString() : 'No timestamp';

async function inspectSources(hotel: boolean, signal: AbortSignal): Promise<Source[]> {
  const [summary, lab, memory, runs, operations] = await Promise.allSettled([
    readCore<Summary>('summary', signal), readCore<Lab>('lab', signal), readCore<Memory>('memory', signal),
    readCore<{ runs: { created_at: string }[] }>('simulations', signal),
    hotel ? fetch('/api/pal?operations=1', { signal, cache: 'no-store' }).then(async response => {
      if (!response.ok) throw Error('PAL operations unavailable');
      return await response.json() as OperationsReport;
    }) : Promise.resolve(null),
  ]);
  const sources: Source[] = [];
  if (operations.status === 'fulfilled' && operations.value) {
    const data = operations.value;
    const covered = data.forecast.filter(item => item.coverage >= 3).length;
    sources.push(['PAL operations', 'Connected', '/api/pal?operations=1 · ' + recorded(data.timestamp)],
      ['Inventory observations', covered ? 'Available' : 'Awaiting history', `${covered} SKUs with at least 3 usable days · PAL movements`]);
  } else {
    sources.push(['PAL operations', hotel ? 'Unavailable' : 'Hotel scope required', '/api/pal?operations=1'],
      ['Inventory observations', 'Unavailable', 'PAL operations report required']);
  }
  if (lab.status === 'fulfilled') {
    const { jobs, models } = lab.value;
    const active = models.filter(row => row.status === 'active');
    const verified = active.filter(row => row.artifact_ready).length;
    const pending = jobs.some(row => row.status === 'queued' || row.status === 'running');
    sources.push(['Model registry', active.length ? 'Available' : 'Awaiting activation', `${active.length} active versions · brain_models`],
      ['Artifacts', !active.length ? 'Awaiting activation' : verified === active.length ? 'Verified' : 'Unavailable', `${verified}/${active.length} active artifacts passed loading and integrity checks`],
      ['Learning worker', pending ? 'Jobs pending or running' : jobs.length ? 'Idle or awaiting work' : 'No observed jobs',
        jobs.length ? `Latest job · ${jobs[0].status} · ${recorded(jobs[0].updated_at)}` : 'training_jobs has no scoped records']);
  } else {
    sources.push(['Model registry', 'Unavailable', '/api/core/lab'], ['Artifacts', 'Unknown', 'Registry unavailable'],
      ['Learning worker', 'Unknown', 'Job history unavailable']);
  }
  if (memory.status === 'fulfilled' && summary.status === 'fulfilled') {
    const stay = summary.value.activeStayMemory?.records ?? 0;
    const teaching = memory.value.memories.length;
    sources.push(['Memory records', stay || teaching ? 'Available' : 'Awaiting observations', `${stay} active stay records · ${teaching} teaching records`]);
  } else sources.push(['Memory records', 'Unavailable', '/api/core/memory and /api/core/summary']);
  if (runs.status === 'fulfilled') {
    const saved = runs.value.runs.length;
    sources.push(['Digital Twin results', saved ? 'Available' : 'Awaiting runs', `${saved} saved runs returned · brain_simulation_runs`]);
  } else sources.push(['Digital Twin results', 'Unavailable', '/api/core/simulations']);
  sources.push(['ROS 2 telemetry', 'Unavailable in CORE profile', 'Digital Twin comparisons use simulated operational events']);
  return sources;
}

export default function SourceMonitor({ health, offline, hotel }: { health: Health | null; offline: boolean; hotel: boolean }) {
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      const result = await inspectSources(hotel, abort.signal);
      if (abort.signal.aborted) return;
      setSources(result);
      timer = setTimeout(() => void refresh(), 20000);
    }
    void refresh();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [open, hotel]);
  const rows: Source[] = [
    ['CORE API', offline ? 'Disconnected' : health?.service ?? 'Checking', '/api/core/health · ' + recorded(health?.checkedAt)],
    ['PostgreSQL', offline ? 'Unknown' : health?.database ?? 'Checking', health?.scope === 'judge' ? 'Isolated loopback PostgreSQL' : 'Scoped CORE database query'],
    ['Experience collector', offline ? 'Unknown' : health?.worker ?? 'Checking', 'Last heartbeat · ' + recorded(health?.lastHeartbeat)],
    ...sources,
  ];
  const healthy = rows.filter(([, status]) => statusTone(status) === 'good').length;
  return <details className={css.sourceMonitor} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><span>Data source monitor</span>
      <small>{open ? `${healthy} of ${rows.length} sources reporting healthy` : 'CORE API, PostgreSQL, collector, registry, artifacts, memory and scenarios'}</small></summary>
    {open && <dl className={css.sources}>{rows.map(([name, status, evidence]) => <div key={name}>
      <dt>{name} <Pill tone={statusTone(status)}>{status}</Pill></dt><dd>{evidence}</dd>
    </div>)}</dl>}
  </details>;
}
