'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { demoInputs, modelNames, modelTasks, scenarioNames, type ModelTask } from './contracts';
import ModelReport from './ModelReport';
import { useLab } from './useLab';
import { Num, Pill, Stack, Tag, humanize, statusTone, when } from '../ui';
import css from './training.module.css';
import { capacity, rooms as canonicalRooms } from '../../../lib/hotel/layout';
import CanonicalHotelView from '../../CanonicalHotelView';

const HotelScene = dynamic(() => import('./HotelScene'), { ssr: false });
const splitColors: Record<string, string> = { train: 'var(--teal)', validation: 'var(--gold)', test: 'var(--ocean)' };
const resultLabels: Record<string, string> = { prediction: 'Prediction', task: 'Model family', version: 'Model version', source: 'Source',
  fallback: 'Baseline used', uncalibrated_score: 'Uncalibrated score', latency_ms: 'Inference latency', model_id: 'Model ID', id: 'Prediction record', schema: 'Feature schema' };
function Result({ value }: { value: Record<string, unknown> }) {
  const entries = Object.entries(value).filter(([, item]) => item === null || typeof item !== 'object');
  const nested = Object.entries(value).filter(([, item]) => item !== null && typeof item === 'object');
  const show = (key: string, item: unknown) => item === null || item === undefined ? 'Not supplied' :
    key === 'latency_ms' ? Number(item).toFixed(2) + ' ms' : key === 'task' ? modelNames[item as ModelTask] ?? String(item) :
      key === 'version' ? 'v' + item : key === 'uncalibrated_score' && typeof item === 'number' ? item.toFixed(3) : String(item);
  return <div className={css.result}>
    {'prediction' in value && <div className={css.resultHero}><small>Prediction</small><strong>{typeof value.prediction === 'object' ?
      JSON.stringify(value.prediction) : String(value.prediction)}</strong>
      <span>{'version' in value ? <Tag kind="predicted">Model v{String(value.version)}</Tag> : <Tag kind="unavailable">Baseline response</Tag>}</span></div>}
    <dl className={css.kv}>{entries.filter(([key]) => key !== 'prediction').map(([key, item]) => <div key={key}>
      <dt>{resultLabels[key] ?? humanize(key)}</dt><dd>{show(key, item)}</dd></div>)}
      {nested.filter(([key]) => key !== 'prediction').map(([key, item]) => <div key={key}><dt>{humanize(key)}</dt><dd><code>{JSON.stringify(item)}</code></dd></div>)}</dl>
  </div>;
}
const defaults = { rooms: capacity, hotel_mode: 'canonical' as 'canonical' | 'experimental', days: 90, occupancy: .72, orders: 1.6, seed: 42,
  scenario: 'mixed', profile: 'smoke', languages: { en: 25, hi: 25, gu: 25, hinglish: 25 } };

