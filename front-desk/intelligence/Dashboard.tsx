'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import ActivityPanel from './ActivityPanel';
import { coreStatus, modules, type Experience, type Health, type Module, type Summary } from './contracts';
import { readCore, useActivity } from './useActivity';
import SourceMonitor from './SourceMonitor';
import JudgeRehearsal from './JudgeRehearsal';
import voiceEvaluation from '../../lib/agents/evaluation/phase62-summary.json';
import css from './core.module.css';

const NeuralScene = dynamic(() => import('./NeuralScene'), { ssr: false, loading: () => <p className={css.empty}>Opening neural topology…</p> });
const TrainingLab = dynamic(() => import('./training/TrainingLab'));
const Evolution = dynamic(() => import('./training/Evolution'));
const Governance = dynamic(() => import('./training/Governance'));
const Explorer = dynamic(() => import('./memory/Explorer'), { ssr: false });
const DigitalTwin = dynamic(() => import('./operations/DigitalTwin'));
const Operations = dynamic(() => import('./operations/Operations'), { ssr: false });
const sections = {
  overview: ['Neural Overview', 'Monitor activity and evidence from connected hotel operations.'],
  training: ['Training Laboratory', 'Generate synthetic hotel data, train models, and review held-out evaluations.'],
  memory: ['Memory Explorer', 'Inspect evidence and teach VAANI in an isolated sandbox.'],
  evolution: ['Brain Evolution', 'Compare model versions and inspect registry history.'],
  'digital-twin': ['Digital Twin', 'Compare operating policies in the canonical hotel.'],
  governance: ['AI Governance', 'Review eligibility, model decisions and cleanup recovery.'],
};
const agentStages: Record<string, string> = {
  'turn.received': 'Transcript turns', 'turn.clarification_requested': 'Clarifications',
  'turn.response_generated': 'Replies generated', 'action.confirmation_requested': 'Previews',
  'action.committed': 'Turns with committed receipts', 'action.failed': 'Failed actions',
};
const windows = { hour: 'Past 60 minutes', day: 'Past 24 hours', week: 'Past 7 days',
  month: 'Past 30 days', all: 'All recorded activity' };

