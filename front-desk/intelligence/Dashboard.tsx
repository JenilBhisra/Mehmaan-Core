'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import ActivityPanel from './ActivityPanel';
import { coreStatus, modules, type Experience, type Health, type Module, type Summary } from './contracts';
import { readCore, useActivity } from './useActivity';
import SourceMonitor from './SourceMonitor';
import JudgeRehearsal from './JudgeRehearsal';
import voiceEvaluation from '../../lib/agents/evaluation/phase62-summary.json';
import { Fraction, Meter, Num, Ring, Stack, Tag, fmt, humanize, statusTone, when } from './ui';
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
const icons: Record<string, ReactNode> = {
  overview: <><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8.5" strokeDasharray="2 3" /><path d="M12 3.5V1M12 23v-2.5M3.5 12H1M23 12h-2.5" /></>,
  training: <><path d="M9 2.5h6M10 2.5v6L4.5 19a2 2 0 001.8 3h11.4a2 2 0 001.8-3L14 8.5v-6" /><path d="M7 15h10" /></>,
  memory: <><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="8" r="2.5" /><circle cx="9" cy="18" r="2.5" /><path d="M8.3 7.2l7.4.6M7 8.4l1.4 7.2M16.5 10l-5.7 6.4" /></>,
  evolution: <><path d="M5 21V9M5 9a3 3 0 100-6 3 3 0 000 6zM19 15a3 3 0 100 6 3 3 0 000-6zM19 15V12a4 4 0 00-4-4H8" /></>,
  'digital-twin': <><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-5h6v5M9 11h.01M15 11h.01" /></>,
  governance: <><path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
  operations: <><path d="M3 17l5-5 4 4 8-9" /><path d="M15 7h5v5" /></>,
};
const Icon = ({ name }: { name: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
const agentStages: Record<string, string> = {
  'turn.received': 'Transcript turns', 'turn.clarification_requested': 'Clarifications',
  'turn.response_generated': 'Replies generated', 'action.confirmation_requested': 'Previews',
  'action.committed': 'Turns with committed receipts', 'action.failed': 'Failed actions',
};
const windows = { hour: 'Past 60 minutes', day: 'Past 24 hours', week: 'Past 7 days',
  month: 'Past 30 days', all: 'All recorded activity' };
const outboxColors: Record<string, string> = { delivered: 'var(--good)', pending: 'var(--gold)', processing: 'var(--ocean)', failed: 'var(--bad)' };

/** Moves the soft panel highlight with the pointer. Purely decorative. */
function spotlight(event: PointerEvent<HTMLElement>) {
  const panel = (event.target as HTMLElement).closest<HTMLElement>('section, article, [data-spot]');
  if (!panel) return;
  const bounds = panel.getBoundingClientRect();
  panel.style.setProperty('--mx', event.clientX - bounds.left + 'px');
  panel.style.setProperty('--my', event.clientY - bounds.top + 'px');
}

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
  const [chosenWindow, setWindow] = useState<keyof typeof windows | null>(null);
  const [bucket, setBucket] = useState<number | null>(null);
  const judge = health?.scope === 'judge';
  // The judge rehearsal opens on all recorded activity, as its presentation guide instructs. Any choice by the operator wins.
  const window = chosenWindow ?? (judge ? 'all' : 'hour');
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
  const sourceName = (source: string) => judge && source === 'real' ? 'Rehearsal application activity' : source;
  const bucketTime = (value: string) => window === 'hour' ? new Date(value).toLocaleTimeString() : new Date(value).toLocaleString();
  const activityEmpty = offline ? 'Activity source unavailable.' : summary ? 'No scoped events in this time range.' : 'Loading activity…';
  const title = operations ? 'Predictive Operations' : current[0];
  const index = Object.keys(sections).indexOf(section) + 1;
  const windowTotal = summary?.timeline.reduce((total, point) => total + point.count, 0) ?? 0;
  const subsystemTotal = summary?.subsystems.reduce((total, item) => total + item.count, 0) ?? 0;
  const queue = (state: string) => summary ? summary.queue.find(entry => entry.status === state)?.count ?? 0 : 0;
  const queueTotal = ['pending', 'processing', 'delivered', 'failed'].reduce((total, state) => total + queue(state), 0);
  const experienceTotal = summary?.experiences.reduce((total, item) => total + item.count, 0) ?? 0;
  const vaaniPeak = Math.max(1, ...(summary?.vaani?.map(item => item.count) ?? []));
  const hovered = bucket !== null ? summary?.timeline[bucket] : undefined;
  const agents = (['vaani', 'maya', 'worker'] as const).map(agent => ({ agent,
    rows: summary?.agentActivity?.filter(row => row.agent === agent) ?? [] }));

  return <div className={css.shell}>
    <header className={css.top}>
      <Link href="/login" className={css.brand}><i>M</i>Mehmaan <b>Core</b></Link>
      <nav className={css.crumbs} aria-label="Breadcrumb"><span>Command Centre</span><span aria-hidden="true">/</span>
        {operations && <><span>Digital Twin</span><span aria-hidden="true">/</span></>}<strong>{title}</strong></nav>
      <span className={css.status} data-status={status}>{status}</span>
      <Link href="/login" className={css.desk}>Front desk ↗</Link>
    </header>
    <div className={css.workspace}>
      <aside className={css.sidebar}>
        <p>Command Centre</p>
        <nav aria-label="Intelligence modules">{Object.entries(sections).map(([key, [name]], position) => <span key={key} style={{ display: 'contents' }}>
          <Link href={key === 'overview' ? '/core' : '/core/' + key}
            aria-current={key === section && !(key === 'digital-twin' && operations) ? 'page' : undefined}>
            <Icon name={key} /><span>{name}</span><small aria-hidden="true">0{position + 1}</small></Link>
          {key === 'digital-twin' && hotel && <Link href="/core/digital-twin/operations" data-sub=""
            aria-current={operations ? 'page' : undefined}><span>Predictive Operations</span></Link>}
        </span>)}</nav>
        <div className={css.system}>
          <h3>System</h3>
          <dl><dt>CORE</dt><dd data-tone={statusTone(status)}>{status}</dd>
            <dt>Database</dt><dd data-tone={statusTone(offline ? 'unavailable' : health?.database)}>{offline ? 'Unavailable' : health?.database ?? 'Checking'}</dd>
            <dt>Worker</dt><dd data-tone={statusTone(offline ? 'unknown' : health?.worker)}>{offline ? 'Unknown' : health?.worker ?? 'Checking'}</dd></dl>
        </div>
      </aside>
      <main className={css.main} onPointerMove={spotlight}>
        <div className={css.stage} key={section + (operations ? ':operations' : '')}>
          <div className={css.heading}><div>
            <div className={css.kicker}>Mehmaan Core · {operations ? '05 · Hotel intelligence' : `0${index} of 06`}</div>
            <h1>{title}</h1><p>{operations ? 'Inventory, room readiness and floor workload for Reception.' : current[1]}</p></div>
            <span>{offline ? 'Last known data' : judge ? 'Judge rehearsal' : hotel ? 'Hotel scope' : 'Demo scope'}</span></div>
          {judge && <p className={css.ribbon}><Tag kind="synthetic">Judge rehearsal</Tag>
            <span><b>Synthetic guests and business history</b> · Application events use actual execution times.</span></p>}
          <SourceMonitor health={health} offline={offline} hotel={hotel} />
          {judge && section === 'training' && <JudgeRehearsal />}
          {hotel && section === 'digital-twin' && <nav className={css.subnav} aria-label="Digital Twin views">
            <Link href="/core/digital-twin" aria-current={!operations ? 'page' : undefined}>{operations ? 'Open hotel architecture' : 'Hotel architecture'}</Link>
            <Link href="/core/digital-twin/operations" aria-current={operations ? 'page' : undefined}>{operations ? 'Predictive Operations' : 'Open Predictive Operations →'}</Link>
          </nav>}
          {hotel && overview && <div className={css.selection}>
            <Link href="/core/digital-twin/operations"><Tag kind="predicted">Open Predictive Operations →</Tag></Link>
          </div>}
          {overview && <>
            <div className={css.metrics} aria-label="CORE metrics">
              {([['Recorded events', summary?.total, 'Committed CORE events', 'var(--mint)'],
                ['Validated experiences', count('validated'), 'CORE experiences · validated', 'var(--good)'],
                ['Pending experiences', count('pending'), 'CORE experiences · pending', 'var(--gold)'],
                ['Active models', summary?.models, 'Model registry · active', 'var(--ocean)'],
                ['Operational memories', summary?.operationalMemories, 'Unexpired CORE operational memory', 'var(--burgundy)']] as const).map(([label, value, source, color]) =>
                <div key={label}><i style={{ background: color }} aria-hidden="true" /><span>{label}</span><strong><Num value={value} /></strong>
                  <small>{source}</small>
                  {label === 'Active models' && value === 0 && <small>Awaiting activation</small>}</div>)}
            </div>
            <section className={`${css.card} ${css.pipeline}`} aria-label="Evidence pipeline">
              <div className={css.cardHead}><div><h2>Evidence pipeline</h2>
                <p>How recorded activity becomes reviewed learning evidence and delivered downstream records. All-time scoped counts.</p></div>
                <Tag kind="recorded" /></div>
              <div className={css.step}><h3>Recorded events <b><Num value={summary?.total} /></b></h3>
                <Meter value={summary?.total ?? 0} max={summary?.total || 1} tone="teal" label="Recorded events" />
                <p>Every committed CORE event in this scope, across all subsystems.</p></div>
              <div className={css.step}><h3>Experiences <b><Num value={experienceTotal || (summary ? 0 : null)} /></b></h3>
                <Stack label="Experience review status" parts={[{ label: 'Validated', value: count('validated') ?? 0, color: 'var(--good)' },
                  { label: 'Pending review', value: count('pending') ?? 0, color: 'var(--gold)' },
                  ...(summary?.experiences.filter(item => !['validated', 'pending'].includes(item.status)).map(item => ({
                    label: humanize(item.status), value: item.count, color: 'var(--muted)' })) ?? [])]} />
              </div>
              <div className={css.step}><h3>Outbox delivery <b><Num value={summary ? queueTotal : null} /></b></h3>
                <Stack label="Outbox delivery state" parts={['delivered', 'pending', 'processing', 'failed'].map(state =>
                  ({ label: humanize(state), value: queue(state), color: outboxColors[state] }))} />
              </div>
              <p className={css.callout} style={{ gridColumn: '1 / -1' }}>Pending experiences are outcomes awaiting validation. The outbox is a separate delivery queue: its pending entries are records not yet delivered, not unreviewed evidence.</p>
            </section>
            <details className={css.sourceMonitor}><summary>Overview metric provenance <small>Where these numbers come from</small></summary>
              <p>/api/core/overview counts all-time scoped rows in brain_events, brain_experiences, brain_models and brain_memories. Activity charts use event execution timestamps and the range below. Outbox counts delivery status. Benchmark results come from the historical Phase 6.2 transcript suite.</p>
              <p>Last successful refresh · {health?.checkedAt ? new Date(health.checkedAt).toLocaleString() : 'Awaiting source'}</p>
            </details>
            <div className={css.grid}>
              <NeuralScene selected={selected} signals={signal} select={setSelected} />
              <ActivityPanel events={events.map(event => ({ ...event, status: statuses[event.id] ?? event.status }))}
                selected={selected} select={setSelected} transport={transport} judge={judge} />
            </div>
            {selected && <p className={css.selection}>{modules[selected].label} · {modules[selected].status}</p>}
            <div className={css.range}><h2>Activity analytics</h2><Tag kind="recorded">Event execution times</Tag>
              <label>Activity window <select value={window} onChange={event => {
                setWindow(event.target.value as keyof typeof windows);
                setSummary(null);
                setBucket(null);
              }}>{Object.entries(windows).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
            <div className={css.analytics}>
              <section className={`${css.card} ${css.wide} ${css.reveal}`}>
                <div className={css.cardHead}><div><h2>Event volume</h2><p>{windows[window]} · CORE event records per time bucket</p></div>
                  <div style={{ textAlign: 'right' }}><strong style={{ font: '400 30px/1 var(--serif)' }}><Num value={summary ? windowTotal : null} /></strong>
                    <p>events in window</p></div></div>
                <div style={{ position: 'relative' }}>
                  {summary?.timeline.some(point => point.count) && <div className={css.axisY} aria-hidden="true">
                    <span>{fmt(peak)}</span><span>{fmt(Math.round(peak / 2))}</span><span>0</span></div>}
                  <div className={css.timeline} aria-label="Recorded event volume by time bucket" onMouseLeave={() => setBucket(null)}>
                    {summary?.timeline.some(point => point.count) ? summary.timeline.map((point, position) =>
                      <i key={point.minute} style={{ height: point.count ? Math.max(3, point.count / peak * 100) + '%' : '0', '--d': position } as CSSProperties}
                        title={bucketTime(point.minute) + ' · ' + point.count}
                        onMouseEnter={() => setBucket(position)}
                        aria-label={bucketTime(point.minute) + ', ' + point.count + ' events'} />) : <p>{activityEmpty}</p>}
                  </div>
                </div>
                {summary?.timeline.length ? <div className={css.axisX} aria-hidden="true">
                  <span>{bucketTime(summary.timeline[0].minute)}</span><span>{bucketTime(summary.timeline.at(-1)!.minute)}</span></div> : null}
                <p className={css.tip} aria-live="polite">{hovered ? <><span>Bucket <b>{bucketTime(hovered.minute)}</b></span><span><b>{fmt(hovered.count)}</b> events</span></> :
                  summary ? <><span>Peak bucket <b>{fmt(peak === 1 && !windowTotal ? 0 : peak)}</b> events</span>
                    <span>Active buckets <b>{summary.timeline.filter(point => point.count).length}</b> of {summary.timeline.length}</span>
                    <span>Hover a bar to inspect it</span></> : null}</p>
              </section>
              <section className={`${css.card} ${css.reveal}`}>
                <div className={css.cardHead}><div><h2>Subsystem activity</h2><p>{windows[window]} · CORE event subsystem</p></div></div>
                {summary?.subsystems.length ? <ul className={css.bars}>{summary.subsystems.map(item =>
                  <li key={item.subsystem} title={`${fmt(item.count)} events · ${Math.round(item.count / Math.max(1, subsystemTotal) * 100)}% of window`}>
                    <span><i style={{ background: modules[item.subsystem]?.color ?? 'var(--muted)' }} />{modules[item.subsystem]?.label ?? item.subsystem}</span>
                    <Meter value={item.count} max={summary.subsystems[0] ? Math.max(...summary.subsystems.map(row => row.count)) : 1}
                      color={modules[item.subsystem]?.color} /><b>{fmt(item.count)}</b></li>)}</ul> : <p className={css.empty}>{activityEmpty}</p>}
              </section>
              <section className={`${css.card} ${css.reveal}`}>
                <div className={css.cardHead}><div><h2>Experience composition</h2><p>Recorded outcomes by provenance</p></div></div>
                {summary?.experiences.length ? <Stack label="Experiences by provenance and status" parts={summary.experiences.map(item => ({
                  label: `${humanize(sourceName(item.source))} · ${item.status}`, value: item.count,
                  color: item.status === 'validated' ? (item.source === 'real' ? 'var(--good)' : 'var(--sage)') :
                    item.status === 'pending' ? (item.source === 'real' ? 'var(--gold)' : 'var(--copper)') : 'var(--muted)' }))} /> :
                  <p className={css.empty}>{summary ? 'No experiences collected.' : 'Awaiting CORE summary.'}</p>}
              </section>
              <section className={`${css.card} ${css.reveal}`}>
                <div className={css.cardHead}><div><h2>Outbox</h2><p>Scoped delivery state</p></div></div>
                <div className={css.outbox}>
                  <Ring value={queue('delivered')} max={queueTotal} size={104} tone={queue('failed') ? 'bad' : 'good'}
                    label={`${queue('delivered')} of ${queueTotal} outbox entries delivered`}>
                    <span className={css.outboxRing}><b>{summary ? fmt(queue('delivered')) : '—'}</b><small>delivered</small></span></Ring>
                  <ul className={css.bars}>{['pending', 'processing', 'delivered', 'failed'].map(state =>
                    <li key={state} style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}><span><i style={{ background: outboxColors[state] }} />{humanize(state)}</span>
                      <b>{summary ? fmt(queue(state)) : '—'}</b></li>)}</ul>
                </div>
              </section>
              <section className={`${css.card} ${css.reveal}`}>
                <div className={css.cardHead}><div><h2>VAANI memory and feedback</h2><p>All-time scoped event counts</p></div></div>
                {summary?.vaani?.length ? <ul className={css.bars}>{summary.vaani.map(item => <li key={item.type}>
                  <span>{humanize(item.type)}</span><Meter value={item.count} max={vaaniPeak} tone="gold" /><b>{fmt(item.count)}</b></li>)}</ul> :
                  <p className={css.empty}>No scoped activity recorded.</p>}
              </section>
              <section className={`${css.card} ${css.full} ${css.reveal}`}>
                <div className={css.cardHead}><div><h2>Assistant activity</h2><p>{windows[window]} · VAANI, MAYA and Worker event stages</p></div><Tag kind="recorded" /></div>
                {summary?.agentActivity?.length ? <div className={css.agents}>{agents.map(({ agent, rows }) => {
                  const top = Math.max(1, ...rows.map(row => row.count));
                  return <div key={agent}><h3><i style={{ background: modules[agent].color }} />{modules[agent].label}
                    <small style={{ marginLeft: 'auto', color: 'var(--muted)', fontWeight: 400 }}>{fmt(rows.reduce((total, row) => total + row.count, 0))} events</small></h3>
                    {rows.length ? <ul className={css.bars}>{rows.map(({ type, count }) => <li key={type}
                      style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                      <span>{modules[agent].label} · {agentStages[type] ?? type}</span><b>{fmt(count)}</b>
                      <span style={{ gridColumn: '1 / -1' }}><Meter value={count} max={top} color={modules[agent].color} /></span></li>)}</ul> :
                      <p className={css.note}>No stages in this window.</p>}</div>;
                })}</div> : <p className={css.empty}>{activityEmpty}</p>}
              </section>
              <section className={`${css.card} ${css.full} ${css.reveal}`}>
                <div className={css.cardHead}><div><h2>Voice evaluation</h2><p>Phase 6.2 synthetic transcripts · a fixed historical suite, not live traffic</p></div>
                  <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><Tag kind="benchmark" /><Tag kind="synthetic" /></span></div>
                <div className={css.bench}>
                  <div><h3>Suite results</h3>
                    <div className={css.bigScore}><b>{voiceEvaluation.synthetic.intentMacroF1.toFixed(3)}</b><span>Instrumented intent macro F1 · higher is better (0–1)</span></div>
                    <Fraction label="Turn success" value={voiceEvaluation.synthetic.success} />
                    <Fraction label="Exact SKU and quantity" value={voiceEvaluation.synthetic.skuQuantityExact} />
                    <Fraction label="Contextual follow-ups" value={voiceEvaluation.synthetic.referenceSuccess} />
                  </div>
                  <div><h3>By assistant</h3>
                    {Object.entries(voiceEvaluation.synthetic.roles).map(([role, score]) => <Fraction key={role} label={role} value={score} />)}
                    <h3 style={{ marginTop: 18 }}>Playback timing <Tag kind="mocked" /></h3>
                    <p className={css.note}>Phase 6.1 mocked Chrome playback callback, {voiceEvaluation.mockedPhase61.samplesPerGroup} turns per group</p>
                    <div className={css.timing}>
                      <div><b>{fmt(voiceEvaluation.mockedPhase61.ordinaryMedianMs)} ms</b><small>Ordinary median</small></div>
                      <div><b>{fmt(voiceEvaluation.mockedPhase61.ambiguousMedianMs)} ms</b><small>Ambiguous median</small></div></div>
                  </div>
                  <div><h3>By language</h3>
                    {Object.entries(voiceEvaluation.synthetic.languages).map(([language, score]) => <Fraction key={language} label={language} value={score} />)}
                  </div>
                </div>
              </section>
            </div>
            <section className={`${css.card} ${css.experiences} ${css.reveal}`}>
              <div className={css.cardHead}><div><h2>Validated experience evidence</h2>
                <p>Recent validated outcomes. Select one to inspect its source event and observed labels.</p></div>
                <Tag kind="recorded">{fmt(experiences.filter(item => item.status === 'validated').length)} in recent evidence</Tag></div>
              {experiences.filter(item => item.status === 'validated').length ? <ul>{experiences.filter(item => item.status === 'validated')
                .map(item => <li key={item.id}><button aria-expanded={detail?.id === item.id} onClick={() => setDetail(detail?.id === item.id ? null : item)}>
                  {item.task.replaceAll('_', ' ')} · {sourceName(item.source)}</button></li>)}</ul> :
                <p className={css.empty}>{summary ? 'No validated experiences in recent evidence.' : 'Awaiting scoped evidence.'}</p>}
              {detail && <dl key={detail.id}><dt>Source event</dt><dd><code>{detail.evidence}</code></dd><dt>Feature version</dt><dd>{detail.version}</dd>
                <dt>Observed outcome</dt><dd><code>{JSON.stringify(detail.labels)}</code></dd></dl>}
            </section>
            <p className={css.note} style={{ marginTop: 12 }}>Refreshed {when(health?.checkedAt, 'relative')} · counts refresh every four seconds while this tab is visible.</p>
          </>}
          {section === 'training' && <TrainingLab />}
          {section === 'evolution' && <Evolution />}
          {section === 'memory' && <Explorer />}
          {section === 'digital-twin' && (operations && hotel ? <Operations /> : <DigitalTwin />)}
          {section === 'governance' && <Governance judge={judge} />}
        </div>
      </main>
    </div>
  </div>;
}
