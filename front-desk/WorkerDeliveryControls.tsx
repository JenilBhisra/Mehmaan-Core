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
  const routeRobot = robotForRoom(order.room);
  const robot = robotStatuses.find(r => r.id === routeRobot);
  const simulationRobot = state.hotelSimulation ? routeRobot : undefined;
  const showLoad = !delivery?.loadConfirmed && (order.status === 'Claimed' || delivery?.phase === 'COLLECTING');
  const prepared = !order.service || Boolean(order.service.preparedAt || order.service.readyAt);
  const canStartSimulated = state.simulatedDeliveries && routeRobot && !delivery && prepared && robot?.available;
  const canConfirmLive = Boolean(simulationRobot) && delivery?.phase === 'COLLECTING' &&
    delivery.binOpen && !delivery.interrupted;
  const canConfirmLoad = !order.paymentPending && !order.issue && (canStartSimulated || canConfirmLive);

  async function apply(action: () => Promise<boolean>) {
    setBusy(true);
    setIssue('');
    if (!(await action())) setIssue('The robot or request has changed. Check its status and try again.');
    setBusy(false);
  }

  return <div className="ops-delivery-actions">
    <p>{dispatchStatus(order, robot)}</p>
    {simulationRobot && <Link prefetch={false} href={'/simulation/staff?order=' + encodeURIComponent(order.id)}>Open Room {order.room} simulation</Link>}
    {simulationRobot && !order.service && !delivery && order.status === 'Claimed' && <button className="btn btn-primary" type="button"
      disabled={busy || !!order.issue || order.paymentPending || !robot?.available}
      onClick={() => void apply(() => dispatch({ type: 'ASSIGN_ORDER', id: order.id,
        robotId: simulationRobot, missionId: crypto.randomUUID() }))}>Assign delivery robot</button>}
    {showLoad && <>
      <button className="btn btn-primary" type="button" disabled={busy || !canConfirmLoad}
        onClick={() => {
          if (!canConfirmLoad) return;
          if (canStartSimulated) void apply(() => dispatch({ type: 'START_SIMULATED_DELIVERY', id: order.id }));
          else if (delivery) void apply(() => dispatch({ type: 'CONFIRM_LOAD', id: order.id, missionId: delivery.id }));
        }}>Confirm bin loaded</button>
      {state.simulatedDeliveries && !prepared && <small>Mark preparation complete before loading the bin.</small>}
      {state.simulatedDeliveries && prepared && routeRobot && !robot?.available && <small>Wait for the robot to return to pickup.</small>}
      {!state.hotelSimulation && !state.simulatedDeliveries && <small>Live robot simulation is off. Loading confirmation requires an open bin at pickup.</small>}
    </>}
    {issue && <p role="alert">{issue}</p>}
  </div>;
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
