import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { eventually, evidence, judgeDatabase, judgeProfile, site } from './judge-profile.mjs';

const tasks = ['intent', 'recommendation', 'demand', 'anomaly'];
const stableId = label => createHash('sha256').update('mehmaan-judge-v1:' + label).digest('hex').slice(0, 32)
  .replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
const profile = judgeProfile();
const file = evidence + '/results.json';
const outcomes = readResults();
const pal = '/api/pal';
const lab = '/api/core/lab';

function readResults() {
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { classification: 'Isolated synthetic judge rehearsal', startedAt: new Date().toISOString() };
  }
}
function save() {
  writeFileSync(file + '.next', JSON.stringify(outcomes, null, 2));
  renameSync(file + '.next', file);
}
function session() {
  return { cookie: '', async request(path, body, status = 200) {
    const response = await fetch(site + path, {
      headers: { origin: site, cookie: this.cookie, 'content-type': 'application/json' },
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(35000),
    });
    const data = await response.json();
    assert.equal(response.status, status, path + ' ' + (data.error ?? ''));
    this.cookie = response.headers.get('set-cookie')?.split(';')[0] ?? this.cookie;
    return data;
  } };
}
const reception = session();
const post = (actor, body, status) => actor.request(pal, body, status);
const turn = (actor, input, locale = 'en-IN') => {
  const turnId = randomUUID();
  return post(actor, { op: 'turn', turn: { turnId, locale, ...input } }).then(data => ({ ...data, turnId }));
};
const roomAction = (actor, command, status) => post(actor, { op: 'room-operation', command }, status);
const memory = (actor, body, status) => actor.request('/api/guest-memory', body, status);
const config = { rooms: 24, days: 90, occupancy: .72, orders: 1.6, seed: 42, scenario: 'mixed',
  hotel_mode: 'canonical', profile: 'smoke', languages: { en: 25, hi: 25, gu: 25, hinglish: 25 } };

async function job(label, inputs) {
  const { job_id } = await reception.request(lab + '/jobs', { key: stableId(label), ...inputs }, 202);
  console.log(label + ' queued or resumed');
  return eventually(async () => {
    const row = (await reception.request(lab)).jobs.find(item => item.job_id === job_id);
    if (row?.status === 'failed' || row?.status === 'cancelled') throw Error(label + ': ' + JSON.stringify(row.result));
    return row?.status === 'completed' && row;
  }, label, 180000);
}
const examples = {
  intent: { text: 'Please bring two water bottles' },
  recommendation: { hour: 8, item: 'chai', persona: 'business', price: 25, stock: 15, preferred: true, recent_orders: 2 },
  demand: { item: 'water-bottle', weekday: 5, occupancy: .82, scenario: 'normal', recent_mean: 18, last_week: 20 },
  anomaly: { units: 16, wastage: 8, delay: 19, count_gap: 3, staff: 3, robot: true },
};

async function train() {
  if (outcomes.training) return;
  const dataset = await job('Canonical synthetic dataset', { kind: 'dataset', config });
  const dataset_id = dataset.result.dataset_id;
  const training = await job('Four independent model fits', { kind: 'train', dataset_id, tasks });
  for (const model of training.result.models) {
    if (!model.passed) continue;
    for (const [status, action] of [['candidate', 'approve'], ['approved', 'activate']]) {
      const registry = (await reception.request(lab)).models;
      const current = registry.find(row => row.model_id === model.id && row.version === model.version);
      if (current?.status === status) await reception.request(lab + '/models', { model_id: model.id, version: model.version, action });
    }
  }
  const registry = (await reception.request(lab)).models;
  const predictions = {};
  for (const task of tasks) {
    if (registry.some(row => row.model_task === task && row.status === 'active')) {
      predictions[task] = await reception.request(lab + '/predict', { task, features: examples[task] });
    }
  }
  const intent = registry.find(row => row.model_task === 'intent' && row.status === 'active');
  const evaluation = intent && await job('Intent validation follow-up', { kind: 'evaluation', model_id: intent.model_id, version: intent.version });
  outcomes.training = { dataset: dataset.result, training: training.result, evaluation: evaluation?.result, predictions,
    registry: (await reception.request(lab)).models };
  save();
  console.log('Training evidence saved, ' + Object.keys(predictions).length + ' model families exercised');
}

