import pg from 'pg';
import { parseArgs } from 'node:util';
import { applyMigrations, verifyMigrationHistory } from '../brain/migrate.mjs';
import { verifyRole } from './core-runtime.mjs';

const { values } = parseArgs({ options: { host: { type: 'string' }, database: { type: 'string' }, apply: { type: 'boolean' } } });

async function run() {
  const { host, database, apply } = values;
  if (!/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(host ?? '') ||
      host.split('.')[0].endsWith('-pooler') || !/^[A-Za-z0-9_-]+$/.test(database ?? '')) {
    throw new Error('Pass the independently verified direct Neon hostname and database name.');
  }
  const url = new URL(process.env.PAL_DATABASE_DIRECT_URL ?? '');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== host || url.pathname !== '/' + database ||
      (url.port && url.port !== '5432') || !url.username || !url.password || url.hash ||
      url.username === 'mehmaan_core_runtime' || url.username.startsWith('mehmaan_pal_') ||
      url.searchParams.getAll('sslmode').length !== 1 || url.searchParams.get('sslmode') !== 'verify-full' ||
      [...url.searchParams.keys()].some(key => !['sslmode', 'channel_binding'].includes(key)) ||
      (url.searchParams.has('channel_binding') && url.searchParams.getAll('channel_binding').join() !== 'require')) {
    throw new Error('Migration credentials do not match the approved target.');
  }
  const client = new pg.Client({ host, database, user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    port: 5432, ssl: { rejectUnauthorized: true, servername: host }, enableChannelBinding: true, connectionTimeoutMillis: 10000 });
  try {
    await client.connect();
    if (!client.connection.stream.authorized) throw new Error('Neon TLS verification failed.');
    if (apply) await applyMigrations(client);
    await client.query('BEGIN READ ONLY');
    await client.query("SET LOCAL statement_timeout='10s'");
    const history = await verifyMigrationHistory(client);
    if (history.pending.length) throw new Error('CORE migrations are pending.');
    const runtime = await verifyRole(client);
    const pal = process.env.MEHMAAN_CLOUD_PAL_ROLE;
    if (!/^mehmaan_pal_[a-z0-9_]{1,32}$/.test(pal ?? '')) throw new Error('Provide the restricted PAL runtime role.');
    const { rows: [acl] } = await client.query(`SELECT
      r.rolcanlogin AND NOT (r.rolsuper OR r.rolbypassrls OR r.rolcreatedb OR r.rolcreaterole OR r.rolinherit)
        AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid) AS restricted,
      has_schema_privilege(r.oid,'public','CREATE') OR has_schema_privilege(r.oid,'mehmaan_core','CREATE')
        OR has_database_privilege(r.oid,current_database(),'CREATE') AS ddl,
      has_table_privilege(r.oid,'mehmaan_core.brain_memories','SELECT,INSERT,UPDATE,DELETE') OR
        has_table_privilege(r.oid,'mehmaan_core.brain_models','SELECT,INSERT,UPDATE,DELETE') OR
        has_function_privilege(r.oid,'mehmaan_core.active_stay_memory_summary()','EXECUTE') AS private_data,
      has_table_privilege(r.oid,'public.mehmaan_pal_state','SELECT') AND
        has_column_privilege(r.oid,'public.mehmaan_pal_state','payload','UPDATE') AND
        has_table_privilege(r.oid,'public.mehmaan_demo','SELECT') AND
        has_table_privilege(r.oid,'public.mehmaan_demo','INSERT') AND
        has_column_privilege(r.oid,'public.mehmaan_demo','payload','UPDATE') AS pal_state,
      (SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname='mehmaan_core' AND p.proname IN ('append_pal_event','record_stay_lifecycle',
            'publish_operations_event','publish_learning_activity') AND p.prosecdef
          AND pg_get_userbyid(p.proowner)='mehmaan_core_append' AND has_function_privilege(r.oid,p.oid,'EXECUTE')) AS publishers
      FROM pg_roles r WHERE r.rolname=$1`, [pal]);
    if (!acl?.restricted || acl.ddl || acl.private_data || !acl.pal_state || acl.publishers !== 4) {
      throw new Error('The PAL runtime grants failed verification.');
    }
    await client.query('ROLLBACK');
    console.log(JSON.stringify({ migrations: history.applied.map(row => row.version), runtimeGrants: runtime.tableGrantsVerified,
      palPublishers: acl.publishers }));
  } finally { await client.end().catch(() => {}); }
}

run().catch(error => {
  console.error('Cloud database check failed. Verify the independently confirmed endpoint, migrations and role grants.', error.code ?? '');
  process.exitCode = 1;
});
