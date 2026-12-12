import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import type { WorkerRequest } from '../lib/worker-requests';
import { WorkerDeliveryControls } from './WorkerDeliveryControls';

const store = {
  state: { hotelSimulation: false, simulatedDeliveries: false },
  robotStatuses: [{ id: 'robot_1', available: true }],
  dispatch: vi.fn(),
};
vi.mock('../lib/store', () => ({ useStore: () => store }));

const claimed: Extract<WorkerRequest, { type: 'order' }> = {
  type: 'order', id: 'order-101', room: '101', createdAt: '2026-12-12T00:00:00Z',
  status: 'Claimed', claimedBy: 'worker', items: [], hasRoute: false, paymentPending: false,
};

beforeEach(() => {
  store.state.hotelSimulation = false;
  store.state.simulatedDeliveries = false;
  store.robotStatuses[0].available = true;
});

test('shows a disabled loading control for a claimed order in the web-only hotel', () => {
  const markup = renderToStaticMarkup(<WorkerDeliveryControls order={claimed} />);
  expect(markup).toMatch(/<button[^>]*disabled[^>]*>Confirm bin loaded<\/button>/u);
  expect(markup).toContain('Live robot simulation is off.');
});

test('enables loading when the live mission reports an open bin at pickup', () => {
  store.state.hotelSimulation = true;
  const order = {
    ...claimed, hasRoute: true, status: 'In progress' as const,
    delivery: { id: 'mission-101', robotId: 'robot_1' as const, phase: 'COLLECTING' as const, binOpen: false, label: 'At pickup' },
  };
  const closed = renderToStaticMarkup(<WorkerDeliveryControls order={order} />);
  expect(closed).toMatch(/<button[^>]*disabled[^>]*>Confirm bin loaded<\/button>/u);

  const open = renderToStaticMarkup(<WorkerDeliveryControls order={{ ...order, delivery: { ...order.delivery, binOpen: true } }} />);
  const button = open.match(/<button[^>]*>Confirm bin loaded<\/button>/u)?.[0];
  expect(button).toBeDefined();
  expect(button).not.toContain('disabled');
});

test('can start a simulated trip from the Worker card while the floor robot is available', () => {
  store.state.simulatedDeliveries = true;
  const available = renderToStaticMarkup(<WorkerDeliveryControls order={claimed} />);
  expect(available).toMatch(/<button[^>]*type="button">Confirm bin loaded<\/button>/u);

  store.robotStatuses[0].available = false;
  const busy = renderToStaticMarkup(<WorkerDeliveryControls order={claimed} />);
  expect(busy).toMatch(/<button[^>]*disabled[^>]*>Confirm bin loaded<\/button>/u);
  expect(busy).toContain('Wait for the robot to return to pickup.');
});
