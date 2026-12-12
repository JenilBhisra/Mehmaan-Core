import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import nextEnv from '@next/env';
import pg from 'pg';
import { DatabaseConfigError, verifyDevelopmentTarget } from '../lib/database-config.ts';
import { guestAppOrigin } from '../lib/pal/hotel-mode.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
process.chdir(root);
const { loadedEnvFiles } = nextEnv.loadEnvConfig(root, !process.argv.includes('--built'), { info() {}, error() {} });
const host = process.argv.slice(2).find(arg => !arg.startsWith('--')) || process.env.MEHMAAN_CORE_DEV_HOST;
const built = process.argv.includes('--built');
const checkOnly = process.argv.includes('--check');
const fresh = process.argv.includes('--fresh');
const site = 'http://127.0.0.1:3000';
const api = 'http://127.0.0.1:8051';
const python = process.env.CORE_PYTHON || (process.platform === 'win32'
  ? '.mehmaan/core-python/Scripts/python.exe' : '.mehmaan/core-python/bin/python');
const children = new Map();
let stopping = false;

function stop(code, consoleInterrupt = false) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  const terminate = () => {
    for (const child of children.keys()) {
      if (!child.pid || child.exitCode !== null || child.signalCode !== null) continue;
      if (process.platform === 'win32') {
        spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
        if (child.exitCode === null) child.kill();
      } else {
        child.kill('SIGTERM');
      }
    }
  };
  // Ctrl+C is delivered to the attached Windows console processes as well.
  // Give them time to release their leases and close before cleaning up survivors.
  if (consoleInterrupt && process.platform === 'win32') setTimeout(terminate, 10000).unref();
  else terminate();
}

function start(name, command, args, env, onStderr) {
  if (stopping) throw new DatabaseConfigError('Local startup interrupted.');
  const child = spawn(command, args, { env, stdio: ['inherit', 'inherit', onStderr ? 'pipe' : 'inherit'], windowsHide: true });
  if (onStderr) {
    createInterface({ input: child.stderr }).on('line', line => {
      console.error(line);
      onStderr(line);
    });
  }
  children.set(child, name);
  child.once('error', () => {
    if (!stopping) console.error(name + ' could not start.');
    stop(1);
  });
  child.once('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) console.error(name + ' exited (' + (code ?? signal) + ').');
    stop(1);
  });
  return child;
}

function portAvailable(port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', error => reject(new DatabaseConfigError(error.code === 'EADDRINUSE'
      ? 'Port 127.0.0.1:' + port + ' is in use. Identify its owner and stop the previous Mehmaan launcher before retrying.'
      : 'Could not bind 127.0.0.1:' + port + ' (' + error.code + ').')));
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => server.close(resolve));
  });
}

async function waitFor(label, url, options, timeout, accept = response => response.ok) {
  const started = performance.now();
  while (!stopping && performance.now() - started < timeout) {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(6000) }).catch(() => null);
    if (response && await accept(response)) {
      console.log(label + ' ready in ' + Math.round(performance.now() - started) + ' ms.');
      return;
    }
    await pause(350);
  }
  throw new DatabaseConfigError(label + ' did not become ready.');
}

