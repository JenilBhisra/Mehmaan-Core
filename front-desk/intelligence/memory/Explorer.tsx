'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MemoryRow } from '../../../lib/intelligence/memory/contracts';
import { memoryRequest, type MemoryView } from './client';
import { colors, mountGraph, title } from './graph';
import Teaching from './Teaching';
import css from './explorer.module.css';
import { Num, Pill, Tag, statusTone, when } from '../ui';
import { readCore } from '../useActivity';
import type { Summary } from '../contracts';

const api = '/api/core/memory';
const date = (value: string | null) => value ? new Date(value).toLocaleString() : 'No retrieval recorded';
function fields(row: MemoryRow): [string, [string, ReactNode][]][] {
  return [
    ['Identity', [['Memory ID', row.id], ['Type', row.type], ['Version', row.version], ['Source', row.source]]],
    ['Review and consent', [['Review', row.review_status], ['Confidence basis', String(row.evidence.basis ?? 'Insufficient evidence')],
      ['Consent scope', row.consent_basis.replaceAll('_', ' ')]]],
    ['Lifecycle', [['Created', date(row.created_at)], ['Updated', date(row.updated_at)], ['Expires', date(row.expires_at)],
      ['Last retrieved', date(row.last_retrieved_at)]]],
    ['Retrieval', [['Retrieval reason', row.retrieval_reason ?? 'No retrieval evidence'], ['Related activity', row.related_event ?? 'No linked activity']]],
    ['Recorded content', [['Content', <pre key="content">{JSON.stringify(row.content, null, 2)}</pre>],
      ['Evidence', <pre key="evidence">{JSON.stringify(row.evidence, null, 2)}</pre>]]],
  ];
}

