'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/useSession';
import { Nav } from '../../components/Nav';
import { StateBlock } from '../../components/StateBlock';
import { plural, relativeTime } from '../../lib/format';

export default function DashboardPage() {
  const { user, loading } = useSession();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && !user) router.push('/login');
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    apiFetch('/websites')
      .then(setData)
      .catch((problem) => setError(problem.message));
  }, [user]);

  if (loading) return <StateBlock state="loading" />;
  if (!user) return null;

  return (
    <main>
      <Nav user={user} />
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Dashboard</h1>
            <p className="text-sm text-slate-600">
              {data ? `${plural(data.websites.length, 'website')} on the ${data.plan} plan` : 'Loading your sites'}
            </p>
          </div>
          <Link className="rounded bg-brand px-4 py-2 text-white" href="/websites">
            Add a website
          </Link>
        </div>

        {error ? <StateBlock state="error" message={error} /> : null}
        {!data && !error ? <StateBlock state="loading" /> : null}

        {data && data.websites.length === 0 ? (
          <StateBlock state="empty" message="No websites yet. Add one and the first audit runs straight away." />
        ) : null}

        {data && data.websites.length > 0 ? (
          <div className="overflow-x-auto rounded border border-slate-200 bg-white">
            <table className="w-full min-w-0 sm:min-w-[520px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Website</th>
                  <th className="px-4 py-2">Score</th>
                  <th className="px-4 py-2">Last run</th>
                  <th className="hidden px-4 py-2 sm:table-cell">Schedule</th>
                  <th className="hidden px-4 py-2 sm:table-cell">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.websites.map((site) => (
                  <tr key={site.id} className="border-t border-slate-100">
                    <td className="px-4 py-2">
                      <Link className="underline" href={`/websites/${site.id}`}>
                        {site.label || site.domain}
                      </Link>
                      <div className="text-xs text-slate-500">{site.url}</div>
                    </td>
                    <td className="px-4 py-2">{site.lastScore ?? '-'}</td>
                    <td className="whitespace-nowrap px-4 py-2">{site.lastRunAt ? relativeTime(site.lastRunAt) : 'not yet'}</td>
                    <td className="hidden px-4 py-2 sm:table-cell">{site.scheduleMinutes} min</td>
                    <td className="hidden px-4 py-2 sm:table-cell">{site.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </main>
  );
}
