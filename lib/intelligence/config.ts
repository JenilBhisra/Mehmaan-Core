type Environment = Record<string, string | undefined>;

export function coreEnabled(env: Environment = process.env) {
  return env.MEHMAAN_CORE_ENABLED === 'true' && !env.MEHMAAN_SIMULATION &&
    (!env.VERCEL || env.MEHMAAN_CORE_HOSTED === 'true') &&
    (!env.VERCEL_ENV || env.MEHMAAN_CORE_HOSTED === 'true');
}

export function judgeRehearsal(env: Environment = process.env) {
  if (env.MEHMAAN_JUDGE_REHEARSAL !== '1' || env.MEHMAAN_CORE_HOSTED === 'true' ||
      env.MEHMAAN_CORE_DEV_HOST !== '127.0.0.1' || !coreEnabled(env)) return false;
  try {
    const url = new URL(env.PAL_DATABASE_URL ?? '');
    return url.hostname === '127.0.0.1' && url.port === '55456' && url.pathname === '/mehmaan_core_test_judge';
  } catch { return false; }
}

export function coreServiceOrigin(env: Environment = process.env) {
  const hosted = env.MEHMAAN_CORE_HOSTED === 'true';
  const token = env.MEHMAAN_CORE_SERVICE_TOKEN;
  if (!coreEnabled(env) || !token || token.length < 32) return;
  let url: URL;
  try { url = new URL(env.MEHMAAN_CORE_SERVICE_URL || (hosted ? '' : 'http://127.0.0.1:8051')); }
  catch { return; }
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return;
  if (hosted ? url.protocol === 'https:' && !url.port && url.hostname.endsWith('.code.run') :
    url.protocol === 'http:' && url.hostname === '127.0.0.1') return url;
}

export function verifiedCoreDatabase(connection: string, env: Environment = process.env) {
  if (!coreEnabled(env)) return false;
  let url: URL;
  try { url = new URL(connection); } catch { return false; }
  if (env.MEHMAAN_CORE_HOSTED === 'true') {
    const host = env.MEHMAAN_CORE_NEON_HOST;
    const database = env.MEHMAAN_CORE_NEON_DATABASE;
    return Boolean(coreServiceOrigin(env) && host && database && /^ep-[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9.-]+\.neon\.tech$/.test(host) &&
      !host.split('.')[0].endsWith('-pooler') && ['postgres:', 'postgresql:'].includes(url.protocol) &&
      /^mehmaan_pal_[a-z0-9_]{1,32}$/.test(url.username) && url.password && url.hostname === host.replace('.', '-pooler.') &&
      /^[A-Za-z0-9_-]+$/.test(database) && url.pathname === '/' + database &&
      (!url.port || url.port === '5432') && !url.hash && url.searchParams.getAll('sslmode').length === 1 &&
      url.searchParams.get('sslmode') === 'verify-full' && [...url.searchParams.keys()].every(key => ['sslmode', 'channel_binding'].includes(key)) &&
      (!url.searchParams.has('channel_binding') || url.searchParams.getAll('channel_binding').join() === 'require'));
  }
  const host = env.MEHMAAN_CORE_DEV_HOST;
  if (!host) return false;
  if (host === '127.0.0.1') return url.hostname === host && /^\/mehmaan_core_(test|phase1)_/.test(url.pathname);
  return /^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(host)
    && url.hostname === host.replace('.', '-pooler.') && url.pathname === '/neondb'
    && (!url.port || url.port === '5432');
}
