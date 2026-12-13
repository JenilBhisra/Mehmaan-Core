import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Dashboard from '../../../front-desk/intelligence/Dashboard';
import css from '../../../front-desk/intelligence/core.module.css';
import { authorizeDashboardSession } from '../../../lib/intelligence/auth';
import { verifiedCoreDatabase } from '../../../lib/intelligence/config';

export default async function CorePage({ params }: { params: Promise<{ section?: string[] }> }) {
  const request = new Request('http://localhost/core', { headers: await headers() });
  const auth = await authorizeDashboardSession(request).catch(() => null);
  if (auth?.status !== 200) notFound();
  const { section } = await params;
  const hotel = auth.scope.kind === 'hotel';
  if (!verifiedCoreDatabase(process.env.PAL_DATABASE_URL || '')) {
    if (!hotel) notFound();
    return <div className={css.shell}>
      <header className={css.top}><Link href="/login" className={css.desk}>← Back to Reception</Link></header>
      <main className={css.main}>
        <div className={css.heading}><div>
          <h1>{section?.[0] === 'evolution' ? 'ML Models' : 'Brain'}</h1>
          <p role="status">CORE is offline. The Brain tools and model registry need the CORE service and its configured database.</p>
        </div></div>
      </main>
    </div>;
  }
  return <Dashboard section={section?.[0] ?? 'overview'} operations={section?.[0] === 'digital-twin' && section[1] === 'operations'}
    hotel={hotel} />;
}