function checkConfiguration() {
  const optional = [
    ['SARVAM_API_KEY'], ['GROQ_API_KEY'], ['OPENROUTER_API_KEY'],
    ['TAVUS_GUEST_API_KEY', 'TAVUS_GUEST_PAL_ID'], ['TAVUS_STAFF_API_KEY', 'TAVUS_STAFF_PAL_ID'],
    ['RESEND_API_KEY', 'PAL_EMAIL_FROM'],
  ].flatMap(group => group.filter(key => !process.env[key]?.trim()));
  if (optional.length) console.log('Optional integration values missing: ' + optional.join(', '));
  const missing = ['PAL_DATABASE_URL', 'PAL_DATABASE_DIRECT_URL', 'MEHMAAN_CORE_DATABASE_URL']
    .filter(key => !process.env[key]?.trim());
  if (!host) missing.push('MEHMAAN_CORE_DEV_HOST');
  if (process.env.PAL_ACCESS_MODE === 'hotel') {
    for (const key of ['PAL_RECEPTION_PASSWORD', 'PAL_WORKER_ACCOUNTS']) {
      if (!process.env[key]?.trim()) missing.push(key);
    }
  }
  if (missing.length) throw new DatabaseConfigError('Required configuration missing: ' + missing.join(', '));
  if (process.env.PAL_MODE && !['demo', 'live'].includes(process.env.PAL_MODE)) {
    throw new DatabaseConfigError('PAL_MODE must be demo or live.');
  }
  if (process.env.PAL_ACCESS_MODE && !['demo', 'hotel'].includes(process.env.PAL_ACCESS_MODE)) {
    throw new DatabaseConfigError('PAL_ACCESS_MODE must be demo or hotel.');
  }
  if (process.env.PAL_GUEST_APP_URL && !guestAppOrigin()) {
    throw new DatabaseConfigError('PAL_GUEST_APP_URL must be an HTTP or HTTPS origin without credentials.');
  }
  if (process.env.VERCEL || process.env.VERCEL_ENV === 'production' || process.env.MEHMAAN_CORE_HOSTED === 'true' ||
      process.env.MEHMAAN_ARTIFACT_SHARED_ROOT || process.env.MEHMAAN_ARTIFACT_S3_BUCKET) {
    throw new DatabaseConfigError('Use the local profile with VERCEL, VERCEL_ENV, MEHMAAN_CORE_HOSTED, MEHMAAN_ARTIFACT_SHARED_ROOT and MEHMAAN_ARTIFACT_S3_BUCKET unset or disabled.');
  }
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new DatabaseConfigError('Remove NODE_TLS_REJECT_UNAUTHORIZED=0 before connecting to Neon.');
  }
  if (process.env.PAL_PREINITIALIZED !== '1') throw new DatabaseConfigError('PAL_PREINITIALIZED must be 1.');
  if (process.env.PAL_ACCESS_MODE === 'hotel') {
    let accounts;
    try { accounts = JSON.parse(process.env.PAL_WORKER_ACCOUNTS); } catch {}
    const hashes = accounts && typeof accounts === 'object' && !Array.isArray(accounts) ? Object.values(accounts) : [];
    if (!hashes.length || hashes.some(hash => typeof hash !== 'string' || !/^[a-f0-9]{64}$/i.test(hash))) {
      throw new DatabaseConfigError('PAL_WORKER_ACCOUNTS must map Worker logins to SHA-256 password hashes.');
    }
  }
  if (process.env.MEHMAAN_CORE_SERVICE_TOKEN) console.log('MEHMAAN_CORE_SERVICE_TOKEN is generated by the launcher.');
}

async function checkPal(target) {
  if (!/^mehmaan_pal_[a-z0-9_]{1,32}$/u.test(target.username) || !target.password ||
      target.searchParams.getAll('sslmode').join() !== 'verify-full' ||
      [...target.searchParams.keys()].some(key => !['sslmode', 'channel_binding'].includes(key)) ||
      (target.searchParams.has('channel_binding') && target.searchParams.getAll('channel_binding').join() !== 'require')) {
    throw new DatabaseConfigError('PAL_DATABASE_URL requires the restricted PAL pooler URL with sslmode=verify-full.');
  }
  const client = new pg.Client({ connectionString: target.href, enableChannelBinding: true,
    connectionTimeoutMillis: 8000, query_timeout: 8000 });
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    const { rowCount } = await client.query('SELECT id FROM public.mehmaan_pal_state WHERE id IN (1,2)');
    await client.query('SELECT id FROM public.mehmaan_demo LIMIT 0');
    if (rowCount !== 2) throw new Error();
    await client.query('ROLLBACK');
  } catch {
    throw new DatabaseConfigError('PAL_DATABASE_URL could not authenticate or read the two initialized PAL state rows and demo table.');
  } finally {
    await client.end().catch(() => {});
  }
}

function preflight(command, args, env, message, inherit = false) {
  const result = spawnSync(command, args, { env, stdio: inherit ? 'inherit' : 'ignore', windowsHide: true, timeout: 90000 });
  if (result.status !== 0) throw new DatabaseConfigError(message);
}

