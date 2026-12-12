import { randomUUID } from 'node:crypto';
import { hotelEnabled } from '../../ROS2 Simulation/phase2/server';
import { robotForRoom } from '../../ROS2 Simulation/phase4b/routes';
import { canDispatch, storeReducer, type Order, type StoreState } from '../operations';
import type { RecordState } from './database';
import { hotelAccess } from './hotel-mode';
import { advanceServiceTask } from './service-orchestration';

const travelMs = 10000;

export function simulatedDeliveriesEnabled() {
  return hotelAccess() && !hotelEnabled() &&
    (process.env.MEHMAAN_SIMULATED_DELIVERIES ?? (process.env.NODE_ENV === 'development' ? '1' : '0')) === '1';
}

export function startSimulatedDelivery(state: StoreState, order: Order, worker: string, now = Date.now()) {
  const robotId = robotForRoom(order.room);
  if (!simulatedDeliveriesEnabled() || !robotId || order.claimedBy !== worker ||
      !order.stayId || state.billing?.stays[order.stayRoom ?? order.room]?.id !== order.stayId ||
      state.workerAvailability?.[worker] === 'OFFLINE') return state;

  const ready = order.serviceTask && !order.serviceTask.readyAt
    ? advanceServiceTask(state, worker, order.id, 'handoff', new Date(now).toISOString()) : state;
  const prepared = ready.orders.find(row => row.id === order.id)!;
  if (!canDispatch(ready, prepared, true)) return state;
  const missionId = randomUUID();
  const reserved = storeReducer(ready, { type: 'ASSIGN_ORDER', id: order.id, robotId, missionId, owner: 'simulated' });
  if (reserved === ready) return state;
  const launched = storeReducer(reserved, { type: 'SYNC_MISSION', id: order.id, robotId, missionId,
    phase: 'EN_ROUTE', progress: 0, atDesk: false, binOpen: false });
  return { ...launched, orders: launched.orders.map(row => row.id === order.id && row.assignment ? {
    ...row, loadedBy: worker, assignment: { ...row.assignment, loadConfirmed: true, loadedBy: worker },
    simulatedDelivery: { legStartedAt: now },
  } : row) };
}

export function collectSimulatedDelivery(state: StoreState, order: Order, missionId: string, actor: string, now: number) {
  const assignment = order.assignment;
  if (!assignment || assignment.id !== missionId || assignment.interrupted || !assignment.binOpen) return state;
  const acknowledged = storeReducer(state, { type: 'CONFIRM_HANDOVER', id: order.id, missionId, actor });
  if (acknowledged === state) return state;
  const returning = storeReducer(acknowledged, { type: 'SYNC_MISSION', id: order.id, missionId, robotId: assignment.robotId,
    phase: 'RETURNING', progress: 0, atDesk: false, binOpen: false, collected: true });
  return { ...returning, orders: returning.orders.map(row => row.id === order.id
    ? { ...row, simulatedDelivery: { legStartedAt: now } } : row) };
}

export function simulatedTravelProgress(order: Order, now = Date.now()) {
  const start = order.simulatedDelivery?.legStartedAt;
  return start === undefined ? 0 : Math.max(0, Math.min(100, Math.floor((now - start) * 100 / travelMs)));
}

export function simulatedTransitionDue(order: Order, now = Date.now()) {
  return Boolean(order.assignment && !order.assignment.interrupted &&
    ['EN_ROUTE', 'RETURNING'].includes(order.phase) && simulatedTravelProgress(order, now) === 100);
}

export function advanceSimulatedDeliveries(doc: RecordState, now = Date.now()) {
  const previous = doc.state;
  for (const order of previous.orders) {
    const assignment = order.assignment;
    if (!assignment || !simulatedTransitionDue(order, now)) continue;
    const returning = order.phase === 'RETURNING';
    doc.state = storeReducer(doc.state, { type: 'SYNC_MISSION', id: order.id, missionId: assignment.id,
      robotId: assignment.robotId, phase: returning ? 'DONE' : 'ARRIVED',
      progress: 100, atDesk: returning, binOpen: !returning });
  }
  if (doc.state !== previous) doc.revision++;
}