async function authenticate() {
  await post(reception, { op: 'reception-login', password: profile.reception });
  assert.equal((await reception.request('/api/core/health')).scope, 'judge', 'Select the isolated judge launcher');
}

const historicalMenus = {
  chai: { base: 10, close: 64 }, 'water-bottle': { base: 17, close: 77 },
  'water-bottle-1l': { base: 5, close: 6 }, coffee: { base: 7, close: 48 },
};
const dayMs = 86400000;
const istOffset = 330 * 60000;
async function importHistory(db) {
  await db.query('BEGIN');
  try {
    const { rows: [row] } = await db.query('SELECT payload FROM public.mehmaan_pal_state WHERE id=2 FOR UPDATE');
    const doc = JSON.parse(row.payload);
    const inventory = doc.state.inventory;
    const recordedAt = new Date().toISOString();
    const today = Math.floor((Date.now() + istOffset) / dayMs);
    const marks = inventory.activity.filter(entry => entry.id.startsWith('judge-history-v1:'));
    if (marks.length) {
      await db.query('ROLLBACK');
      return { movements: marks.length, recordedAt: marks[0].recordedAt, days: 30 };
    }
    let movements = 0;
    for (const [itemId, { base, close }] of Object.entries(historicalMenus)) {
      const sku = inventory.items[itemId];
      assert.ok(sku && !inventory.activity.some(entry => entry.itemId === itemId && entry.kind !== 'opening'),
        'Prepare historical movements before using the rehearsal hotel');
      let stock = 0;
      const append = (index, hour, kind, change) => {
        const start = today - 31 + index;
        const businessDate = new Date(start * dayMs).toISOString().slice(0, 10);
        inventory.activity.push({ id: `judge-history-v1:${itemId}:${index}:${hour}`, itemId, kind, before: stock,
          change, after: stock + change, at: new Date(start * dayMs - istOffset + hour * 3600000).toISOString(),
          businessDate, recordedAt, source: 'Synthetic rehearsal history' });
        stock += change;
        movements++;
      };
      append(0, 9, 'opening', close);
      for (let index = 1; index <= 30; index++) {
        const weekday = new Date((today - 31 + index) * dayMs).getUTCDay();
        const busy = weekday === 0 || weekday === 6 ? 4 : 0;
        const allocated = base + busy + ((index * 7) % 5) + (itemId === 'chai' && index === 30 ? 20 : 0);
        const morning = Math.ceil(allocated * .45);
        append(index, 7, 'receive', allocated);
        append(index, 9, 'order', -morning);
        append(index, 18, 'order', -(allocated - morning));
      }
      sku.quantity = stock;
      sku.revision++;
      doc.state.stock[itemId] = stock;
    }
    doc.revision++;
    await db.query('UPDATE public.mehmaan_pal_state SET payload=$1 WHERE id=2', [JSON.stringify(doc)]);
    await db.query('COMMIT');
    return { movements, recordedAt, days: 30 };
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

const modes = ['normal', 'high-occupancy', 'festival', 'shortage', 'reduced-staff', 'simultaneous-orders', 'checkout-rush', 'robot-unavailable'];
const orderPhrases = [
  ['en-IN', 'Bring two 500 ml water bottles'],
  ['hi-IN', 'दो कप चाय भेजिए'],
  ['gu-IN', 'એક કોફી મોકલો'],
  ['hi-IN', 'Ek coffee bhejo please'],
  ['gu-IN', 'એક cup chai આપો please'],
  ['en-IN', 'Bring two water bottles'],
];
const readPhrases = ['What time is checkout?', 'How much is my room bill?', 'What vegetarian snacks can I order?'];
const servicePhrases = ['The air conditioner is not working', 'Please send housekeeping to clean my room', 'My television is not working'];

async function scenarios() {
  if (outcomes.scenarios) return;
  const runs = [];
  for (const [index, scenario] of modes.entries()) {
    const config = { scenario, seed: 42, hours: 8, occupied_rooms: index ? 21 : 14, requests_per_hour: index ? 11 : 7,
      inventory: scenario === 'shortage' ? 4 : 38, workers: scenario === 'reduced-staff' ? 1 : 3,
      robots: scenario === 'robot-unavailable' ? 0 : 3, demand_multiplier: scenario === 'festival' ? 1.6 : 1 };
    const { simulation_id, results } = await reception.request('/api/core/simulations', { key: stableId(scenario), config });
    runs.push({ simulation_id, config, baseline: results.baseline, assisted: results.assisted });
  }
  outcomes.scenarios = runs;
  save();
  console.log(runs.length + ' persisted Digital Twin comparisons');
}

async function openGuest(room, index) {
  const email = `judge-${index}@example.invalid`;
  const current = (await reception.request(pal)).state.billing.stays[room];
  const invite = current?.guestEmail === email && !current.checkedOutAt
    ? await post(reception, { op: 'guest-invite', room, stayId: current.id })
    : await post(reception, { op: 'check-in', room, email });
  const guest = session();
  await post(guest, { op: 'guest-login', code: invite.code });
  const login = await guest.request(pal);
  return { guest, stayId: login.actor.stayId };
}

async function guestOperations(operationState, guest, index, active) {
  const ask = async (transcript, locale) => {
    const reply = await turn(guest, { transcript }, locale);
    operationState.turns++;
    operationState.statusCounts[reply.result.status] = (operationState.statusCounts[reply.result.status] ?? 0) + 1;
    if (reply.result.pending && /bring|bhejo|भेजिए|મોકલો|આપો|clean my room|not working/iu.test(transcript)) {
      const done = await turn(guest, { confirm: reply.result.pending.id }, locale);
      operationState.turns++;
      for (const receipt of done.result.receipts ?? []) {
        if (receipt.reference && !operationState.trace) operationState.trace = { turnId: done.turnId, reference: receipt.reference };
      }
    }
    return reply;
  };
  if (index % 3 !== 0 || active) {
    await memory(guest, { op: 'consent', enabled: true });
    await memory(guest, { op: 'preference', key: 'item', value: ['chai', 'coffee', 'water-bottle-1l'][index % 3] });
    operationState.preferences++;
    if (index % 3 === 2) {
      await memory(guest, { op: 'preference', key: 'language', value: 'gu-IN' });
      operationState.preferences++;
    }
  }
  await ask(readPhrases[index % readPhrases.length], 'en-IN');
  if (!active) return;
  for (let offset = 0; offset < 3; offset++) {
    const [locale, transcript] = orderPhrases[(index + offset) % orderPhrases.length];
    await ask(transcript, locale);
  }
  await ask(servicePhrases[index % servicePhrases.length], 'en-IN');
  if (index % 3 === 1) await ask(servicePhrases[(index + 1) % servicePhrases.length], 'en-IN');
  const preview = await turn(guest, { transcript: 'Bring one coffee' });
  operationState.turns++;
  if (preview.result.memory?.review) {
    const result = await memory(guest, { op: 'teach', id: preview.result.memory.review, disposition: 'misunderstood',
      item: 'coffee', quantity: 2 });
    operationState.feedback.push({ status: result.status, eligible: result.eligible });
    if (index % 2 === 0) await ask('Bring one coffee', 'en-IN');
  }
  await turn(guest, { cancel: true });
  operationState.turns++;
}

async function closeAndClean(worker, room, stayId, clean) {
  await post(reception, { op: 'close-stay', room, stayId });
  if (!clean) return;
  await releaseRoom(worker, room);
}

async function releaseRoom(worker, room) {
  const cleaning = (await reception.request(pal)).roomOperations.tasks.find(task => task.room === room && task.status === 'pending');
  assert.ok(cleaning, 'Checkout should create a housekeeping task');
  await roomAction(worker, { op: 'claim-cleaning', id: cleaning.id });
  await roomAction(worker, { op: 'complete-cleaning', id: cleaning.id, inspected: true });
  await roomAction(reception, { op: 'approve-readiness', id: cleaning.id, inspected: true });
}

async function verifyDelivery() {
  if (outcomes.delivery?.completed) return;
  const worker = session(), housekeeping = session();
  await post(worker, { op: 'worker-login', username: 'rehearsal', password: profile.worker });
  await post(housekeeping, { op: 'worker-login', username: 'rehearsal-housekeeping', password: profile.worker });
  if (!outcomes.delivery) {
    const room = (await reception.request(pal)).roomOperations.tasks.find(task => task.status === 'pending').room;
    outcomes.delivery = { room };
    save();
  }
  const delivery = outcomes.delivery;
  const { room } = delivery;
  const rooms = (await reception.request(pal)).roomOperations;
  if (!delivery.order && rooms.rooms.find(row => row.room === room).status === 'cleaning') await releaseRoom(housekeeping, room);
  const { guest, stayId } = await openGuest(room, 90);
  const manual = (actor, action) => post(actor, { op: 'manual', requestId: randomUUID(), action });
  if (!delivery.order) {
    await memory(guest, { op: 'consent', enabled: true });
    await memory(guest, { op: 'preference', key: 'item', value: 'water-bottle' });
    const quote = await turn(guest, { transcript: 'Bring two 500 ml water bottles' });
    assert.ok(quote.result.pending);
    const order = await turn(guest, { confirm: quote.result.pending.id });
    delivery.order = order.state.orders.find(row => !row.serviceTask)?.id;
    assert.ok(delivery.order, 'PAL must record the guest order');
    save();
  }
  const fresh = await guest.request(pal);
  const charge = fresh.state.billing.charges['charge-' + delivery.order];
  if (charge.status !== 'paid') {
    const now = new Date().toISOString();
    const pending = Object.values(fresh.state.billing.attempts).find(row => row.status === 'pending' && row.method === 'online');
    const id = pending?.id ?? randomUUID();
    if (!pending) assert.equal((await manual(guest, { type: 'BILLING', action: { kind: 'start-attempt', id, room, stayId,
      method: 'online', ...(charge.status === 'choice' && { orderId: delivery.order }), now } })).applied, true);
    const result = await manual(guest, { type: 'BILLING', action: { kind: 'settle', id, method: 'online', now,
      receipt: 'DEMO-ONLINE-' + id.replaceAll('-', '').toUpperCase() } });
    assert.equal(result.state.billing.attempts[id].status, 'paid');
  }
  const workerView = () => worker.request(pal);
  const task = await eventually(async () => (await workerView()).workerRequests.find(row => row.type === 'order' &&
    row.service?.parentId === delivery.order), 'FNB task', 15000);
  const id = task.id;
  const update = (kind) => post(worker, { op: 'worker-request', requestId: randomUUID(), action: { type: 'order', id, kind } });
  if (!task.service.acceptedAt) assert.equal((await update('claim')).applied, true);
  if (!task.service.preparingAt) assert.equal((await update('prepare')).applied, true);
  if (!task.service.preparedAt) assert.equal((await update('prepared')).applied, true);
  if (!task.delivery && task.status !== 'Completed') assert.equal((await manual(worker, { type: 'START_SIMULATED_DELIVERY', id })).applied, true);
  if (task.status !== 'Completed') {
    const arrival = await eventually(async () => {
      const order = (await guest.request(pal)).state.orders.find(row => row.id === id);
      return order?.assignment?.binOpen && order;
    }, 'Simulated arrival', 25000);
    assert.equal((await manual(guest, { type: 'CONFIRM_HANDOVER', id, missionId: arrival.assignment.id })).applied, true);
    await eventually(async () => (await workerView()).workerRequests.some(row => row.id === id && row.status === 'Completed'),
      'Return to dock', 25000);
  }
  await closeAndClean(housekeeping, room, stayId, true);
  await guest.request(pal, undefined, 401);
  delivery.completed = true;
  delivery.task = id;
  save();
  console.log('Isolated guest paid through the demo ledger, collected a software delivery, and checked out.');
}

async function operations() {
  outcomes.operations ??= { completedStays: 0, activeStays: 0, turns: 0, preferences: 0, feedback: [], statusCounts: {} };
  const state = outcomes.operations;
  if (state.completedAt) return;
  const worker = session();
  await post(worker, { op: 'worker-login', username: 'rehearsal', password: profile.worker });
  await worker.request('/api/pal?operations=1', undefined, 403);
  const rooms = (await reception.request('/api/pal?operations=1')).rooms
    .map(row => row.room).sort((a, b) => a.slice(1).localeCompare(b.slice(1)) || a.localeCompare(b));
  assert.equal(rooms.length, 24);
  for (let index = state.completedStays; index < 42; index++) {
    const room = rooms[index % 18];
    const { guest, stayId } = await openGuest(room, index);
    await guestOperations(state, guest, index, false);
    await closeAndClean(worker, room, stayId, true);
    state.completedStays++;
    save();
  }
  console.log(state.completedStays + ' checkouts with cleaning and inspection');
  for (let index = state.activeStays; index < 18; index++) {
    const { guest } = await openGuest(rooms[index], index + 42);
    await guestOperations(state, guest, index + 42, true);
    state.activeStays++;
    save();
  }
  for (const [index, room] of rooms.slice(18, 23).entries()) {
    if (index < (state.pendingCleaning ?? 0)) continue;
    const { stayId } = await openGuest(room, index + 60);
    await closeAndClean(worker, room, stayId, false);
    state.pendingCleaning = index + 1;
    save();
  }
  await roomAction(reception, { op: 'maintenance', room: rooms.at(-1) });
  const maya = await turn(reception, { transcript: 'Which items might run out tomorrow?' });
  const workerTurn = await turn(worker, { transcript: 'Show pending cleaning on the first floor and assign me the first one.' });
  if (workerTurn.result.pending) await turn(worker, { confirm: workerTurn.result.pending.id });
  state.staff = { maya: maya.result.status, worker: workerTurn.result.status };
  state.completedAt = new Date().toISOString();
  save();
  console.log(state.activeStays + ' active stays and ' + state.turns + ' guest turns');
}

async function collectEvidence(db) {
  const report = await reception.request('/api/pal?operations=1');
  if (!outcomes.observations) {
    const observed = [];
    for (const item of Object.keys(historicalMenus)) {
      const forecast = report.forecast.find(entry => entry.id === item);
      assert.equal(forecast.coverage, 7);
      for (const day of forecast.history) {
        observed.push(await post(reception, { op: 'observe-allocation-day', item, day: day.date, reconciled: true }));
      }
    }
    outcomes.observations = observed;
    save();
  }
  if (!outcomes.shadow) {
    outcomes.shadow = [];
    for (const item of ['water-bottle', 'chai', 'coffee']) {
      outcomes.shadow.push(await post(reception, { op: 'shadow-demand', item, occupancy: 18, scenario: 'normal' }));
    }
    save();
  }
  if (!outcomes.anomalies && outcomes.training.predictions.anomaly) {
    outcomes.anomalies = [];
    for (let index = 0; index < 18; index++) {
      const injected = index % 3 !== 0;
      const features = { units: (injected ? 16 : 3) + index % 6, wastage: injected && index % 2 ? 8 : 0,
        delay: injected ? 14 + index : 5, count_gap: injected && index % 2 === 0 ? 5 : 0, staff: 3, robot: index % 5 !== 0 };
      outcomes.anomalies.push({ injected, features, result: await reception.request(lab + '/predict', { task: 'anomaly', features }) });
    }
    save();
  }
  const last = await reception.request(pal);
  const summary = await eventually(async () => {
    const data = await reception.request('/api/core/summary');
    return data.queue.find(entry => entry.status === 'delivered')?.count > 0 &&
      !data.queue.some(entry => ['pending', 'processing'].includes(entry.status) && entry.count > 0) && data;
  }, 'Experience collector backlog', 180000);
  const { rows: events } = await db.query(`SELECT event_type AS type,count(*)::int FROM mehmaan_core.brain_events
    WHERE scope_kind='hotel' AND scope_id='hotel' GROUP BY event_type ORDER BY event_type`);
  assert.equal(events.reduce((sum, { count }) => sum + count, 0), summary.total);
  const turnId = outcomes.operations.trace?.turnId;
  const keys = Array.from({ length: 10 }, (_, index) => createHash('sha256')
    .update(JSON.stringify(['action.committed', turnId, turnId, index + 1])).digest('hex'));
  const { rows: trace } = await db.query(`SELECT e.event_id,e.event_type,e.source,e.correlation_id,o.status
    FROM mehmaan_core.brain_events e LEFT JOIN mehmaan_core.brain_outbox o USING(event_id)
    WHERE e.correlation_id IN (SELECT correlation_id FROM mehmaan_core.brain_events WHERE idempotency_key=ANY($1))
    ORDER BY stream_position`, [keys]);
  outcomes.verifiedAt = new Date().toISOString();
  outcomes.snapshot = { summary: { ...summary, timeline: undefined }, events, trace,
    orders: last.state.orders.length, requests: last.state.escalations.length, workload: report.workload,
    forecasts: report.forecast.filter(row => Object.hasOwn(historicalMenus, row.id)),
    alerts: report.alerts, teaching: (await reception.request('/api/core/memory')).memories.length,
    governance: await reception.request('/api/core/governance') };
  save();
  console.log(JSON.stringify({ events: summary.total, orders: outcomes.snapshot.orders, requests: outcomes.snapshot.requests,
    activeModels: summary.models, teaching: outcomes.snapshot.teaching }));
}

async function rehearse(db) {
  const current = await reception.request(pal);
  if (!current.state.inventory) {
    const response = await post(reception, { op: 'manual', requestId: stableId('Initialize inventory'), action: {
      type: 'INVENTORY', action: { kind: 'adjust', id: 'towel', revision: 0,
        movement: { kind: 'receive', quantity: 8 }, at: new Date().toISOString(), source: 'Staff dashboard' },
    } });
    assert.equal(response.applied, true);
  }
  outcomes.history ??= await importHistory(db);
  save();
  await scenarios();
  if (!(await reception.request('/api/core/memory')).memories.length) {
    const path = '/api/core/memory';
    const preview = await reception.request(path, { op: 'preview', text: 'Bring one coffee', locale: 'en-IN' });
    await reception.request(path, { op: 'teach', id: preview.id, disposition: 'misunderstood', item: 'coffee', quantity: 2 });
    await reception.request(path, { op: 'preference', key: 'item', value: 'chai' });
    outcomes.teaching = true;
    save();
  }
  await operations();
  await verifyDelivery();
  await historicalBacktest(db);
  if (!outcomes.completedService) {
    const worker = session();
    await post(worker, { op: 'worker-login', username: 'rehearsal', password: profile.worker });
    const queue = (await worker.request(pal)).workerRequests;
    const task = queue.find(row => row.type === 'service' && row.status === 'Waiting');
    if (task) {
      const update = async (kind, completion) => post(worker, { op: 'worker-request', requestId: randomUUID(),
        action: { type: 'service', id: task.id, kind, completion } });
      assert.equal((await update('claim')).applied, true);
      assert.equal((await update('complete', { completed: false, note: 'Work will be scheduled tomorrow' })).applied, false);
      assert.equal((await update('complete', { completed: true, note: 'Inspected the room fixture and verified normal operation.' })).applied, true);
      outcomes.completedService = { id: task.id, rejectedIncomplete: true };
      save();
    }
  }
  await collectEvidence(db);
}

async function compareCandidate() {
  if (outcomes.candidate) return;
  const dataset = await job('Independent candidate dataset', { kind: 'dataset', config: { ...config, seed: 117 } });
  const training = await job('Recommendation candidate comparison', { kind: 'train', tasks: ['recommendation'],
    dataset_id: dataset.result.dataset_id });
  const [candidate] = training.result.models;
  const model = (await reception.request(lab)).models.find(row => row.model_id === candidate.id);
  const change = (action, reason) => reception.request(lab + '/models', {
    model_id: candidate.id, version: candidate.version, action, reason,
  });
  const comparison = model.evaluation_metrics.details.active_comparison;
  if (model.status === 'candidate' && comparison && model.evaluation_metrics.candidate <= comparison.value) {
    await change('reject', 'Candidate did not improve average precision on the same held-out examples.');
  } else if (comparison && ['candidate', 'approved', 'active'].includes(model.status)) {
    if (model.status === 'candidate') await change('approve');
    if (['candidate', 'approved'].includes(model.status)) await change('activate');
    const check = await reception.request(lab + '/predict', { task: 'recommendation', features: examples.recommendation });
    assert.equal(check.model_id, candidate.id);
    await change('rollback');
    outcomes.candidatePrediction = check;
  }
  outcomes.candidate = (await reception.request(lab)).models.find(row => row.model_id === candidate.id);
  save();
  console.log('Recommendation candidate v' + outcomes.candidate.version + ' · ' + outcomes.candidate.status);
}

async function historicalBacktest(db) {
  if (outcomes.backtest || !outcomes.training.predictions.demand) return;
  const { rows: [row] } = await db.query('SELECT payload FROM public.mehmaan_pal_state WHERE id=2');
  const movements = JSON.parse(row.payload).state.inventory.activity;
  const predictions = [];
  for (const item of ['chai', 'water-bottle', 'coffee']) {
    const dates = new Map();
    for (const movement of movements) {
      if (movement.source !== 'Synthetic rehearsal history' || movement.itemId !== item || movement.kind !== 'order') continue;
      dates.set(movement.businessDate, (dates.get(movement.businessDate) ?? 0) - movement.change);
    }
    const history = [...dates].sort(([left], [right]) => left.localeCompare(right));
    for (let index = history.length - 7; index < history.length; index++) {
      const [businessDate, observed] = history[index];
      const prior = history.slice(index - 7, index);
      const baseline = prior.reduce((sum, [, amount]) => sum + amount, 0) / prior.length;
      const weekday = (new Date(businessDate + 'T12:00:00Z').getUTCDay() + 6) % 7;
      const result = await reception.request(lab + '/predict', { task: 'demand', features: {
        item, weekday, occupancy: weekday > 4 ? .83 : .65, scenario: 'normal', recent_mean: baseline, last_week: prior[0][1],
      } });
      predictions.push({ item, businessDate, observed, baseline, prediction: result.prediction, predictionId: result.id, version: result.version });
    }
  }
  const mae = field => predictions.reduce((sum, row) => sum + Math.abs(row[field] - row.observed), 0) / predictions.length;
  outcomes.backtest = { count: predictions.length, mae: mae('prediction'), baselineMae: mae('baseline'), predictions };
  save();
}

const db = await judgeDatabase();
try {
  assert.equal((await db.query('SELECT pg_try_advisory_lock(711632856) AS acquired')).rows[0].acquired, true,
    'Another judge rehearsal is in progress');
  await authenticate();
  await train();
  if (!process.argv.includes('--training')) {
    await compareCandidate();
    await rehearse(db);
  }
} finally { await db.end(); }
