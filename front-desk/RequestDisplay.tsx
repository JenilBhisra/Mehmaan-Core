import { orderRef } from './RoomBilling';
import styles from './reception-orders.module.css';

const statusTone: Record<string, string> = {
  Waiting: 'queued',
  Claimed: 'progress',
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

export function RequestStatus({ label }: { label: string }) {
  const tone = label.startsWith('Recovery needed') ? 'recovery' : statusTone[label];
  return <span className={styles.status} data-tone={tone}>{label}</span>;
}

export function OrderReference({ id, label = orderRef(id) }: { id: string; label?: string }) {
  return <details className={styles.reference}>
    <summary title={id}>{label}</summary>
    <code>{id}</code>
  </details>;
}
