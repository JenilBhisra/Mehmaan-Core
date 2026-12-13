'use client';

import { Icon } from '../app/landing/Icon';
import { workerRequestNeedsAttention, type WorkerRequest } from '../lib/worker-requests';
import Housekeeping from './Housekeeping';
import { OrderReference, RequestStatus } from './RequestDisplay';
import orders from './reception-orders.module.css';
import styles from './worker-request-queue.module.css';

export const queueFilters = { all: 'All requests', waiting: 'Waiting', mine: 'Mine', attention: 'Needs attention' } as const;
export type QueueFilter = keyof typeof queueFilters;
const metrics = ['waiting', 'mine', 'attention'] as const;

export function requestAnchor(id: string) {
  return `worker-request-${id}`;
}

function timeWaiting(createdAt: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(createdAt)) / 60_000));
  if (!Number.isFinite(minutes)) return 'Unknown';
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function describeRequest(row: WorkerRequest) {
  if (row.type === 'service') return row.relatedOrderId ? `${row.description} · Order ${row.relatedOrderId.slice(0, 8)}` : row.description;
  const items = row.items.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ');
  return row.preferences?.length ? `${items} · Preferences: ${row.preferences.map(({ text }) => text).join(', ')}` : items;
}

function DeadlineNotice({ row }: { row: WorkerRequest }) {
  const service = row.type === 'order' ? row.service : undefined;
  if (!service) return null;
  const due = new Date(service.dueAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return <small className={styles.deadline} data-warning={Boolean(service.warnedAt)} data-breached={Boolean(service.breachedAt)}>
    {service.breachedAt ? 'Service deadline exceeded' : service.warnedAt ? 'Service deadline approaching' :
      <time dateTime={service.dueAt}>Due {due}</time>}
  </small>;
}

export default function WorkerRequestQueue({
  rows, counts, filter, query, setFilter, setQuery, now, workerId, hasRequests, status, claimDisabled, claim, open,
}: {
  rows: WorkerRequest[];
  counts: Record<(typeof metrics)[number], number>;
  filter: QueueFilter;
  query: string;
  setFilter: (filter: QueueFilter) => void;
  setQuery: (query: string) => void;
  now: number;
  workerId: string;
  hasRequests: boolean;
  status: (row: WorkerRequest) => string;
  claimDisabled: (row: WorkerRequest) => boolean;
  claim: (row: WorkerRequest) => void;
  open: (id: string) => void;
}) {
  return <div className={`${orders.page} ${styles.page}`}>
    <section aria-labelledby="worker-queue-heading">
      <header className={orders.overview}>
        <h1 id="worker-queue-heading">Request Queue</h1>
        <p>Manage incoming guest requests and assigned services.</p>
      </header>
      <dl className={styles.metrics} aria-label="Request totals" data-attention={counts.attention > 0}>
        {metrics.map(key => <div key={key}><dt>{queueFilters[key]}</dt><dd>{counts[key]}</dd></div>)}
      </dl>
    </section>
    <section className={`${orders.panel} ${styles.directory}`} aria-labelledby="worker-request-directory">
      <header className={`${orders.sectionHeading} ${styles.toolbar}`}>
        <h2 id="worker-request-directory">Request directory</h2>
        <div className={styles.filters}>
          <div>
            <label htmlFor="worker-request-search">Search requests</label>
            <div className={styles.search}><Icon name="search" />
              <input id="worker-request-search" type="search" placeholder="Room, item, or reference" value={query}
                onChange={event => setQuery(event.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="worker-request-filter">Show</label>
            <select id="worker-request-filter" value={filter} onChange={event => setFilter(event.target.value as QueueFilter)}>
              {Object.entries(queueFilters).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </div>
        </div>
      </header>
      {rows.length ? <table className={`${orders.table} ${styles.table}`} aria-labelledby="worker-request-directory" role="table">
        <thead role="rowgroup"><tr role="row">
          <th scope="col">Room</th><th scope="col">Request</th><th scope="col">Waiting</th>
          <th scope="col">Status</th><th scope="col">Worker</th><th scope="col">Action</th>
        </tr></thead>
        <tbody role="rowgroup">{rows.map(row => {
          const attention = workerRequestNeedsAttention(row);
          const mine = row.claimedBy === workerId;
          const assigned = row.claimedBy ?? (row.type === 'order' ? row.service?.assignedTo : undefined);
          return <tr role="row" key={`${row.type}:${row.id}`} id={requestAnchor(row.id)} tabIndex={-1}>
            <th scope="row" role="rowheader"><strong>{row.room}</strong></th>
            <td role="cell"><strong>{describeRequest(row)}</strong>
              {row.type === 'service' && attention &&
                <small className={styles.deadline} data-breached="true">{row.urgency === 'emergency' ? 'Emergency' : 'High urgency'}</small>}
              {row.type === 'service' && row.access?.mode === 'awaiting-guest' &&
                <p>Do not visit until the guest gives permission. {row.access.instruction}</p>}
              {row.type === 'service' && row.access?.mode === 'guest-cleared' && <p>The guest has cleared the access restriction.</p>}
              {row.type === 'service' && row.resolution && <p>{row.resolution.note}</p>}
              <OrderReference id={row.id} label={`${row.type === 'order' ? 'Order' : 'Request'} ${row.id.slice(0, 8)}`} />
            </td>
            <td role="cell"><span className={styles.mobileLabel} aria-hidden="true">Waiting</span>{timeWaiting(row.createdAt, now)}</td>
            <td role="cell"><RequestStatus label={status(row)} /><DeadlineNotice row={row} /></td>
            <td role="cell"><span className={styles.mobileLabel} aria-hidden="true">Worker</span>{assigned === workerId ? 'You' : assigned ?? '—'}</td>
            <td role="cell">
              {row.status === 'Waiting' ? <button type="button" className={styles.action} data-priority={attention}
                disabled={claimDisabled(row)} onClick={() => claim(row)}>Claim request<Icon name="arrow" /></button> :
                mine && <button type="button" className={styles.action} data-priority={attention} onClick={() => open(row.id)}>Open request<Icon name="arrow" /></button>}
            </td>
          </tr>;
        })}</tbody>
      </table> : <p className={styles.empty} role="status">{hasRequests ? 'No requests match these filters.' : 'No open requests.'}</p>}
    </section>
    <Housekeeping compact />
  </div>;
}
