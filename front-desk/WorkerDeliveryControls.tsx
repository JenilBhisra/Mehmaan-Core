'use client';

import { robotForRoom } from '../ROS2 Simulation/phase4b/routes';
import Link from 'next/link';
import { useState } from 'react';
import { useStore } from '../lib/store';
import { dispatchStatus, type WorkerRequest } from '../lib/worker-requests';
import theme from '../app/landing/landing.module.css';
import { RequestStatus } from './RequestDisplay';
import styles from './worker-fleet.module.css';

type OrderRequest = Extract<WorkerRequest, { type: 'order' }>;

export function WorkerDeliveryControls({ order }: { order: OrderRequest }) {
  const { state, dispatch, robotStatuses } = useStore();
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const { delivery } = order;
  const groundFloorRobot = robotForRoom(order.room);
  const robot = robotStatuses.find(r => r.id === groundFloorRobot);

  async function apply(action: () => Promise<boolean>) {
    setBusy(true);
    setIssue('');
    if (!(await action())) setIssue('The robot or request has changed. Check its status and try again.');
    setBusy(false);
  }

  if (state.hotelSimulation && groundFloorRobot) {
    return <div className="ops-delivery-actions">
      <p>{dispatchStatus(order, robot)}</p>
      <Link prefetch={false} href={'/simulation/staff?order=' + encodeURIComponent(order.id)}>Open Room {order.room} simulation</Link>
      {!order.service && !delivery && order.status === 'Claimed' && <button className="btn btn-primary" type="button"
        disabled={busy || !!order.issue || order.paymentPending || !robot?.available}
        onClick={() => void apply(() => dispatch({ type: 'ASSIGN_ORDER', id: order.id,
          robotId: groundFloorRobot, missionId: crypto.randomUUID() }))}>Assign delivery robot</button>}
      {order.service && delivery?.binOpen && !delivery.loadConfirmed && delivery.phase === 'COLLECTING' && !delivery.interrupted &&
        <button className="btn btn-primary" type="button" disabled={busy || Boolean(order.issue)}
          onClick={() => void apply(() => dispatch({ type: 'CONFIRM_LOAD', id: order.id, missionId: delivery.id }))}>Confirm loading</button>}
      {issue && <p role="alert">{issue}</p>}
    </div>;
  }
  return <p>{dispatchStatus(order, robot)}</p>;
}

export function WorkerDeliveryRecovery({ order }: { order: OrderRequest }) {
  const { dispatch } = useStore();
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState(false);
  const { delivery } = order;
  if (!delivery?.interrupted) return null;
  const missionId = delivery.id;

  async function recover(delivered = false) {
    setBusy(true);
    setIssue(!(await dispatch({ type: 'RECOVER_ORDER', id: order.id, missionId, delivered })));
    setBusy(false);
  }

  const lastStatus = delivery.label.replace(/^Recovery needed · last status /u, '');
  return <article className={styles.exception} id={`worker-request-${order.id}`} tabIndex={-1}>
    <div className={styles.description}>
      <h3>Room {order.room}</h3>
      <RequestStatus label="Recovery needed" />
      <p>Last known status · {lastStatus}</p>
    </div>
    <div className={styles.actions}>
      {delivery.phase === 'ARRIVED' && <button type="button" className={`${theme.button} ${theme.primary}`} disabled={busy}
        onClick={() => void recover(true)}>Record items collected</button>}
      <button type="button" className={theme.button} disabled={busy} onClick={() => void recover()}>Clear interrupted assignment</button>
    </div>
    {issue && <p role="alert">The delivery has changed. Check its current status and try again.</p>}
  </article>;
}
