'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/useSession';
import { Nav } from '../../components/Nav';
import { StateBlock } from '../../components/StateBlock';
import { relativeTime } from '../../lib/format';

export default function AdminPage() {
  const { user, loading } = useSession();
  const router = useRouter();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && !user) router.push('/login');
    if (!loading && user && user.role !== 'admin') router.push('/dashboard');
  }, [loading, user, router]);

  const load = useCallback(() => {
    apiFetch('/admin/users')
      .then((body) => {
        setUsers(body.users);
        setError('');
      })
      .catch((problem) => setError(problem.message));
  }, []);

  useEffect(() => {
    if (user && user.role === 'admin') load();
  }, [user, load]);

  async function toggle(account) {
    const action = account.disabled ? 'enable' : 'disable';
    await apiFetch(`/admin/users/${account.id}/${action}`, { method: 'POST' }).catch((problem) =>
      setError(problem.message),
    );
    load();
  }

  if (loading) return <StateBlock state="loading" />;
  if (!user) return null;

  return (
    <main>
      <Nav user={user} />
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Admin</h1>
        {error ? <StateBlock state="error" message={error} onRetry={load} /> : null}
        {!users && !error ? <StateBlock state="loading" /> : null}
        {users ? (
          <div className="overflow-x-auto rounded border border-slate-200 bg-white">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">User</th>
                  <th className="px-4 py-2">Plan</th>
                  <th className="px-4 py-2">Sites</th>
                  <th className="px-4 py-2">Last run</th>
                  <th className="px-4 py-2">State</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {users.map((account) => (
                  <tr key={account.id} className="border-t border-slate-100">
                    <td className="px-4 py-2">
                      {account.email}
                      <div className="text-xs text-slate-500">{account.role}</div>
                    </td>
                    <td className="px-4 py-2 capitalize">{account.plan}</td>
                    <td className="px-4 py-2">{account.websiteCount}</td>
                    <td className="whitespace-nowrap px-4 py-2">{account.lastRunAt ? relativeTime(account.lastRunAt) : 'never'}</td>
                    <td className="px-4 py-2">{account.disabled ? 'disabled' : 'active'}</td>
                    <td className="px-4 py-2">
                      <button type="button" className="rounded border px-3 py-1 text-xs" onClick={() => toggle(account)}>
                        {account.disabled ? 'Enable' : 'Disable'}
                      </button>
                    </td>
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
