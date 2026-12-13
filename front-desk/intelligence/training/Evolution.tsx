'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import { modelNames, modelTasks, type ModelTask } from './contracts';
import ModelReport from './ModelReport';
import { useLab } from './useLab';
import { Pill, statusTone, when } from '../ui';
import css from './training.module.css';
const Lineage = dynamic(() => import('./Lineage'), { ssr: false });

const metricNames: Record<string, string> = { macro_f1: 'macro F1', average_precision: 'average precision', mae: 'MAE', f1: 'F1' };
const lowerIsBetter = (metric: string) => /mae|wape|error/u.test(metric);

export default function Evolution() {
  const { data, error } = useLab();
  const [filter, setFilter] = useState<ModelTask | 'all'>('all');
  const [after, setAfter] = useState('');
  const [selection, select] = useState<string>();
  const nodes = useMemo(() => (data?.models ?? []).filter(model => (filter === 'all' || filter === model.model_task) &&
    (!after || model.created_at.slice(0, 10) >= after)), [data?.models, filter, after]);
  const model = nodes.find(row => row.model_id === selection);
  const dataset = data?.datasets.find(row => row.dataset_id === model?.dataset_id);
  const families = modelTasks.filter(task => filter === 'all' || task === filter);
  return <div className={css.lab}>
    {error && <p role="alert" className={css.error}>{error}</p>}
    <div className={css.filterBar}>
      <div className={css.familyTabs} aria-label="Filter model families">
        {(['all', ...modelTasks] as const).map(task => <button key={task} aria-pressed={filter === task}
          onClick={() => setFilter(task)}>{task === 'all' ? 'All families' : modelNames[task]}</button>)}
      </div>
      <label>Versions created on or after <input type="date" value={after} onChange={event => setAfter(event.target.value)} /></label>
    </div>
    {data && <section className={css.card} aria-label="Version history">
      <div className={css.title}><div><h2>Version history</h2><p>Each row is a model family, oldest version on the left. A connector appears only where the registry records a predecessor.</p></div></div>
      <div className={css.ladder}>{families.map(task => {
        const versions = nodes.filter(row => row.model_task === task).sort((a, b) => a.version - b.version);
        return <div key={task} className={css.rung}>
          <h3>{modelNames[task]}<small>{versions.length} version{versions.length === 1 ? '' : 's'}</small></h3>
          <ol>{versions.length ? versions.map((row, index) => {
            const linked = index > 0 && row.previous_model_id === versions[index - 1].model_id;
            const parent = row.previous_model_id && versions.find(other => other.model_id === row.previous_model_id);
            return <li key={row.model_id} data-linked={linked || undefined} style={{ '--d': index } as CSSProperties}>
              <button aria-pressed={selection === row.model_id} data-status={row.status} onClick={() => select(row.model_id)}>
                <b>v{row.version}</b><Pill tone={statusTone(row.status)}>{row.status}</Pill>
                <span>{metricNames[row.evaluation_metrics.metric] ?? row.evaluation_metrics.metric} {row.evaluation_metrics.candidate.toFixed(3)}</span>
                <small>{row.artifact_ready === false ? 'Artifact unavailable' : row.algorithm} · {when(row.created_at, 'relative')}</small>
                {parent && !linked && <small>Predecessor v{parent.version}</small>}
              </button></li>;
          }) : <li className={css.none}>No versions match these filters</li>}</ol>
        </div>;
      })}</div>
    </section>}
    {data && <Lineage models={nodes} selected={selection} select={select} />}
    {model && <section className={`${css.card} ${css.evidence}`} key={model.model_id} aria-label="Lineage evidence">
      <div className={css.title}><h2>{modelNames[model.model_task]} v{model.version}</h2><Pill tone={statusTone(model.status)}>{model.status}</Pill></div>
      <dl className={css.kv}>
        <div><dt>Training run</dt><dd><code>{model.training_run_id}</code></dd></div>
        <div><dt>Dataset</dt><dd><code>{model.dataset_id}</code></dd></div>
        {dataset?.parent_dataset_id && <div><dt>Parent snapshot</dt><dd><code>{dataset.parent_dataset_id}</code></dd></div>}
        {model.previous_model_id && <div><dt>Previous active version</dt><dd><code>{model.previous_model_id}</code></dd></div>}
      </dl>
      <ModelReport report={model.evaluation_metrics} />
    </section>}
    {!data && <p role="status" className={css.emptyState}>Loading model registry…</p>}
    {data && <div className={css.grid}>{families.map(task => {
      const versions = data.models.filter(model => model.model_task === task).sort((a, b) => b.version - a.version);
      const active = versions.find(model => model.status === 'active');
      const reference = active ?? versions[0];
      const manifest = data.datasets.find(dataset => dataset.dataset_id === reference?.dataset_id);
      const comparable = reference && manifest ? versions.filter(model =>
        model.evaluation_metrics.metric === reference.evaluation_metrics.metric &&
        model.evaluation_metrics.samples === reference.evaluation_metrics.samples &&
        data.datasets.some(dataset => dataset.dataset_id === model.dataset_id && dataset.checksum === manifest.checksum)) : [];
      const metric = reference?.evaluation_metrics.metric ?? '';
      const top = Math.max(.001, ...versions.map(row => Math.max(row.evaluation_metrics.candidate, row.evaluation_metrics.baseline)));
      return <section className={css.card} key={task}>
        <div className={css.title}><h2>{modelNames[task]}</h2><span className={css.state} data-status={active?.status}>
          {active ? 'Active v' + active.version : 'No active version'}</span></div>
        {!versions.length && <p>Train this family in the Training Laboratory to see its first evaluation.</p>}
        {versions.length > 0 && <div className={css.versionChart} role="img"
          aria-label={`${modelNames[task]} ${metricNames[metric] ?? metric} by version`}>
          <p>{metricNames[metric] ?? metric} · {lowerIsBetter(metric) ? 'lower is better' : 'higher is better'} · each version on its own evaluation split</p>
          {[...versions].reverse().map(row => <div key={row.model_id}>
            <span>v{row.version}</span>
            <div><i style={{ width: row.evaluation_metrics.candidate / top * 100 + '%' }} data-status={row.status} />
              <b style={{ left: row.evaluation_metrics.baseline / top * 100 + '%' }} title={'Baseline ' + row.evaluation_metrics.baseline.toFixed(3)} /></div>
            <strong>{row.evaluation_metrics.candidate.toFixed(3)}</strong>
            <small>{row.evaluation_metrics.split} · n={row.evaluation_metrics.samples.toLocaleString()} · baseline {row.evaluation_metrics.baseline.toFixed(3)}</small>
          </div>)}
          {versions.length > 1 && comparable.length < versions.length && <p className={css.caution}>Versions were evaluated on different splits or snapshots, so these scores are not a direct ranking.</p>}
        </div>}
        {comparable.length > 1 && <details><summary>Compare versions on the same held-out snapshot</summary>
          {comparable.map(model => <p key={model.model_id}>v{model.version} · {model.evaluation_metrics.candidate.toFixed(3)}
            {' · '}{model.hyperparameters.fit_seconds}s fit · {model.status}</p>)}
        </details>}
        {versions.map(model => <details className={css.version} key={model.model_id} open={model === versions[0] || undefined}>
          <summary>v{model.version} · {model.algorithm} · {model.status}</summary>
          <ModelReport report={model.evaluation_metrics} />
          <dl><dt>Fit duration</dt><dd>{model.hyperparameters.fit_seconds}s</dd>
            <dt>Artifact size</dt><dd>{model.dependency_metadata.bytes.toLocaleString()} bytes</dd>
            <dt>Recorded mean inference</dt><dd>{model.average_latency === null ? 'No recorded calls' : Number(model.average_latency).toFixed(2) + ' ms'}</dd>
            <dt>Dataset</dt><dd><code>{model.dataset_id}</code></dd>
            <dt>Artifact SHA-256</dt><dd><code>{model.artifact_checksum}</code></dd></dl>
          {model.history.length > 0 && <details><summary>Evaluation history</summary>
            {model.history.map(row => <article key={row.evaluated_at}>
              <p><time dateTime={row.evaluated_at}>{new Date(row.evaluated_at).toLocaleString()}</time></p>
              <ModelReport report={row.results} />
            </article>)}
          </details>}
        </details>)}
      </section>;
    })}</div>}
  </div>;
}
