import { Icon } from '../app/landing/Icon';
import { workerRequestNeedsAttention, type WorkerRequest } from '../lib/worker-requests';
import { OrderReference, RequestStatus } from './RequestDisplay';
import { describeRequest, requestAnchor } from './WorkerRequestQueue';
import orders from './reception-orders.module.css';
import queue from './worker-request-queue.module.css';
import styles from './worker-records.module.css';

export default function WorkerCompleted({ rows, workerId, zone, unavailable, status }: {
  rows: WorkerRequest[]; workerId: string; zone?: string; unavailable: boolean; status: (row: WorkerRequest) => string;
}) {
  const completed = rows.filter(row => row.status === 'Completed').length;
  const format = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: zone });
  return <div className={`${orders.page} ${queue.page} ${styles.page}`}>
    <div>
      <header className={orders.overview}><h1>Completed</h1><p>Review completed and cancelled service requests.</p></header>
      {rows.length > 0 && <dl className={`${queue.metrics} ${styles.completedMetrics}`} aria-label="Closed request totals">
        <div><dt>Completed</dt><dd>{completed}</dd></div>
        <div><dt>Cancelled</dt><dd>{rows.length - completed}</dd></div>
      </dl>}
    </div>
    {rows.length ? <section className={`${orders.panel} ${queue.directory} ${styles.completedDirectory}`} aria-labelledby="completed-directory">
      <header className={orders.sectionHeading}><h2 id="completed-directory">Request history</h2></header>
      <table className={`${orders.table} ${queue.table}`} aria-labelledby="completed-directory" role="table">
        <thead role="rowgroup"><tr role="row">
          <th scope="col">Room</th><th scope="col">Request</th><th scope="col">Completed at</th>
          <th scope="col">Status</th><th scope="col">Worker</th><th scope="col">Elapsed time</th>
        </tr></thead>
        <tbody role="rowgroup">{rows.map(row => {
          const finishedAt = row.status === 'Completed' ? (row.type === 'service' ? row.resolution?.resolvedAt : row.service?.completedAt) : undefined;
          const minutes = finishedAt ? Math.floor((Date.parse(finishedAt) - Date.parse(row.createdAt)) / 60_000) : NaN;
          const elapsed = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` :
            minutes >= 1 ? `${minutes} min` : minutes === 0 ? '< 1 min' : '—';
          const detail = status(row);
          return <tr role="row" key={`${row.type}:${row.id}`} id={requestAnchor(row.id)} tabIndex={-1}>
            <th scope="row" role="rowheader"><strong>{row.room}</strong></th>
            <td role="cell"><strong>{describeRequest(row)}</strong>
              {row.type === 'service' && workerRequestNeedsAttention(row) &&
                <small className={queue.deadline} data-breached="true">{row.urgency === 'emergency' ? 'Emergency' : 'High urgency'}</small>}
              {row.type === 'service' && row.access?.mode === 'awaiting-guest' &&
                <p>Do not visit until the guest gives permission. {row.access.instruction}</p>}
              {row.type === 'service' && row.access?.mode === 'guest-cleared' && <p>The guest has cleared the access restriction.</p>}
              {row.type === 'service' && row.resolution && <p>{row.resolution.note}</p>}
              <OrderReference id={row.id} label={`${row.type === 'order' ? 'Order' : 'Request'} ${row.id.slice(0, 8)}`} />
            </td>
            <td role="cell"><span className={queue.mobileLabel} aria-hidden="true">Completed at</span>
              {finishedAt && Number.isFinite(Date.parse(finishedAt)) ? <time dateTime={finishedAt}>{format.format(new Date(finishedAt))}</time> : '—'}
            </td>
            <td role="cell"><RequestStatus label={row.status} />{detail !== row.status && <small className={queue.deadline}>{detail}</small>}</td>
            <td role="cell"><span className={queue.mobileLabel} aria-hidden="true">Worker</span>{row.claimedBy === workerId ? 'You' : row.claimedBy ?? '—'}</td>
            <td role="cell"><span className={queue.mobileLabel} aria-hidden="true">Elapsed time</span>{elapsed}</td>
          </tr>;
        })}</tbody>
      </table>
    </section> : !unavailable && <section className={`${orders.panel} ${styles.emptyCompleted}`} aria-labelledby="completed-empty">
      <Icon name="check-circle" />
      <h2 id="completed-empty">No completed requests yet.</h2>
      <p>Completed and cancelled service requests will appear here.</p>
    </section>}
  </div>;
}
