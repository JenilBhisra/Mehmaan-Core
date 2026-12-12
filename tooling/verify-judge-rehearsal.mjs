import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, request } from 'playwright-core';
import { evidence, eventually, judgeDatabase, judgeProfile, site } from './judge-profile.mjs';

const profile = judgeProfile();
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium', '/usr/bin/google-chrome',
].find(existsSync);
const browser = await chromium.launch({ executablePath, args: ['--disable-webgl', '--disable-gpu', '--disable-background-networking',
  '--renderer-process-limit=1', '--js-flags=--max-old-space-size=128', '--disable-dev-shm-usage', '--single-process'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(25000);
const button = name => page.getByRole('button', { name, exact: true });
const heading = name => page.getByRole('heading', { name, exact: true });
const db = await judgeDatabase();
const visited = [];
const pathPal = site + '/api/pal';
async function post(browserContext, command) {
  const response = await (browserContext.request ?? browserContext).post(pathPal, { data: command, headers: { origin: site } });
  assert.equal(response.status(), 200);
  return response.json();
}
async function get(path, browserContext = context) {
  const response = await (browserContext.request ?? browserContext).get(site + path);
  assert.equal(response.status(), 200, path);
  return response.json();
}
async function screenshot(name) {
  await page.screenshot({ path: evidence + '/' + name + '.png', animations: 'disabled' });
  visited.push(name);
}

async function proveOrder() {
  const before = await get('/api/core/summary');
  const current = await get('/api/pal');
  const stay = Object.values(current.state.billing.stays).find(row => !row.checkedOutAt);
  assert.ok(stay);
  const invite = await post(context, { op: 'guest-invite', room: stay.room, stayId: stay.id });
  const guest = await request.newContext();
  try {
    await post(guest, { op: 'guest-login', code: invite.code });
    const guestBefore = await get('/api/pal', guest);
    const orderDraft = await post(guest, { op: 'turn', turn: { turnId: randomUUID(),
      locale: 'en-IN', transcript: 'Bring two 500 ml water bottles' } });
    assert.ok(orderDraft.result.pending, orderDraft.result.status);
    const turnId = randomUUID();
    const committed = await post(guest, { op: 'turn', turn: { turnId, locale: 'en-IN', confirm: orderDraft.result.pending.id } });
    assert.equal(committed.state.orders.length, guestBefore.state.orders.length + 1);
    const key = createHash('sha256').update(JSON.stringify(['action.committed', turnId, turnId, committed.result.receipts.length])).digest('hex');
    const traced = await eventually(async () => {
      const { rows } = await db.query(`SELECT e.event_type,e.event_id,e.correlation_id,o.status FROM mehmaan_core.brain_events e
        LEFT JOIN mehmaan_core.brain_outbox o USING(event_id) WHERE e.correlation_id IN
        (SELECT correlation_id FROM mehmaan_core.brain_events WHERE idempotency_key=$1) ORDER BY e.stream_position`, [key]);
      return rows.some(row => row.event_type === 'order.created' && row.status === 'delivered') && rows;
    }, 'Browser order evidence', 45000);
    assert.ok(traced.some(row => row.event_type === 'inventory.consumed'));
    const after = await get('/api/core/summary');
    assert.ok(after.total > before.total);
    return { before: before.total, after: after.total, palOrderCountBefore: guestBefore.state.orders.length,
      palOrderCountAfter: committed.state.orders.length, traced };
  } finally { await guest.dispose(); }
}

try {
  assert.equal((await page.goto(site + '/', { waitUntil: 'domcontentloaded' })).status(), 200);
  await page.goto(site + '/login', { waitUntil: 'domcontentloaded' });
  await button('Reception sign-in').click();
  await page.getByLabel('Reception password').fill(profile.reception);
  await button('Sign in').click();
  await heading('Rooms').waitFor();
  assert.equal((await get('/api/core/health')).scope, 'judge');
  const traceFile = evidence + '/browser-trace.json';
  const proof = process.argv.includes('--views-only') ? JSON.parse(readFileSync(traceFile, 'utf8')) : await proveOrder();
  writeFileSync(traceFile, JSON.stringify(proof, null, 2));

  await page.goto(site + '/core', { waitUntil: 'domcontentloaded' });
  await heading('Neural Overview').waitFor();
  await page.getByText('Synthetic guests and business history', { exact: false }).waitFor();
  await page.getByLabel('Activity window').selectOption('all');
  await page.locator('[aria-label="Recorded event volume by time bucket"] i').first().waitFor();
  await page.getByText('Data source monitor', { exact: true }).click();
  await page.getByText(/active artifacts passed loading and integrity checks/).waitFor();
  await screenshot('01-neural-overview');

  const sections = [
    ['training', 'Training Laboratory', 'Datasets and splits'],
    ['memory', 'Memory Explorer', 'Stay memory lifecycle'],
    ['evolution', 'Brain Evolution', 'Model lineage'],
    ['digital-twin', 'Digital Twin', null],
    ['digital-twin/operations', 'Predictive Operations', 'Predictive inventory'],
    ['governance', 'AI Governance', 'Operational monitoring'],
  ];
  for (const [index, [route, title, detail]] of sections.entries()) {
    await page.goto(site + '/core/' + route, { waitUntil: 'domcontentloaded' });
    await heading(title).waitFor();
    if (detail) await heading(detail).waitFor();
    if (route === 'training') {
      await page.getByText('Judge rehearsal', { exact: true }).last().click();
      await page.getByText('Simulated business days', { exact: true }).waitFor();
    }
    if (route === 'memory') await page.getByText(/\d+ records · Synthetic teaching scope/).waitFor();
    if (route === 'evolution') await page.getByText('Artifact SHA-256', { exact: true }).first().waitFor();
    if (route === 'digital-twin') {
      const runs = await get('/api/core/simulations');
      const shortage = runs.runs.find(row => row.config.scenario === 'shortage');
      await page.getByLabel('Saved runs').selectOption(shortage.simulation_id);
      await heading('Inventory shortage results').waitFor();
    }
    if (route === 'digital-twin/operations') {
      await page.getByRole('region', { name: 'Predictive inventory' }).getByRole('combobox').first().selectOption('water-bottle-1l');
      await page.getByText('7 of 7 days usable', { exact: false }).waitFor();
    }
    if (route === 'governance') {
      await page.getByText('Synthetic historical backtest', { exact: true }).click();
      await page.getByText(/replayed SKU-days/).waitFor();
    }
    await screenshot('0' + (index + 2) + '-' + route.replace('/', '-'));
  }

  await context.clearCookies();
  await page.goto(site + '/login', { waitUntil: 'domcontentloaded' });
  await button('Worker sign-in').click();
  await page.getByLabel('Worker username').fill('rehearsal');
  await page.getByLabel('Worker password').fill(profile.worker);
  await button('Sign in').click();
  await heading('My Day').waitFor();
  assert.equal((await context.request.get(site + '/api/core/health')).status(), 403);
  assert.deepEqual(errors, []);
  const result = { visited, ...proof, errors, workerDeniedStaffScope: true };
  writeFileSync(evidence + '/browser.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  await page.screenshot({ path: evidence + '/browser-error.png' }).catch(() => {});
  console.error(JSON.stringify({ visited, errors }));
  throw error;
} finally {
  await browser.close();
  await db.end();
}
