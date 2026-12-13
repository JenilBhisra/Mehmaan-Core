'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { readCore } from './useActivity';
import css from './core.module.css';

type Run = { startedAt?: string; verifiedAt?: string; days?: number; activeStays?: number; completedStays?: number;
  housekeepingQueue?: number; scenarios?: number; orders?: number; requests?: number; trace?: string };

export default function JudgeRehearsal() {
  const [open, setOpen] = useState(false);
  const [run, setRun] = useState<Run>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const result = await readCore<Run>('rehearsal', controller.signal);
        if (controller.signal.aborted) return;
        setRun(result);
        setFailed(false);
      } catch { if (!controller.signal.aborted) setFailed(true); }
      finally { if (!controller.signal.aborted) timer = setTimeout(() => void refresh(), 6000); }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [open]);
  const counts = run && [
    ['Simulated business days', run.days], ['Active stays', run.activeStays], ['Cleaned and released stays', run.completedStays],
    ['Housekeeping tasks left open', run.housekeepingQueue], ['Saved scenario comparisons', run.scenarios],
    ['Orders at verification', run.orders], ['Service requests at verification', run.requests],
  ] as const;
  return <details className={css.sourceMonitor} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><span>Judge rehearsal</span><small>Preparation record and checkpoint counts</small></summary>
    <p>{failed ? 'The preparation record is unavailable.' : !run ? 'Loading preparation record…' :
      run.verifiedAt ? `Verified ${new Date(run.verifiedAt).toLocaleString()}` : run.startedAt ?
        `Preparation started ${new Date(run.startedAt).toLocaleString()}. The counts below reflect the last saved checkpoint.` :
        'Run npm run judge:prepare in a second terminal to prepare this hotel.'}</p>
    {counts && <dl className={css.facts}>{counts.filter(([, value]) => value !== undefined).map(([name, value]) =>
      <div key={name}><dt>{name}</dt><dd>{typeof value === 'number' ? value.toLocaleString('en-IN') : value}</dd></div>)}</dl>}
    {run?.trace && <p>Verified PAL correlation <code>{run.trace}</code></p>}
    <p><Link href="/core">Open recorded activity</Link> · <Link href="/core/digital-twin">Open saved comparisons or run a new scenario</Link></p>
  </details>;
}
