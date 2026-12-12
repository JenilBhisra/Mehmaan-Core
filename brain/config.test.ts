import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { applicationDatabase, coreConfiguration, verifyDevelopmentTarget } from '../lib/database-config';
import { coreServiceOrigin, verifiedCoreDatabase } from '../lib/intelligence/config';
import { localArtifactStore } from './artifact-store.mts';

const host = 'ep-example-123.region.aws.neon.tech';
const connections = {
  PAL_DATABASE_URL: 'postgres://user:password@ep-example-123-pooler.region.aws.neon.tech/neondb',
  PAL_DATABASE_DIRECT_URL: `postgres://user:password@${host}/neondb`,
};

it('selects the configured app backend and keeps CORE disabled by default', () => {
  expect(applicationDatabase({}).kind).toBe('sqlite');
  expect(applicationDatabase({ PAL_DATABASE_DIRECT_URL: connections.PAL_DATABASE_DIRECT_URL }).kind).toBe('sqlite');
  expect(applicationDatabase(connections).kind).toBe('postgres');
  expect(() => applicationDatabase({ PAL_DATABASE_URL: 'invalid-url' })).toThrow('PAL_DATABASE_URL');
  expect(() => applicationDatabase({ VERCEL: '1' })).toThrow('required');
  expect(coreConfiguration({}).enabled).toBe(false);
  expect(coreConfiguration({ ...connections, MEHMAAN_CORE_ENABLED: 'true' }).enabled).toBe(true);
  expect(() => coreConfiguration({ MEHMAAN_CORE_ENABLED: 'yes' })).toThrow('true or false');
  expect(() => coreConfiguration({ MEHMAAN_CORE_ENABLED: 'true' })).toThrow('requires PAL_DATABASE_URL');
});

it('requires the exact verified development endpoint and rejects target overrides', () => {
  expect(verifyDevelopmentTarget(connections, host).database).toBe('neondb');
  expect(() => verifyDevelopmentTarget(connections, undefined)).toThrow('Neon Console');
  expect(() => verifyDevelopmentTarget(connections, 'ep-other.region.aws.neon.tech')).toThrow('do not match');
  expect(() => verifyDevelopmentTarget({
    ...connections, PAL_DATABASE_DIRECT_URL: connections.PAL_DATABASE_URL,
  }, host)).toThrow('do not match');
  expect(() => verifyDevelopmentTarget({
    ...connections, PAL_DATABASE_DIRECT_URL: connections.PAL_DATABASE_DIRECT_URL + '?host=another.example',
  }, host)).toThrow('overrides');
});

it('requires explicit hosted CORE, Northflank HTTPS and the pinned Neon pooler for Vercel', () => {
  const env = {
    VERCEL: '1', VERCEL_ENV: 'production', MEHMAAN_CORE_ENABLED: 'true', MEHMAAN_CORE_HOSTED: 'true',
    MEHMAAN_CORE_SERVICE_TOKEN: 'x'.repeat(43), MEHMAAN_CORE_SERVICE_URL: 'https://core.example.code.run',
    MEHMAAN_CORE_NEON_HOST: host, MEHMAAN_CORE_NEON_DATABASE: 'neondb',
  };
  const pooled = connections.PAL_DATABASE_URL.replace('//user:', '//mehmaan_pal_fixture:') + '?sslmode=verify-full';
  expect(verifiedCoreDatabase(pooled, env)).toBe(true);
  expect(verifiedCoreDatabase(pooled, { ...env, MEHMAAN_CORE_HOSTED: 'false' })).toBe(false);
  expect(verifiedCoreDatabase(pooled + '&host=outside.example', env)).toBe(false);
  expect(verifiedCoreDatabase(pooled.replace('?sslmode=verify-full', ''), env)).toBe(false);
  expect(verifiedCoreDatabase(pooled.replace('mehmaan_pal_fixture', 'owner'), env)).toBe(false);
  expect(verifiedCoreDatabase(connections.PAL_DATABASE_DIRECT_URL + '?sslmode=verify-full', env)).toBe(false);
  for (const endpoint of ['http://core.example.code.run', 'https://127.0.0.1:8051',
    'https://core.example.code.run/redirect', 'https://code.run.other.example']) {
    expect(coreServiceOrigin({ ...env, MEHMAAN_CORE_SERVICE_URL: endpoint })).toBeUndefined();
  }
});

it('stores an immutable local artifact version and verifies its checksum', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mehmaan-artifact-'));
  try {
    const store = localArtifactStore(root);
    const version = { task: 'intent', modelId: randomUUID(), version: 1 } as const;
    const bytes = Buffer.from('test bytes');
    const metadata = await store.put(version, bytes);
    expect(await store.put(version, bytes)).toEqual(metadata);
    expect(await store.read(version, metadata.checksum)).toEqual(bytes);
    await expect(store.put(version, Buffer.from('different'))).rejects.toThrow('different bytes');
    await writeFile(join(root, 'intent', version.modelId, 'v1', 'artifact.bin'), 'tampered');
    await expect(store.read(version, metadata.checksum)).rejects.toThrow('checksum');
    await expect(store.put({ ...version, modelId: '../outside' }, bytes)).rejects.toThrow('Invalid');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
