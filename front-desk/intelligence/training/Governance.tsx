'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ModelReport from './ModelReport';
import { useLab } from './useLab';
import { modelNames } from './contracts';
import { Pill, Ring, Tag, humanize, statusTone, when } from '../ui';
import css from './training.module.css';

type Report = {
  settings: { enabled: boolean; decision: { reason?: string; checked_at?: string } } | null;
  eligibility: { accepted: number; rejected: number; minimum_per_label: number; ready: boolean; basis: string;
    exclusions: Record<string, number | boolean>; excluded_families: Record<string, string>;
    experience_counts: { source: string; validation_status: string; samples: number }[] };
  audit: { action: string; model_id?: string; model_version?: number; reason: string; occurred_at: string; resource_ref?: string }[];
  cleanup: { event_id: string; retry_count: number; committed_at: string }[];
  monitoring: { predictions: number; labeled: number; mae: number | null; wape: number | null; latency_ms: number | null;
    window_days: number; drift: { current: number; reference: number; item_mix_distance: number | null; minimum_per_window: number } };
  scheduler_scope: string;
};

export default function Governance({ judge = false }: { judge?: boolean }) {
  const { data, error: labError, refresh } = useLab();
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [backtest, setBacktest] = useState<{ count: number; mae: number; baselineMae: number }>();
  useEffect(() => {
    if (!judge) return;
    const controller = new AbortController();
    void fetch('/api/core/rehearsal', { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (response.ok) setBacktest((await response.json()).backtest);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [judge]);
  const read = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/core/governance', { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Governance service is unavailable.');
      setReport(await response.json());
      setError('');
    } catch (failure) { if (!signal?.aborted) setError((failure as Error).message); }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const start = setTimeout(() => void read(controller.signal), 0);
    const timer = setInterval(() => { if (!document.hidden) void read(controller.signal); }, 10000);
    return () => { controller.abort(); clearTimeout(start); clearInterval(timer); };
  }, [read]);
  async function execute(path: string, body: object) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/core/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'The governance action could not be applied.');
      setNotice('Governance action recorded.');
      await Promise.all([read(), refresh()]);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  const backtestTop = backtest ? Math.max(backtest.mae, backtest.baselineMae, .001) : 1;
  const metric = (label: string, value: string | null, note: string, empty: string) => <div className={css.tile} data-empty={value === null || undefined}>
    <small>{label}</small><strong>{value ?? 'No observations'}</strong><span>{value === null ? empty : note}</span></div>;
  return <div className={css.lab}>
    {(error || labError) && <p role="alert" className={css.error}>{error || labError}</p>}
    {notice && <p role="status" className={css.notice}>{notice}</p>}
    <div className={css.grid}>
      <section className={css.card} aria-label="Learning eligibility"><div className={css.title}><h2>Learning eligibility</h2>
        {report && <Pill tone={report.eligibility.ready ? 'good' : 'warn'}>{report.eligibility.ready ? 'Threshold met' : 'Insufficient evidence'}</Pill>}</div>
        {report ? <><p>{report.eligibility.basis}.</p>
          <div className={css.twoMeters}>{([['Accepted', report.eligibility.accepted, 'good'], ['Rejected', report.eligibility.rejected, 'bad']] as const).map(([label, value, tone]) =>
            <div key={label}><Ring value={Math.min(value, report.eligibility.minimum_per_label)} max={report.eligibility.minimum_per_label} size={64}
              tone={value >= report.eligibility.minimum_per_label ? 'good' : tone === 'good' ? 'teal' : 'warn'}
              label={`${label}: ${value} of ${report.eligibility.minimum_per_label} required`}>{value}</Ring>
              <span><b>{label}</b><small>{value} of {report.eligibility.minimum_per_label} required per label</small></span></div>)}</div>
          <p>{report.eligibility.accepted} accepted, {report.eligibility.rejected} rejected.
          Minimum {report.eligibility.minimum_per_label} per label. {report.eligibility.ready ? 'Threshold met.' : 'Insufficient evidence.'}</p>
          <p className={css.schedule} data-enabled={Boolean(report.settings?.enabled)}><b>Automatic training · {report.settings?.enabled ? 'enabled' : 'paused'}</b>
            {report.settings?.decision.reason ?? (report.settings?.enabled ? 'Waiting for scheduler.' : 'Automatic training is paused.')}
            {report.settings?.decision.checked_at && <small> · checked {when(report.settings.decision.checked_at, 'relative')}</small>}</p>
          <p className={css.note}>Meeting the evidence threshold does not start training by itself. The scheduler decision above also applies.</p>
          {report.scheduler_scope === 'demo' && <button disabled={busy} onClick={() =>
            void execute('governance', { action: report.settings?.enabled ? 'pause' : 'resume' })}>
            {report.settings?.enabled ? 'Pause automatic training' : 'Resume automatic training'}
          </button>}
          <details><summary>Evidence and eligibility policy</summary>
            <ul className={css.rows}>{report.eligibility.experience_counts.map(row => <li key={row.source + row.validation_status}>{row.source} · {row.validation_status} · {row.samples}</li>)}</ul>
            <ul className={css.rows}>{Object.entries(report.eligibility.exclusions).map(([key, value]) => <li key={key}>{key.replaceAll('_', ' ')} · {String(value)}</li>)}</ul>
            <ul className={css.rows}>{Object.entries(report.eligibility.excluded_families).map(([key, value]) => <li key={key}>{key} · {value}</li>)}</ul>
          </details></> : <p className={css.emptyState}>Loading eligibility…</p>}
      </section>
      <section className={css.card} aria-label="Model monitoring"><div className={css.title}><h2>Operational monitoring</h2>
        {report && <Tag kind="predicted">{report.monitoring.window_days}-day window</Tag>}</div>
        {report && <>
          <div className={css.coverage}><Ring value={report.monitoring.labeled} max={Math.max(1, report.monitoring.predictions)} size={84} tone="teal"
            label={`${report.monitoring.labeled} of ${report.monitoring.predictions} predictions linked to outcomes`}>
            {report.monitoring.predictions ? Math.round(report.monitoring.labeled / report.monitoring.predictions * 100) + '%' : '—'}</Ring>
            <p>{report.monitoring.labeled} of {report.monitoring.predictions} shadow predictions linked to outcomes in {report.monitoring.window_days} days.</p></div>
          <div className={css.tiles}>
            {metric('Forecast error', report.monitoring.mae === null ? null : Number(report.monitoring.mae).toFixed(2) + ' units', 'Allocation MAE · lower is better', 'No labeled forecast error available.')}
            {metric('Inference latency', report.monitoring.latency_ms === null ? null : Number(report.monitoring.latency_ms).toFixed(1) + ' ms', 'Mean inference time', 'No inference latency available.')}
            {metric('SKU mix drift', report.monitoring.drift.item_mix_distance === null ? null : report.monitoring.drift.item_mix_distance.toFixed(3),
              'Total variation distance · 0 means identical mix', `Needs ${report.monitoring.drift.minimum_per_window} predictions in each 15-day window.`)}
          </div>
          <p>{report.monitoring.mae === null ? 'No labeled forecast error available.' : `Allocation MAE ${Number(report.monitoring.mae).toFixed(2)} units.`}
            {' '}{report.monitoring.latency_ms === null ? 'No inference latency available.' : `Mean inference ${Number(report.monitoring.latency_ms).toFixed(1)} ms.`}</p>
          <p>SKU mix · {report.monitoring.drift.current} current and {report.monitoring.drift.reference} reference predictions.
            {report.monitoring.drift.item_mix_distance === null ? ` At least ${report.monitoring.drift.minimum_per_window} in each 15-day window are needed.` :
              ` Total variation distance ${report.monitoring.drift.item_mix_distance.toFixed(3)}.`}</p></>}
        {!report && <p className={css.emptyState}>Loading monitoring…</p>}
        {backtest && <details className={css.backtest}><summary><span>Synthetic historical backtest</span><small>Demand model versus seven-day mean · lower error wins</small></summary>
          <div className={css.duel} role="img" aria-label={`Model MAE ${backtest.mae.toFixed(2)} units versus seven-day mean MAE ${backtest.baselineMae.toFixed(2)} units. Lower is better.`}>
            {([['Demand model', backtest.mae, 'var(--teal)'], ['Seven-day mean baseline', backtest.baselineMae, '#a9a698']] as const).map(([label, value, color]) =>
              <div key={label} data-winner={value === Math.min(backtest.mae, backtest.baselineMae) || undefined}><span>{label}</span>
                <div><i style={{ width: value / backtestTop * 100 + '%', background: color }} /></div><strong>{value.toFixed(2)} <small>units MAE</small></strong></div>)}
            <p className={css.axisNote}>Mean absolute error per SKU-day · zero-based scale · ↓ lower is better</p>
          </div>
          <p className={css.verdict} data-good={backtest.mae < backtest.baselineMae}>{backtest.mae < backtest.baselineMae ?
            `The demand model had ${(backtest.baselineMae - backtest.mae).toFixed(2)} units lower error than the baseline on this replay.` :
            backtest.mae > backtest.baselineMae ? `The seven-day mean baseline had ${(backtest.mae - backtest.baselineMae).toFixed(2)} units lower error than the model on this replay.` :
              'Model and baseline had the same error on this replay.'}</p>
          <p>{backtest.count} replayed SKU-days · Model MAE {backtest.mae.toFixed(2)} units · Seven-day allocation mean MAE {backtest.baselineMae.toFixed(2)} units.</p>
          <p>Saved judge rehearsal · Demand sandbox inference compared with earlier synthetic allocation records.</p></details>}
      </section>
    </div>
    <section className={css.card} aria-label="Model decisions"><div className={css.title}><div><h2>Model decisions</h2>
      <p>Approval and activation change which model serves predictions. Rejection and rollback are recorded in the governance audit.</p></div>
      <Link href="/core/evolution" className={css.link}>Inspect model lineage →</Link></div>
      <label className={css.reason}>Rejection reason <input value={reason} maxLength={240} placeholder="Required for rejection (at least 3 characters)" onChange={event => setReason(event.target.value)} /></label>
      <div className={css.decisions}>{data?.models.map(model => <details key={model.model_id} className={css.version} data-status={model.status}>
        <summary><b>{modelNames[model.model_task]} v{model.version}</b> <Pill tone={statusTone(model.status)}>{model.status}</Pill>
          {model.artifact_ready !== undefined && <Pill tone={model.artifact_ready ? 'good' : 'bad'}>{model.artifact_ready ? 'Artifact verified' : 'Artifact unavailable'}</Pill>}</summary>
        <ModelReport report={model.evaluation_metrics} />
        <div className={css.controls}>
          {model.status === 'candidate' && model.evaluation_metrics.passed && <button className={css.primary} disabled={busy}
            onClick={() => void execute('lab/models', { model_id: model.model_id, version: model.version, action: 'approve' })}>Approve</button>}
          {['candidate', 'approved'].includes(model.status) && <button className={css.danger} disabled={busy || reason.trim().length < 3}
            onClick={() => void execute('lab/models', { model_id: model.model_id, version: model.version, action: 'reject', reason: reason.trim() })}>Reject</button>}
          {model.status === 'approved' && <button className={css.primary} disabled={busy}
            onClick={() => void execute('lab/models', { model_id: model.model_id, version: model.version, action: 'activate' })}>Activate</button>}
          {model.status === 'active' && model.previous_model_id && <button className={css.danger} disabled={busy}
            onClick={() => void execute('lab/models', { model_id: model.model_id, version: model.version, action: 'rollback' })}>Roll back</button>}
          <button disabled={busy} onClick={() => void execute('lab/jobs', { key: crypto.randomUUID(), kind: 'evaluation',
            model_id: model.model_id, version: model.version })}>Queue validation evaluation</button>
        </div>
      </details>)}</div>
      {!data?.models.length && <p className={css.emptyState}>No model versions recorded in this scope.</p>}
    </section>
    <div className={css.grid}>
      <section className={css.card} aria-label="Failed memory cleanup"><div className={css.title}><h2>Failed memory cleanup</h2>
        <Pill tone={report?.cleanup.length ? 'bad' : 'good'}>{report?.cleanup.length ?? 0} terminal</Pill></div>
        {report?.cleanup.length ? report.cleanup.map(job => <div key={job.event_id} className={css.failure}><p>{job.retry_count} attempts · {job.event_id}</p>
          <button disabled={busy} onClick={() => void execute('governance', { action: 'recover_cleanup', event_id: job.event_id })}>Requeue cleanup</button></div>) :
          <p className={css.emptyState}>No terminal cleanup failures in this scope.</p>}
      </section>
      <section className={css.card} aria-label="Training failures"><div className={css.title}><h2>Training failures</h2>
        <Pill tone={data?.jobs.some(job => job.status === 'failed') ? 'bad' : 'good'}>{data?.jobs.filter(job => job.status === 'failed').length ?? 0} failed</Pill></div>
        {data?.jobs.some(job => job.status === 'failed') ? data.jobs.filter(job => job.status === 'failed').map(job =>
          <p key={job.job_id} className={css.failure}>{job.kind} · {job.result.reason ?? job.stage} · {job.attempts} attempts</p>) : <p className={css.emptyState}>No recent failed jobs.</p>}
      </section>
    </div>
    <section className={css.card} aria-label="Governance audit"><div className={css.title}><div><h2>Governance audit</h2><p>Recorded model and learning decisions, newest first.</p></div></div>
      {report?.audit.length ? <ol className={css.audit}>{report.audit.map((row, index) => <li key={row.occurred_at + index} data-action={row.action}>
        <time dateTime={row.occurred_at}>{new Date(row.occurred_at).toLocaleString()}</time>
        <span><b>{humanize(row.action)}</b> · {row.model_version ? `v${row.model_version}` : row.resource_ref} · {row.reason}</span>
      </li>)}</ol> : <p className={css.emptyState}>No governance decisions recorded.</p>}
    </section>
  </div>;
}
