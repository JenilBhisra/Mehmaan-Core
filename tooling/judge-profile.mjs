import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import pg from 'pg';
import { applyMigrations } from '../brain/migrate.mjs';
import { grantPalRuntime } from './pal-runtime.mjs';

export const evidence = '.mehmaan/judge';
export const site = 'http://127.0.0.1:3056';
const api = 'http://127.0.0.1:8056';
const cluster = '.mehmaan/judge-postgres';
const adminUrl = 'postgresql://judge_admin@127.0.0.1:55456/postgres';
const database = 'mehmaan_core_test_judge';
const palRole = 'mehmaan_pal_judge';
const coreRole = 'mehmaan_core_runtime';
const configFile = evidence + '/profile.json';
const secret = () => randomBytes(24).toString('hex');
const bin = process.env.JUDGE_POSTGRES_BIN ??
  (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin/' : '');
const executable = name => bin + name + (process.platform === 'win32' ? '.exe' : '');

function connection(user, password, db = database) {
  const url = new URL('/' + db, adminUrl);
  url.username = user;
  url.password = password;
  return url.href;
}

export function judgeProfile() {
  const profile = JSON.parse(readFileSync(configFile, 'utf8'));
  assert.ok(Object.values(profile).every(value => /^[a-f0-9]{48}$/.test(value)));
  return profile;
}

export async function judgeDatabase(db = database) {
  const client = new pg.Client({ connectionString: connection('judge_admin', '', db), connectionTimeoutMillis: 1500 });
  try {
    await client.connect();
    const { rows: [path] } = await client.query('SHOW data_directory');
    assert.equal(realpathSync(path.data_directory), realpathSync(cluster), 'Unexpected PostgreSQL cluster');
    return client;
  } catch (error) {
    await client.end().catch(() => {});
    throw error;
  }
}

export async function eventually(check, name, timeout = 120000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await wait(600);
  }
  throw Error(name + ' did not become ready');
}