export default function TrainingLab() {
  const { data, error, busy, send } = useLab();
  const [config, setConfig] = useState(defaults);
  const [tasks, setTasks] = useState<ModelTask[]>([...modelTasks]);
  const [datasetId, setDataset] = useState('');
  const [modelId, setModel] = useState('');
  const [family, setFamily] = useState<ModelTask>('intent');
  const [input, setInput] = useState(JSON.stringify(demoInputs.intent, null, 2));
  const [prediction, setPrediction] = useState<object>();
  const [invalidInput, setInvalidInput] = useState(false);
  const dataset = data?.datasets.find(row => row.dataset_id === datasetId) ?? data?.datasets[0];
  const model = data?.models.find(row => row.model_id === modelId) ?? data?.models[0];
  const job = data?.jobs.find(row => row.status === 'running') ?? data?.jobs[0];
  const episode = job?.status === 'running' && job.kind === 'dataset' ? job.result.episode : undefined;
  const syntheticOccupied = Math.round(capacity * config.occupancy);
  const languagesValid = Object.values(config.languages).reduce((total, weight) => total + weight, 0) === 100;
  const dailyOrders = config.rooms * config.occupancy * config.orders;
  const estimates = Object.values(config.languages).reduce((count, weight) => {
    if (!weight) return count;
    const variants = Math.max(4, Math.round(weight * (config.profile === 'smoke' ? .5 : 1)));
    return count + 5 * (8 + 2 * Math.min(25, variants) + Math.min(config.rooms, variants));
  }, 0) + 8 * config.days * Math.min(config.profile === 'smoke' ? 16 : 48, Math.round(dailyOrders))
    + 4 * Math.max(0, config.days - 7);
  const configValid = config.days >= 30 && config.days <= (config.profile === 'smoke' ? 120 : 730) &&
    config.rooms >= 4 && config.rooms <= 120 && config.occupancy >= .1 && config.occupancy <= 1 &&
    config.orders >= .1 && config.orders <= 5 && Number.isInteger(config.rooms) && Number.isInteger(config.days) &&
    Number.isInteger(config.seed) && config.seed >= 0 && config.seed <= 2 ** 32 - 1 && languagesValid;
  const submit = (body: object) => send('jobs', { key: crypto.randomUUID(), ...body });
  const field = (label: string, key: 'rooms' | 'days' | 'occupancy' | 'orders' | 'seed', min: number, max: number, step = 1) =>
    <label>{label}<input type="number" min={min} max={max} step={step} value={config[key]} onChange={event =>
      setConfig({ ...config, [key]: Number(event.target.value) })} /></label>;
  return <div className={css.lab}>
    {error && <p role="alert" className={css.error}>{error}</p>}
    {data?.feedback && <section className={css.card}><div className={css.title}><h2>Recommendation feedback candidate</h2>
      <Pill tone={data.feedback.ready ? 'good' : 'warn'}>{data.feedback.ready ? 'Threshold met' : 'Collecting feedback'}</Pill></div>
      <p>{data.feedback.accepted} eligible acceptances · {data.feedback.rejected} eligible rejections.
        {' '}{data.feedback.minimum_per_label} distinct examples per outcome required.</p>
      <div className={css.twoMeters}>{([['Acceptances', data.feedback.accepted], ['Rejections', data.feedback.rejected]] as const).map(([label, value]) =>
        <div key={label}><span>{label} <b>{value} / {data.feedback!.minimum_per_label}</b></span>
          <progress value={Math.min(value, data.feedback!.minimum_per_label)} max={data.feedback!.minimum_per_label} aria-label={label + ' toward minimum'} /></div>)}</div>
      <button disabled={busy || !dataset || !data.feedback.ready} type="button" onClick={() => dataset && void submit({
        kind: 'train', dataset_id: dataset.dataset_id, tasks: ['recommendation'], include_feedback: true,
      })}>Train candidate with validated feedback</button>
    </section>}
    {data?.models.some(row => row.artifact_ready === false) &&
      <p role="status" className={css.warning}>An active registry model is unavailable on this machine. Inference uses the available fallback.</p>}
    <div className={css.stepper} aria-hidden="true">{['Configure', 'Generate data', 'Train', 'Evaluate', 'Approve', 'Infer'].map((step, index) =>
      <span key={step}><b>{index + 1}</b>{step}</span>)}</div>
    <div className={css.columns}>
      <section className={css.card}><div className={css.title}><div><h2>Simulation configuration</h2><p>Define the virtual hotel that generates synthetic training data.</p></div></div>
        <div className={css.inputs}>
          <label>Hotel mode<select value={config.hotel_mode} onChange={event => setConfig({ ...config,
            hotel_mode: event.target.value as typeof config.hotel_mode, rooms: capacity })}>
            <option value="canonical">MEHMAAN Canonical Hotel</option><option value="experimental">Experimental Hotel</option>
          </select></label>
          {config.hotel_mode === 'experimental' ? field('Room count', 'rooms', 4, 120) : <p className={css.fixed}><b>{capacity}</b> rooms across three guest floors</p>}
          {field('Virtual days', 'days', 30, config.profile === 'smoke' ? 120 : 730)}
          {field('Occupancy fraction', 'occupancy', .1, 1, .01)}{field('Orders per occupied room', 'orders', .1, 5, .1)}
          {field('Random seed', 'seed', 0, 2 ** 32 - 1)}
          <label>Dataset profile<select value={config.profile} onChange={e => setConfig({ ...config, profile: e.target.value })}>
            <option value="smoke">Smoke</option><option value="larger">Larger</option></select></label>
          <label>Scenario<select value={config.scenario} onChange={e => setConfig({ ...config, scenario: e.target.value })}>
            {Object.entries(scenarioNames).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        </div>
        <details><summary>Language distribution · {Object.values(config.languages).reduce((total, weight) => total + weight, 0)}% allocated</summary>
          <Stack label="Language weights" unit="%" parts={Object.entries(config.languages).map(([language, weight], index) =>
            ({ label: language, value: weight, color: ['var(--teal)', 'var(--gold)', 'var(--ocean)', 'var(--burgundy)'][index] }))} />
          <div className={css.inputs}>
          {Object.entries(config.languages).map(([language, weight]) => <label key={language}>{language}<input type="number" min={0} max={100}
            value={weight} onChange={e => setConfig({ ...config, languages: { ...config.languages, [language]: Number(e.target.value) } })} /></label>)}
        </div></details>
        <div className={css.estimates}>
          <div><small>Estimated virtual orders</small><strong>{Math.round(dailyOrders * config.days).toLocaleString()}</strong></div>
          <div><small>Estimated samples</small><strong>{estimates.toLocaleString()}</strong></div>
        </div>
        {!configValid && <p className={css.warning}>Use the displayed field ranges and make sure the language weights total 100.</p>}
        <button className={css.primary} disabled={busy || !configValid} onClick={() => void submit({ kind: 'dataset', config })}>Generate dataset</button>
      </section>
      {config.hotel_mode === 'canonical' ? <section className={css.card} aria-label="Canonical training hotel">
        <div className={css.title}><div><h2>MEHMAAN Canonical Hotel</h2>
          <p>Synthetic scenario · {episode ? `Virtual day ${episode.day} · ${episode.occupied} occupied · ${episode.orders} orders`
            : `${syntheticOccupied} of ${capacity} rooms occupied`}</p></div><Tag kind="synthetic" /></div>
        <CanonicalHotelView status={Object.fromEntries(canonicalRooms.map((room, index) => [room,
          index < syntheticOccupied ? 'Synthetic occupied' : 'Synthetic available']))} />
      </section> : <HotelScene rooms={Math.max(4, Math.min(120, Math.round(config.rooms)))}
        occupied={Math.max(0, Math.min(config.rooms, Math.round(config.rooms * config.occupancy)))}
        scenario={config.scenario} job={job} />}
    </div>
    <section className={`${css.card} ${css.dataset}`}><div className={css.title}><div><h2>Datasets and splits</h2>
      <p>Independent train, validation and test partitions recorded with each synthetic snapshot.</p></div>
      {dataset && <Tag kind="synthetic">Synthetic dataset v{dataset.version}</Tag>}</div>
      {dataset ? <div className={css.datasetGrid}>
        <div className={css.datasetHero}>
          <label>Dataset<select value={dataset.dataset_id} onChange={e => setDataset(e.target.value)}>
            {data?.datasets.map(row => <option key={row.dataset_id} value={row.dataset_id}>{row.dataset_id.slice(0, 8)} · v{row.version} · {row.synthetic_samples} rows</option>)}
          </select></label>
          <strong><Num value={dataset.synthetic_samples} /></strong>
          <p>{dataset.synthetic_samples.toLocaleString()} synthetic samples
            {dataset.lineage.validation_failures !== undefined && ` · ${dataset.lineage.validation_failures} validation errors`}
            {dataset.lineage.feedback_rows !== undefined && ` · ${dataset.lineage.feedback_rows} eligible feedback rows`}</p>
          <progress aria-label="Synthetic samples" value={dataset.synthetic_samples} max={dataset.synthetic_samples} />
          <span className={css.badges}>{dataset.lineage.validation_failures !== undefined && <Pill tone={dataset.lineage.validation_failures ? 'bad' : 'good'}>
            {dataset.lineage.validation_failures ? `${dataset.lineage.validation_failures} validation errors` : 'No validation errors'}</Pill>}
            <Pill tone="neutral">Created {when(dataset.created_at, 'relative')}</Pill></span>
        </div>
        <div className={css.splits}>{Object.entries(dataset.splits).map(([task, group]) => <div key={task}>
          <h3>{modelNames[task as ModelTask]} <small>{group.count.toLocaleString()} samples</small></h3>
          <Stack label={modelNames[task as ModelTask] + ' split'} parts={['train', 'validation', 'test'].map(split =>
            ({ label: humanize(split), value: group.splits[split] ?? 0, color: splitColors[split] }))} />
        </div>)}</div>
        <details className={css.wideDetails}><summary>Inspect dataset</summary>
          <code>{dataset.checksum}</code>
          {dataset.lineage.safety_examples !== undefined && <p>{dataset.lineage.safety_examples} separate safety probes</p>}
          {dataset.parent_dataset_id && <p>Parent dataset <code>{dataset.parent_dataset_id}</code></p>}
          <div className={css.scroll}><table><thead><tr><th>Task</th><th>Train</th><th>Validation</th><th>Test</th></tr></thead>
            <tbody>{Object.entries(dataset.splits).map(([task, group]) => <tr key={task}><td>{modelNames[task as ModelTask]}</td>
              {['train', 'validation', 'test'].map(split => <td key={split}>
                <progress className={css.sampleBar} aria-label={task + ' ' + split + ' samples'}
                  value={group.splits[split]} max={group.count} />{group.splits[split].toLocaleString()}
              </td>)}</tr>)}</tbody></table></div>
          {Object.entries(dataset.splits).map(([task, group]) => <details key={task}><summary>{task} distributions</summary>
            {Object.entries({ ...group.classes, ...group.languages }).map(([name, count]) => <p key={name}>
              <progress className={css.sampleBar} aria-label={name} value={count} max={group.count} />
              {name} · {count.toLocaleString()}</p>)}
          </details>)}
          {dataset.lineage.episodes?.map(entry => <p key={entry.day}>{entry.day} · {entry.scenario} · {entry.occupied} occupied · {entry.orders} orders</p>)}
        </details>
      </div> : <p className={css.emptyState}>Generate a dataset to inspect counts and independent splits.</p>}
      <div className={css.trainBar}>
        <fieldset><legend>Models to train</legend>
          {modelTasks.map(task => <label key={task} className={css.check}><input type="checkbox" checked={tasks.includes(task)}
            onChange={() => setTasks(tasks.includes(task) ? tasks.filter(item => item !== task) : [...tasks, task])} />{modelNames[task]}</label>)}
        </fieldset>
        <button className={css.primary} disabled={busy || !dataset || !tasks.length}
          onClick={() => dataset && void submit({ kind: 'train', dataset_id: dataset.dataset_id, tasks })}>Train selected models</button>
      </div>
    </section>
    <div className={css.grid}>
      <section className={css.card}><div className={css.title}><div><h2>Job activity</h2><p>Dataset, training and evaluation jobs, newest first.</p></div>
        {data && <Pill tone={data.jobs.some(row => ['queued', 'running'].includes(row.status)) ? 'warn' : 'neutral'}>
          {data.jobs.filter(row => ['queued', 'running'].includes(row.status)).length} running or queued</Pill>}</div>
        {!data?.jobs.length && <p className={css.emptyState}>Training and dataset jobs will appear here.</p>}
        <div className={css.jobs}>{data?.jobs.map(row => <article key={row.job_id} data-status={statusTone(row.status)}>
          <i aria-hidden="true" />
          <div><strong>{row.kind} · {row.status}</strong>
            <span>{row.stage} · {row.units} completed units · attempt {row.attempts}</span>
            {row.result.reason && <span>{row.result.reason}</span>}
            <time dateTime={row.updated_at} title={new Date(row.updated_at).toLocaleString()}>Updated {when(row.updated_at, 'relative')}</time></div>
          {['queued', 'running'].includes(row.status) && <button disabled={busy || row.cancel_requested}
            onClick={() => void send('cancel', { job_id: row.job_id })}>{row.cancel_requested ? 'Cancelling' : 'Cancel job'}</button>}
        </article>)}</div>
      </section>
      <section className={css.card}><div className={css.title}><div><h2>Evaluation and approval</h2><p>Held-out evaluation for one registry version.</p></div>
        {model && <Pill tone={statusTone(model.status)}>{humanize(model.status)}</Pill>}</div>
        {model ? <>
          <label>Model version<select value={model.model_id} onChange={e => setModel(e.target.value)}>
            {data?.models.map(row => <option key={row.model_id} value={row.model_id}>{modelNames[row.model_task]} v{row.version} · {row.status}</option>)}
          </select></label>
          <ModelReport report={model.evaluation_metrics} />
          <div className={css.controls}>
            <button disabled={busy} onClick={() => void submit({ kind: 'evaluation', model_id: model.model_id, version: model.version })}>Evaluate candidate</button>
            {(model.status === 'candidate' || model.status === 'approved' || model.status === 'active' && model.previous_model_id) &&
              <button className={css.primary} disabled={busy} onClick={() => void send('models', { model_id: model.model_id, version: model.version,
                action: model.status === 'candidate' ? 'approve' : model.status === 'approved' ? 'activate' : 'rollback' })}>
                {model.status === 'candidate' ? 'Approve candidate' : model.status === 'approved' ? 'Activate approved model' : 'Restore previous version'}
              </button>}
          </div>
        </> : <p className={css.emptyState}>Complete a training job to review its independent evaluation.</p>}
      </section>
    </div>
    <section className={`${css.card} ${css.sandbox}`}><div className={css.title}><div><h2>Inference sandbox</h2><p>Use synthetic inputs. Each response identifies its model or baseline.</p></div>
      <Tag kind="synthetic">Synthetic input</Tag></div>
      <div className={css.sandboxGrid}>
        <div className={css.editor}>
          <div className={css.controls}>
            <label>Model family<select value={family} onChange={e => {
              const task = e.target.value as ModelTask;
              setFamily(task); setInput(JSON.stringify(demoInputs[task], null, 2)); setPrediction(undefined);
            }}>{modelTasks.map(task => <option key={task} value={task}>{modelNames[task]}</option>)}</select></label>
            <button type="button" onClick={() => { setInput(JSON.stringify(demoInputs[family], null, 2)); setInvalidInput(false); }}>Restore sample input</button>
          </div>
          <label>Version 1 features<textarea value={input} rows={9} spellCheck={false} onChange={e => setInput(e.target.value)} /></label>
          {invalidInput && <p role="alert" className={css.error}>Enter a valid JSON feature object.</p>}
          <button className={css.primary} disabled={busy} onClick={async () => {
            try {
              const features = JSON.parse(input);
              if (!features || typeof features !== 'object' || Array.isArray(features)) throw Error();
              setInvalidInput(false);
              setPrediction(await send('predict', { task: family, features }));
            } catch { setInvalidInput(true); }
          }}>Run prediction</button>
        </div>
        <div className={css.output}>
          {prediction ? <div key={JSON.stringify(prediction)} className={css.pop}><Result value={prediction as Record<string, unknown>} />
            <pre aria-label="Prediction result">{JSON.stringify(prediction, null, 2)}</pre></div> :
            <p className={css.emptyState}>Run a prediction to see the model version, output, latency and raw response.</p>}
        </div>
      </div>
    </section>
  </div>;
}