process.on('SIGINT', () => stop(0, true));
process.on('SIGTERM', () => stop(0));
try {
  const revision = spawnSync('git', ['log', '-1', '--format=%h %D'], { encoding: 'utf8', windowsHide: true }).stdout?.trim();
  console.log('Source checkout: ' + process.cwd() + (revision ? ' (' + revision + ')' : ''));
  if (fresh && (built || checkOnly)) throw new DatabaseConfigError('--fresh is available only when starting development mode.');
  const localFile = loadedEnvFiles.find(file => file.path === '.env.local');
  if (!localFile) console.log('No .env.local was loaded. Copy .env.example to .env.local for persistent local settings.');
  const overridden = Object.entries(parseEnv(localFile?.contents ?? ''))
    .filter(([key, value]) => process.env[key] !== value)
    .map(([key]) => key);
  if (overridden.length) console.log('Effective values differ from .env.local under Next.js precedence: ' + overridden.join(', '));
  checkConfiguration();
  const target = verifyDevelopmentTarget(process.env, host);
  if (!checkOnly) {
    await portAvailable(8051);
    await portAvailable(3000);
    if (built && !existsSync('.next/BUILD_ID')) throw new DatabaseConfigError('Run npm run build before using --built.');
  }

  const env = { ...process.env, PAL_DATABASE_DIRECT_URL: '', MEHMAAN_CORE_ENABLED: 'true', MEHMAAN_CORE_DEV_HOST: host,
    MEHMAAN_CORE_SERVICE_TOKEN: randomBytes(32).toString('hex'), MEHMAAN_CORE_SERVICE_URL: api,
    MEHMAAN_SIMULATION: '', NEXT_TELEMETRY_DISABLED: '1', OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '1' };
  await checkPal(target.pooled);
  preflight(process.execPath, ['tooling/cloud-db.mjs', '--host', host, '--database', target.database],
    { ...process.env, MEHMAAN_CLOUD_PAL_ROLE: target.pooled.username },
    'Database preflight failed. Verify PAL_DATABASE_DIRECT_URL, migration checksums and both runtime roles.', true);
  console.log('Neon migrations, restricted runtime roles and PAL state verified.');
  preflight(python, ['-m', 'brain.local_preflight'], env,
    'CORE preflight failed. Check CORE_PYTHON, MEHMAAN_CORE_DATABASE_URL and MEHMAAN_ARTIFACT_ROOT.', true);

  if (!checkOnly) {
    if (fresh && existsSync('.next/dev')) {
      const archive = '.mehmaan/next-dev-archive/' + Date.now() + '-' + process.pid;
      try {
        mkdirSync('.mehmaan/next-dev-archive', { recursive: true });
        renameSync('.next/dev', archive);
      } catch (error) {
        throw new DatabaseConfigError('Could not archive .next/dev (' + error.code + '). Close processes using this checkout and retry.');
      }
      console.log('Archived previous Next.js development output to ' + archive);
    }
    start('CORE API', python, ['-m', 'uvicorn', 'brain.main:app', '--host', '127.0.0.1', '--port', '8051', '--no-access-log'], env);
    const headers = { authorization: 'Bearer ' + env.MEHMAAN_CORE_SERVICE_TOKEN, 'x-core-kind': 'hotel', 'x-core-scope': 'hotel' };
    await waitFor('CORE API', api + '/readyz', {}, 35000);
    await waitFor('CORE authorization', api + '/ready', { headers }, 15000);
    const workerStarted = Date.now();
    start('Experience collector', python, ['-m', 'brain.worker'], env);
    let learningReady = false;
    start('Learning worker', python, ['-m', 'brain.learning.worker'], env, line => {
      if (line === 'INFO mehmaan.training learning_worker_ready') learningReady = true;
    });
    await waitFor('Experience collector heartbeat', api + '/ready', { headers }, 35000, async response => {
      if (!response.ok) return false;
      const status = await response.json();
      return status.worker === 'online' && Date.parse(status.lastHeartbeat) >= workerStarted - 2000;
    });
    const learningDeadline = Date.now() + 35000;
    while (!stopping && !learningReady && Date.now() < learningDeadline) await pause(250);
    if (!learningReady) throw new DatabaseConfigError('Learning worker did not confirm database connectivity.');
    console.log('Learning worker connected.');
    start('Next.js', process.execPath, ['node_modules/next/dist/bin/next', ...(built ? ['start'] : ['dev', '--webpack']),
      '-H', '127.0.0.1', '-p', '3000'], env);
    await waitFor('Website', site + '/', {}, 120000);
    await waitFor('Sign-in', site + '/login', {}, 120000);
    console.log('Website ' + site + ' | Sign-in ' + site + '/login | Command Centre ' + site + '/core | CORE health ' + api + '/readyz');
    console.log('PAL access: ' + (process.env.PAL_ACCESS_MODE || 'demo') + '. Worker sign-in is available in hotel mode.');
    console.log('Press Ctrl+C in this terminal to stop the local stack.');
  }
} catch (error) {
  if (!stopping) console.error(error instanceof DatabaseConfigError ? error.message : 'CORE launcher could not start.');
  stop(1);
}