export default function Explorer() {
  const [view, setView] = useState<MemoryView>();
  const [lifecycle, setLifecycle] = useState<Summary['lifecycle']>();
  const [activeMemory, setActiveMemory] = useState<Summary['activeStayMemory']>();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState('');
  const [hover, setHover] = useState('');
  const [webgl, setWebgl] = useState(true);
  const [expanded, setExpanded] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const element = useRef<HTMLDivElement>(null);
  const renderer = useRef<ReturnType<typeof mountGraph> | undefined>(undefined);
  const hasMemories = Boolean(view?.memories.length);
  const controller = useRef<AbortController | undefined>(undefined);
  const refresh = useCallback(async (id?: string) => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    try {
      const [data, summary] = await Promise.all([
        memoryRequest<MemoryView>(api, undefined, abort.signal),
        readCore<Summary>('summary', abort.signal).catch(() => undefined),
      ]);
      if (abort.signal.aborted) return;
      setView(data);
      setLifecycle(summary?.lifecycle);
      setActiveMemory(summary?.activeStayMemory);
      if (id) setSelected(id);
      setError('');
    } catch (error) { if (!abort.signal.aborted) setError((error as Error).message); }
  }, []);
  useEffect(() => {
    const launch = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 4500);
    return () => { clearTimeout(launch); clearInterval(timer); controller.current?.abort(); };
  }, [refresh]);
  useEffect(() => {
    const host = element.current;
    if (!host || !hasMemories) return;
    try {
      renderer.current = mountGraph(host, setSelected, setHover, () => setWebgl(false));
    } catch {
      queueMicrotask(() => setWebgl(false));
    }
    return () => { renderer.current?.dispose(); renderer.current = undefined; };
  }, [hasMemories]);
  const visible = useMemo(() => (view?.memories ?? []).filter(row => (!filter || row.type === filter) &&
    `${title(row)} ${row.id} ${JSON.stringify(row.content)}`.toLowerCase().includes(query.trim().toLowerCase())), [view, filter, query]);
  useEffect(() => { renderer.current?.update(visible, expanded); }, [visible, expanded]);
  useEffect(() => { if (view) renderer.current?.observe(view.memories); }, [view]);
  useEffect(() => { renderer.current?.select(selected, true); }, [selected]);
  const detail = visible.find(row => row.id === selected);
  async function remove(id: string) {
    setBusy(true);
    try { await memoryRequest(api, { op: 'delete', id }); setSelected(''); await refresh(); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  const typeCounts = [...new Set(view?.memories.map(row => row.type))].map(type => [type, visible.filter(row => row.type === type).length] as const);
  return <div className={css.explorer}>
    <section className={css.panel} aria-label="Stay memory lifecycle">
      <div className={css.head}><div><h2>Stay memory lifecycle</h2>
        <p className={css.subtle}>Aggregate guest stay memory for this scope. Counts only: no guest content is shown here, and it is separate from the teaching graph below.</p></div>
        <Tag kind="recorded">Aggregate stay memory</Tag></div>
      {activeMemory && <dl className={css.kpis}>
        <div><dt>Active stay memory records</dt><dd><Num value={activeMemory.records} /></dd><small>Unexpired preference, feedback and correction records</small></div>
        <div><dt>Stays with personalization consent</dt><dd><Num value={activeMemory.consented} /></dd><small>Stays, not records · consent enables stay memory</small></div>
        <div><dt>Next memory expiry</dt><dd className={css.dateValue}>{activeMemory.next_expiry ? when(activeMemory.next_expiry, 'relative') : 'None scheduled'}</dd>
          <small>{activeMemory.next_expiry ? date(activeMemory.next_expiry) : 'No unexpired stay memory'}</small></div>
      </dl>}
      {!activeMemory && <p className={css.subtle}>{lifecycle === undefined ? 'Loading stay memory…' : 'No active stay memory summary returned for this scope.'}</p>}
      <div className={css.cleanup}>{(lifecycle ?? []).map(row => <div key={row.status}>
        <Pill tone={statusTone(row.status)}>{row.status}</Pill><strong>{row.status} · {row.count}</strong><p className={css.subtle}>Latest {date(row.updated)}</p>
      </div>)}</div>
      {lifecycle?.length === 0 && <p className={css.subtle}>No stay cleanup recorded in this scope.</p>}
    </section>
    <div className={css.split}>
      <section className={`${css.panel} ${css.vault}`} aria-label="Scoped memory graph">
        <div className={css.head}><div><h2>Teaching memory graph</h2>
          <p className={css.subtle}>Synthetic sandbox records from Teach the Brain. Each record links to the scope root; evidence links show supporting activity.</p></div>
          <Tag kind="synthetic">Synthetic teaching scope</Tag></div>
        <div className={css.toolbar}>
          <label className={css.input}>Search memories<input value={query} placeholder="Item, correction, ID…" onChange={event => setQuery(event.target.value)} /></label>
          <label>Type<select value={filter} onChange={event => setFilter(event.target.value)}><option value="">All types</option>
            {[...new Set(view?.memories.map(row => row.type))].map(type => <option key={type}>{type}</option>)}</select></label>
          {webgl && hasMemories && <><button type="button" onClick={() => renderer.current?.reset()}>Reset camera</button>
            <button type="button" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>Evidence links</button>
            {typeof document !== 'undefined' && document.fullscreenEnabled && <button type="button"
              onClick={() => void element.current?.parentElement?.requestFullscreen().catch(() => undefined)}>Fullscreen</button>}</>}
        </div>
        {view && <p className={css.count}>{visible.length} records · Synthetic teaching scope</p>}
        {typeCounts.length > 0 && <ul className={css.typeKey} aria-label="Memory types">{typeCounts.map(([type, count]) =>
          <li key={type}><i style={{ background: colors[type] }} />{type}<b>{count}</b></li>)}
          {expanded && <li><i style={{ background: colors.evidence }} />evidence link</li>}</ul>}
        <div className={css.graph} hidden={!webgl || !visible.length}>
          <div ref={element} className={css.canvasHost} />
          {hover && <span className={css.hover}>{hover}</span>}
        </div>
        {!webgl && hasMemories && <p className={css.subtle}>WebGL 2 is unavailable. The memory list opens the same evidence records.</p>}
        <div className={css.list} aria-label="Keyboard-accessible memory list">
          {visible.map(row => <button type="button" aria-pressed={selected === row.id} onClick={() => setSelected(row.id)} key={row.id}>
            <span className={css.legend}><i style={{ background: colors[row.type] }} />{row.type}</span>{title(row)}
          </button>)}
        </div>
        {!visible.length && <p className={css.subtle}>{view ? 'No records match this view.' : 'Loading scoped memories…'}</p>}
      </section>
      <aside className={`${css.panel} ${css.inspector}`} aria-label="Memory evidence inspector">
        <h2>Evidence inspector</h2>
        {detail ? <div key={detail.id} className={css.inspected}><h3><i style={{ background: colors[detail.type] }} />{title(detail)}</h3>
          <div className={css.badges}><Pill tone={statusTone(detail.review_status)}>{detail.review_status}</Pill><Pill tone="neutral">v{detail.version}</Pill>
            <Pill tone={detail.expires_at ? 'warn' : 'neutral'}>{detail.expires_at ? 'Expires ' + when(detail.expires_at, 'relative') : 'No expiry'}</Pill></div>
          {fields(detail).map(([group, rows]) => <div key={group} className={css.group}><h4>{group}</h4>
            <dl className={css.fields}>{rows.map(([key, value]) =>
              <div key={key} style={{ display: 'contents' }}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></div>)}
          {['preference', 'procedural'].includes(detail.type) &&
            <button className={css.danger} disabled={busy} type="button" onClick={() => void remove(detail.id)}>Delete memory</button>}</div> :
          <div className={css.placeholder}><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="6" /><circle cx="10" cy="12" r="3.5" /><circle cx="38" cy="14" r="3.5" />
            <circle cx="36" cy="38" r="3.5" /><path d="M13 14l6 6M35 16l-6 5M34 35l-6-6" /></svg>
            <p className={css.subtle}>Select a record in the graph or memory list.</p></div>}
        {error && <p className={css.error} role="status">{error}</p>}
      </aside>
    </div>
    {view && <Teaching catalog={view.catalog} refresh={id => void refresh(id)} />}
  </div>;
}