async function startJudge() {
  const declarations = 'next-env.d.ts';
  const previousTypes = existsSync(declarations) ? readFileSync(declarations, 'utf8') : '';
  const withoutRouteImports = contents => contents.replace(/^import "\.\/[^\n]+\/(routes|root-params)\.d\.ts";\r?\n/gm, '');
  const restoreTypes = () => {
    if (!previousTypes || !existsSync(declarations)) return;
    const current = readFileSync(declarations, 'utf8');
    if (current.includes('./.mehmaan/judge-next/') && withoutRouteImports(current) === withoutRouteImports(previousTypes)) {
      writeFileSync(declarations, previousTypes);
    }
  };
  mkdirSync(evidence, { recursive: true });
  if (!existsSync(cluster + '/PG_VERSION')) {
    const result = spawnSync(executable('initdb'), ['-D', cluster, '-U', 'judge_admin', '-A', 'trust', '-E', 'UTF8'], { stdio: 'inherit' });
    assert.equal(result.status, 0, 'Install PostgreSQL and set JUDGE_POSTGRES_BIN if it is outside the standard path');
  }
  if (!existsSync(configFile)) {
    writeFileSync(configFile, JSON.stringify({ reception: secret(), worker: secret(), pal: secret(), core: secret(), token: secret() }),
      { flag: 'wx', mode: 0o600 });
  }
  const profile = judgeProfile();
  writeFileSync('.mehmaan/judge-tsconfig.json', JSON.stringify({ extends: '../tsconfig.json', include: ['../next-env.d.ts', '../app/**/*.ts', '../app/**/*.tsx',
    '../front-desk/**/*.ts', '../front-desk/**/*.tsx', '../lib/**/*.ts', 'judge-next/dev/types/**/*.ts'] }));
  const env = {
    ...process.env, PAL_DATABASE_URL: connection(palRole, profile.pal), PAL_DATABASE_DIRECT_URL: '',
    PAL_ACCESS_MODE: 'hotel', PAL_MODE: 'demo', PAL_PREINITIALIZED: '1', PAL_GUEST_APP_URL: site,
    PAL_SERVICE_ORCHESTRATION: '1', PAL_WORKER_DEPARTMENTS: 'rehearsal=FNB,rehearsal-housekeeping=HOUSEKEEPING',
    PAL_RECEPTION_PASSWORD: profile.reception,
    PAL_WORKER_ACCOUNTS: JSON.stringify(Object.fromEntries(['rehearsal', 'rehearsal-housekeeping'].map(name =>
      [name, createHash('sha256').update(profile.worker).digest('hex')]))),
    MEHMAAN_CORE_DATABASE_URL: connection(coreRole, profile.core), MEHMAAN_CORE_ENABLED: 'true', MEHMAAN_CORE_DEV_HOST: '127.0.0.1',
    MEHMAAN_CORE_SERVICE_URL: api, MEHMAAN_CORE_SERVICE_TOKEN: profile.token, MEHMAAN_CORE_HOSTED: 'false',
    MEHMAAN_JUDGE_REHEARSAL: '1', MEHMAAN_CORE_VAANI_MODE: 'development', MEHMAAN_CORE_MAYA_MODE: 'shadow',
    MEHMAAN_CONTINUOUS_LEARNING: 'development', MEHMAAN_ARTIFACT_ROOT: evidence + '/models',
    MEHMAAN_ARTIFACT_SHARED_ROOT: '', MEHMAAN_ARTIFACT_S3_BUCKET: '', MEHMAAN_SIMULATION: '', MEHMAAN_SIMULATED_DELIVERIES: '1',
    MEHMAAN_MOCK_VIDEO_BUILD: '', MEHMAAN_MOCK_GUEST_EMAIL: '', VERCEL: '', VERCEL_ENV: '', RESEND_API_KEY: '', SARVAM_API_KEY: '',
    GROQ_API_KEY: '', OPENROUTER_API_KEY: '', MEHMAAN_BLOCK_SPEECH_NETWORK: '1', NEXT_TELEMETRY_DISABLED: '1',
    OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '1', RAYON_NUM_THREADS: '1', UV_THREADPOOL_SIZE: '2',
    NODE_OPTIONS: '--max-old-space-size=768 --max-semi-space-size=8 --v8-pool-size=1',
  };
  const children = new Set();
  const expected = new Set();
  function stop(child) {
    expected.add(child);
    if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
    const done = once(child, 'exit');
    if (process.platform === 'win32') {
      spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    }
    if (child.exitCode === null) child.kill();
    return done;
  }
  let stopping = false;
  let postgres;
  async function shutdown(code) {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    await Promise.allSettled([...children].filter(child => child !== postgres).reverse().map(stop));
    if (postgres && postgres.exitCode === null && postgres.signalCode === null) {
      expected.add(postgres);
      const result = spawnSync(executable('pg_ctl'), ['-D', cluster, '-m', 'fast', '-t', '10', 'stop'],
        { timeout: 12000, stdio: 'ignore', windowsHide: true });
      if (result.status !== 0) await stop(postgres);
    }
    restoreTypes();
  }
  process.on('SIGINT', () => void shutdown(0));
  process.on('SIGTERM', () => void shutdown(0));
  function start(label, command, args, overrides) {
    if (stopping) throw Error('Launcher is stopping');
    const child = spawn(command, args, { env: { ...env, ...overrides }, stdio: 'inherit', windowsHide: true });
    children.add(child);
    child.on('error', error => { console.error(label + ': ' + error.code); void shutdown(1); });
    child.on('exit', code => {
      children.delete(child);
      if (!expected.has(child) && !stopping) {
        console.error(label + ' exited (' + code + ')');
        void shutdown(1);
      }
    });
    return child;
  }
  const reachable = path => fetch(path, { signal: AbortSignal.timeout(4000) }).then(response => response.ok, () => false);
  const next = 'node_modules/next/dist/bin/next';
  const built = process.argv.includes('--built');
  const web = (mode, overrides) => start('Next.js', process.execPath, ['--require', './tooling/block-pal-network.cjs',
    next, mode, '-H', '127.0.0.1', '-p', '3056'], overrides);
  try {
    if (built && (!existsSync('.mehmaan/judge-next/BUILD_ID') || process.argv.includes('--rebuild'))) {
      const build = spawn(process.execPath, [next, 'build', '--webpack'], { env, stdio: 'inherit', windowsHide: true });
      children.add(build);
      const [code] = await once(build, 'exit');
      children.delete(build);
      assert.equal(code, 0, 'Judge site build failed');
    }
    postgres = start('PostgreSQL', executable('postgres'), ['-D', cluster, '-h', '127.0.0.1', '-p', '55456',
      '-c', 'shared_buffers=48MB', '-c', 'max_connections=32']);
    const admin = await eventually(() => judgeDatabase('postgres').catch(() => false), 'Isolated PostgreSQL', 15000);
    try {
      for (const [role, password] of [[palRole, profile.pal], [coreRole, profile.core]]) {
        if (!(await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role])).rowCount) {
          await admin.query(`CREATE ROLE ${role} LOGIN NOINHERIT NOBYPASSRLS PASSWORD '${password}'`);
        }
      }
      if (!(await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rowCount) {
        await admin.query('CREATE DATABASE ' + database);
      }
    } finally { await admin.end(); }
    const db = await judgeDatabase();
    try {
      await applyMigrations(db);
      await db.query(`GRANT USAGE ON SCHEMA mehmaan_core TO mehmaan_core_runtime;
        GRANT SELECT, INSERT ON mehmaan_core.brain_events,mehmaan_core.brain_outbox TO mehmaan_core_runtime;
        GRANT UPDATE(status,retry_count,lease_owner,lease_until,next_attempt_at,delivered_at)
          ON mehmaan_core.brain_outbox TO mehmaan_core_runtime;
        GRANT INSERT ON mehmaan_core.brain_governance_audit TO mehmaan_core_runtime`);
      if (!(await db.query("SELECT to_regclass('public.mehmaan_pal_state') AS seeded")).rows[0].seeded) {
        const init = web(built ? 'start' : 'dev', { PAL_DATABASE_URL: connection('judge_admin', ''), PAL_PREINITIALIZED: '0',
          MEHMAAN_CORE_ENABLED: 'false', PAL_ACCESS_MODE: 'demo' });
        try { await eventually(() => reachable(site + '/api/pal'), 'PAL initialization'); }
        finally { await stop(init); }
      }
      await grantPalRuntime(db, palRole);
    } finally { await db.end(); }
    const python = process.env.CORE_PYTHON || (process.platform === 'win32'
      ? '.mehmaan/core-python/Scripts/python.exe' : '.mehmaan/core-python/bin/python');
    start('CORE API', python, ['-m', 'uvicorn', 'brain.main:app', '--host', '127.0.0.1', '--port', '8056', '--no-access-log']);
    await eventually(() => reachable(api + '/readyz'), 'CORE API', 30000);
    start('Experience collector', python, ['-m', 'brain.worker']);
    start('Learning worker', python, ['-m', 'brain.learning.worker']);
    web(built ? 'start' : 'dev');
    await eventually(() => reachable(site + '/login'), 'Judge site');
    restoreTypes();
    console.log('Judge rehearsal ready at ' + site + '/login. For evidence, run npm run judge:prepare.');
  } catch (error) {
    console.error(error.message);
    await shutdown(1);
  }
}

if (process.argv[2] === '--serve') await startJudge();