export default function Dashboard({ section, operations = false, hotel = false }: { section: string; operations?: boolean; hotel?: boolean }) {
  const overview = section === 'overview';
  const current = sections[section as keyof typeof sections] ?? sections.overview;
  const [health, setHealth] = useState<Health | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [selected, setSelected] = useState<Module | null>(null);
  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [offline, setOffline] = useState(false);
  const [detail, setDetail] = useState<Experience | null>(null);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [window, setWindow] = useState<keyof typeof windows>('hour');
  const { events, signal, transport } = useActivity(overview);
  useEffect(() => {
    const controller = new AbortController();
    let refreshTimer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        if (document.hidden) return;
        if (overview) {
          const data = await readCore<{ health: Health; summary: Summary; experiences: Experience[];
            statuses: Record<string, string> }>('overview?window=' + window, controller.signal);
          if (controller.signal.aborted) return;
          setHealth(data.health);
          setSummary(data.summary);
          setExperiences(data.experiences);
          setStatuses(data.statuses);
        } else {
          const result = await readCore<Health>('health', controller.signal);
          if (controller.signal.aborted) return;
          setHealth(result);
        }
        setOffline(false);
      } catch { if (!controller.signal.aborted) setOffline(true); }
      finally { if (!controller.signal.aborted) refreshTimer = setTimeout(() => void refresh(), 4000); }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(refreshTimer); };
  }, [overview, window]);
  const count = (status: string) => summary?.experiences.filter(item => item.status === status).reduce((n, item) => n + item.count, 0);
  const status = offline ? 'Offline' : health ? coreStatus(health) : 'Connecting';
  const peak = Math.max(1, ...(summary?.timeline.map(entry => entry.count) ?? []));
  const judge = health?.scope === 'judge';
  const sourceName = (source: string) => judge && source === 'real' ? 'Rehearsal application activity' : source;
  const bucketTime = (value: string) => window === 'hour' ? new Date(value).toLocaleTimeString() : new Date(value).toLocaleString();
  const activityEmpty = offline ? 'Activity source unavailable.' : summary ? 'No scoped events in this time range.' : 'Loading activity…';
  return <div className={css.shell}>
    <header className={css.top}>
      <Link href="/login" className={css.brand}><i /> MEHMAAN <b>CORE</b></Link>
      <span className={css.status} data-status={status}>{status}</span>
      <Link href="/login" className={css.desk}>Front desk ↗</Link>
    </header>
    <div className={css.workspace}>
      <aside className={css.sidebar}>
        <p>Command Centre</p>
        <nav aria-label="Intelligence modules">{Object.entries(sections).map(([key, [title]]) =>
          <Link key={key} href={key === 'overview' ? '/core' : '/core/' + key}
            aria-current={key === section ? 'page' : undefined}>{title}</Link>)}</nav>
        <dl><dt>Database</dt><dd>{offline ? 'Unavailable' : health?.database ?? 'Checking'}</dd>
          <dt>Worker</dt><dd>{offline ? 'Unknown' : health?.worker ?? 'Checking'}</dd></dl>
      </aside>
      <main className={css.main}>
        <div className={css.heading}><div><h1>{operations ? 'Predictive Operations' : current[0]}</h1><p>{operations ? 'Inventory, room readiness and floor workload for Reception.' : current[1]}</p></div>
          <span>{offline ? 'Last known data' : judge ? 'Judge rehearsal' : hotel ? 'Hotel scope' : 'Demo scope'}</span></div>
        {judge && <p className={css.selection}>Synthetic guests and business history · Application events use actual execution times.</p>}
        <SourceMonitor health={health} offline={offline} hotel={hotel} />
        {judge && section === 'training' && <JudgeRehearsal />}
        {hotel && (overview || section === 'digital-twin') && <div className={css.selection}>
          <Link href={operations ? '/core/digital-twin' : '/core/digital-twin/operations'}>{operations ? 'Open hotel architecture' : 'Open Predictive Operations →'}</Link>
        </div>}
        {overview && <>
          <div className={css.metrics} aria-label="CORE metrics">
            {[['Recorded events', summary?.total, 'Committed CORE events'], ['Validated experiences', count('validated'), 'CORE experiences · validated'],
              ['Pending experiences', count('pending'), 'CORE experiences · pending'], ['Active models', summary?.models, 'Model registry · active'],
              ['Operational memories', summary?.operationalMemories, 'Unexpired CORE operational memory']].map(([label, value, source]) =>
              <div key={label}><span>{label}</span><strong>{value ?? '—'}</strong>
                <small>{source}</small>
                {label === 'Active models' && value === 0 && <small>Awaiting activation</small>}</div>)}
          </div>
          <details className={css.sourceMonitor}><summary>Overview metric provenance</summary>
            <p>/api/core/overview counts all-time scoped rows in brain_events, brain_experiences, brain_models and brain_memories. Activity charts use event execution timestamps and the range below. Outbox counts delivery status. Benchmark results come from the historical Phase 6.2 transcript suite.</p>
            <p>Last successful refresh · {health?.checkedAt ? new Date(health.checkedAt).toLocaleString() : 'Awaiting source'}</p>
          </details>
          <div className={css.grid}>
            <NeuralScene selected={selected} signals={signal} select={setSelected} />
            <ActivityPanel events={events.map(event => ({ ...event, status: statuses[event.id] ?? event.status }))}
              selected={selected} select={setSelected} transport={transport} judge={judge} />
          </div>
          {selected && <p className={css.selection}>{modules[selected].label} · {modules[selected].status}</p>}
          <label className={css.range}>Activity window <select value={window} onChange={event => {
            setWindow(event.target.value as keyof typeof windows);
            setSummary(null);
          }}>{Object.entries(windows).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <div className={css.analytics}>
            <section><h2>Event volume</h2><p>{windows[window]} · CORE event records</p>
              <div className={css.timeline} aria-label="Recorded event volume by time bucket">
                {summary?.timeline.some(point => point.count) ? summary.timeline.map(point =>
                  <i key={point.minute} style={{ height: point.count ? Math.max(5, point.count / peak * 100) + '%' : '0' }}
                    title={bucketTime(point.minute) + ' · ' + point.count}
                    aria-label={bucketTime(point.minute) + ', ' + point.count + ' events'} />) : <p>{activityEmpty}</p>}
              </div>
            </section>
            <section><h2>Subsystem activity</h2><p>{windows[window]} · CORE event subsystem</p>
              {summary?.subsystems.length ? <ul>{summary.subsystems.map(item =>
                <li key={item.subsystem}>{modules[item.subsystem]?.label ?? item.subsystem}<b>{item.count}</b></li>)}</ul> : <p>{activityEmpty}</p>}
            </section>
            <section><h2>Experience composition</h2><p>Recorded outcomes by provenance</p>
              {summary?.experiences.length ? <ul>{summary.experiences.map(item =>
                <li key={item.source + item.status}>{sourceName(item.source)} · {item.status}<b>{item.count}</b></li>)}</ul> : <p>{summary ? 'No experiences collected.' : 'Awaiting CORE summary.'}</p>}
            </section>
            <section><h2>Outbox</h2><p>Scoped delivery state</p><ul>{['pending', 'processing', 'delivered', 'failed'].map(state =>
              <li key={state}>{state}<b>{summary ? summary.queue.find(entry => entry.status === state)?.count ?? 0 : '—'}</b></li>)}</ul></section>
            <section><h2>VAANI memory and feedback</h2>
              {summary?.vaani?.length ? <ul>{summary.vaani.map(item => <li key={item.type}>
                {item.type.replaceAll('.', ' ')}<b>{item.count}</b></li>)}</ul> : <p>No scoped activity recorded.</p>}
            </section>
            <section><h2>Assistant activity</h2><p>{windows[window]} · VAANI, MAYA and Worker event stages</p>
              {summary?.agentActivity?.length ? <ul>{summary.agentActivity.map(({ agent, type, count }) =>
                <li key={`${agent}:${type}`}>{modules[agent].label} · {agentStages[type] ?? type}<b>{count}</b></li>)}</ul> :
                <p>{activityEmpty}</p>}
            </section>
            <section><h2>Voice evaluation</h2><p>Phase 6.2 synthetic transcripts</p>
              <ul>
                <li>Turn success<b>{voiceEvaluation.synthetic.success}</b></li>
                <li>Instrumented intent macro F1<b>{voiceEvaluation.synthetic.intentMacroF1}</b></li>
                <li>Exact SKU and quantity<b>{voiceEvaluation.synthetic.skuQuantityExact}</b></li>
                <li>Contextual follow-ups<b>{voiceEvaluation.synthetic.referenceSuccess}</b></li>
                {Object.entries(voiceEvaluation.synthetic.roles).map(([role, score]) => <li key={role}>{role}<b>{score}</b></li>)}
                {Object.entries(voiceEvaluation.synthetic.languages).map(([language, score]) => <li key={language}>{language}<b>{score}</b></li>)}
              </ul>
              <p>Phase 6.1 mocked Chrome playback callback, {voiceEvaluation.mockedPhase61.samplesPerGroup} turns per group</p>
              <ul><li>Ordinary median<b>{voiceEvaluation.mockedPhase61.ordinaryMedianMs} ms</b></li>
                <li>Ambiguous median<b>{voiceEvaluation.mockedPhase61.ambiguousMedianMs} ms</b></li></ul>
            </section>
          </div>
          <section className={css.experiences}><h2>Validated experience evidence</h2>
            {experiences.filter(item => item.status === 'validated').length ? <ul>{experiences.filter(item => item.status === 'validated')
              .map(item => <li key={item.id}><button onClick={() => setDetail(detail?.id === item.id ? null : item)}>
                {item.task.replaceAll('_', ' ')} · {sourceName(item.source)}</button></li>)}</ul> : <p>{summary ? 'No validated experiences in recent evidence.' : 'Awaiting scoped evidence.'}</p>}
            {detail && <dl><dt>Source event</dt><dd><code>{detail.evidence}</code></dd><dt>Feature version</dt><dd>{detail.version}</dd>
              <dt>Observed outcome</dt><dd><code>{JSON.stringify(detail.labels)}</code></dd></dl>}
          </section>
        </>}
        {section === 'training' && <TrainingLab />}
        {section === 'evolution' && <Evolution />}
        {section === 'memory' && <Explorer />}
        {section === 'digital-twin' && (operations && hotel ? <Operations /> : <DigitalTwin />)}
        {section === 'governance' && <Governance judge={judge} />}
      </main>
    </div>
  </div>;
}
