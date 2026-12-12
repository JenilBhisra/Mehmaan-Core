'use client';

import { Fragment, useState } from 'react';
import { robotForRoom } from '../ROS2 Simulation/phase4b/routes';
import { chargeForOrder } from '../lib/billing';
import { orderPhase, orderStatus, type Order } from '../lib/operations';
import { displayOrderItems } from '../lib/order-details';
import { taskStatus } from '../lib/pal/service-orchestration';
import { departments } from '../lib/service-departments';
import { useStore } from '../lib/store';
import { dispatchStatus } from '../lib/worker-requests';
import { ChargeStatus, orderRef, timestamp } from './RoomBilling';
import styles from './reception-orders.module.css';

const availability = { AVAILABLE: 'Online', BUSY: 'Busy', OFFLINE: 'Offline' } as const;
const statusTone: Record<string, string> = {
  Queued: 'queued',
  'Waiting for assignment': 'waiting',
  'Needs Worker claim': 'waiting',
  'Awaiting payment choice': 'waiting',
  'Waiting for robot': 'robot',
  'Robot going to pickup': 'robot',
  'Out for delivery': 'robot',
  'En route': 'robot',
  'Awaiting collection': 'collection',
  'At room': 'collection',
  'Awaiting station handoff': 'collection',
  'Waiting for staff to load': 'collection',
  'Ready to load': 'collection',
  'Loading confirmed': 'progress',
  'Load confirmed · preparing departure': 'progress',
  'In progress': 'progress',
  Preparing: 'progress',
  Accepted: 'progress',
  Assigned: 'progress',
  Completed: 'complete',
  Delivered: 'complete',
  'Recovery required': 'recovery',
  Blocked: 'delayed',
};

function Status({ label }: { label: string }) {
  const tone = label.startsWith('Recovery needed') ? 'recovery' : statusTone[label];
  return <span className={styles.status} data-tone={tone}>{label}</span>;
}

function OrderReference({ id, label = orderRef(id) }: { id: string; label?: string }) {
  return <details className={styles.reference}>
    <summary title={id}>{label}</summary>
    <code>{id}</code>
  </details>;
}

function Orchestration() {
  const { serviceAnalytics, serviceWorkers } = useStore();
  if (!serviceAnalytics) return null;

  return <section className={styles.panel} aria-labelledby="orchestration-heading">
    <header className={styles.sectionHeading}><h2 id="orchestration-heading">Intelligent Service Orchestration</h2></header>
    <div className={styles.departments}>
      {serviceAnalytics.map(({ department, name, requests, completed, breached, averageMinutes }) => {
        const workers = serviceWorkers?.filter(worker => worker.department === department);
        return <section className={styles.department} data-department={department} key={department}>
          <h3>{name}</h3>
          <dl className={styles.metrics}>
            <div><dt>Total requests</dt><dd>{requests}</dd></div>
            <div><dt>Completed</dt><dd>{completed}</dd></div>
            <div><dt>Overdue</dt><dd>{breached}</dd></div>
          </dl>
          <div className={styles.workerLine}>
            <div>
              <h4>Worker availability</h4>
              {workers?.length ? <ul className={styles.workers}>{workers.map(worker =>
                <li key={worker.id}><span className={styles.workerDot} data-availability={worker.availability} />
                  {worker.id} <span className={styles.secondary}>{availability[worker.availability]}</span>
                </li>)}</ul> : <span className={styles.secondary}>No workers listed</span>}
            </div>
            {averageMinutes !== undefined && <span className={styles.secondary}>{averageMinutes.toFixed(1)} min average service</span>}
          </div>
        </section>;
      })}
    </div>
  </section>;
}

function DepartmentTaskRow({ order, grouped }: { order: Order; grouped: boolean }) {
  const { serviceWorkers, request } = useStore();
  const task = order.serviceTask!;
  const department = departments[task.department];
  const taskRef = order.id === `${task.parentId}-${task.department.toLowerCase()}`
    ? `${orderRef(task.parentId)}-${department.prefix}` : orderRef(order.id);
  const robotId = order.assignment?.robotId;
  return <tr className={styles.taskRow} data-grouped={grouped}>
    <th scope="row">
      <div className={styles.taskReference}>
        {!grouped && <strong>{order.room}</strong>}
        <OrderReference id={order.id} label={taskRef} />
        {!grouped && <OrderReference id={task.parentId} label={`Parent ${orderRef(task.parentId)}`} />}
      </div>
    </th>
    <td>
      <strong>{department.name}</strong>
      <div className={styles.meta}>{displayOrderItems(order)}</div>
      <div className={styles.meta}>Worker <span>{task.assignedTo ?? 'Unassigned'}</span></div>
      {robotId && <div className={styles.meta}>Robot <span>{robotId.replace(/^robot_/u, '')}</span></div>}
      {!task.acceptedAt && <label className={styles.assign}>
        Assign worker
        <select value={task.assignedTo ?? ''} onChange={event =>
          void request({ op: 'service-intervention', id: order.id, worker: event.target.value })}>
          <option value="" disabled>Unassigned</option>
          {serviceWorkers?.filter(worker => worker.department === task.department).map(worker =>
            <option key={worker.id} disabled={worker.availability === 'OFFLINE'} value={worker.id}>{worker.id}</option>)}
          {task.assignedTo && !serviceWorkers?.some(worker => worker.department === task.department && worker.id === task.assignedTo) &&
            <option value={task.assignedTo} disabled>{task.assignedTo}</option>}
        </select>
      </label>}
    </td>
    <td><Status label={taskStatus(order)} /></td>
    <td>
      <span>{order.eta}</span>
      <div className={styles.meta}>Due <time dateTime={task.dueAt}>{timestamp(task.dueAt)} IST</time></div>
      {task.breachedAt ? <div className={styles.deadline} role="status">Service deadline exceeded</div> :
        task.warnedAt && <div className={styles.deadlineWarning} role="status">Service deadline approaching</div>}
    </td>
    <td><span className={styles.secondary}>Parent order billing</span></td>
  </tr>;
}

