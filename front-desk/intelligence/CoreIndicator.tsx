'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { coreStatus } from './contracts';

export default function CoreIndicator({ hotel = false }: { hotel?: boolean }) {
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch('/api/core/health', { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 403 || (!hotel && response.status === 404)) {
          setStatus(null);
          return;
        }
        if (!response.ok) { setStatus('Offline'); return; }
        const report = await response.json();
        setStatus(coreStatus(report));
      } catch { if (!controller.signal.aborted) setStatus('Offline'); }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [hotel]);
  if (!hotel) return status && <Link href="/core" prefetch={false}>CORE · {status}</Link>;
  return <>
    <Link href="/core" prefetch={false}>Brain{status && <span className="ops-nav-count">{status}</span>}</Link>
    <Link href="/core/evolution" prefetch={false}>ML Models</Link>
    {status && status !== 'Offline' && <Link href="/core/digital-twin/operations" prefetch={false}>Predictive Operations</Link>}
  </>;
}