export default function ReceptionOrders({ stockOrder, onShowAll }: { stockOrder: string | null; onShowAll: () => void }) {
  const { state, workerRequests, robotStatuses } = useStore();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const orders = state.orders.filter(order => !stockOrder || order.id === stockOrder ||
    order.serviceTask?.parentId === stockOrder).reverse();
  const parentIds = new Set(orders.filter(order => !order.serviceTask).map(order => order.id));
  const tasks = new Map<string, Order[]>();
  const orderRows = orders.filter(order => {
    const parentId = order.serviceTask?.parentId;
    if (!parentId || !parentIds.has(parentId)) return true;
    const group = tasks.get(parentId) ?? [];
    group.push(order);
    tasks.set(parentId, group);
    return false;
  });

  return <div className={styles.page}>
    <header className={styles.overview}>
      <h1>Orders</h1>
      <p>Monitor guest requests, coordinate service teams and track deliveries.</p>
    </header>
    <Orchestration />
    <section className={styles.panel} aria-labelledby="order-directory-heading">
      <header className={styles.sectionHeading}>
        <h2 id="order-directory-heading">Order directory</h2>
        {stockOrder && <button className={styles.showAll} type="button" onClick={onShowAll}>Show all orders</button>}
      </header>
      {orderRows.length > 0 && <p className={styles.scrollHint}>Scroll across to see phase, ETA and payment.</p>}
      {orderRows.length ? <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Orders table">
        <table className={styles.table} aria-labelledby="order-directory-heading">
          <thead><tr><th scope="col">Room</th><th scope="col">Items</th><th scope="col">Phase</th><th scope="col">ETA</th><th scope="col">Payment</th></tr></thead>
          {orderRows.map(order => {
            if (order.serviceTask) return <tbody key={order.id}><DepartmentTaskRow order={order} grouped={false} /></tbody>;
            const children = tasks.get(order.id) ?? [];
            const isOpen = expanded.has(order.id);
            const charge = chargeForOrder(state.billing, order.id);
            const delivery = workerRequests.find(row => row.type === 'order' && row.id === order.id);
            const phase = charge?.status === 'choice' ? 'Awaiting payment choice'
              : delivery?.type === 'order' && orderPhase(order.phase) === 'QUEUED'
                ? dispatchStatus(delivery, robotStatuses.find(robot => robot.id === robotForRoom(delivery.room)))
                : orderStatus(order);
            return <Fragment key={order.id}>
              <tbody><tr>
                <th scope="row"><strong>{order.room}</strong><OrderReference id={order.id} /></th>
                <td>
                  <strong>{displayOrderItems(order)}</strong>
                  {order.serviceProgress?.length ? <ul className={styles.summaries}>
                    {order.serviceProgress.map(task => <li key={task.id}>
                      {departments[task.department].name} <Status label={task.status} />
                      {task.delayed && <span className={styles.status} data-tone="delayed">Delayed</span>}
                    </li>)}
                  </ul> : null}
                  {children.length > 0 && <button className={styles.disclosure} type="button"
                    aria-expanded={isOpen} aria-controls={`tasks-${order.id}`} onClick={() => setExpanded(previous => {
                      const next = new Set(previous);
                      if (next.has(order.id)) next.delete(order.id);
                      else next.add(order.id);
                      return next;
                    })}>
                    <span aria-hidden="true" />{children.length} department {children.length === 1 ? 'task' : 'tasks'}
                  </button>}
                </td>
                <td><Status label={phase} /></td>
                <td>{order.eta}</td>
                <td>{charge ? <ChargeStatus charge={charge} billing={state.billing} /> :
                  order.total === 0 && order.stayId ? <span className={styles.status}>Complimentary</span> :
                    <span className={styles.secondary}>Historical order</span>}</td>
              </tr></tbody>
              {children.length > 0 && <tbody id={`tasks-${order.id}`} hidden={!isOpen} className={styles.taskGroup}>
                {isOpen && children.map(child => <DepartmentTaskRow key={child.id} order={child} grouped />)}
              </tbody>}
            </Fragment>;
          })}
        </table>
      </div> : <p role="status" className={styles.empty}>No orders yet.</p>}
    </section>
  </div>;
}
