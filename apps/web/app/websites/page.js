'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/useSession';
import { Nav } from '../../components/Nav';
import { StateBlock } from '../../components/StateBlock';
import { formatSchedule, relativeTime } from '../../lib/format';

export default function WebsitesPage() {
  const { user, loading } = useSession();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');
  const [schedule, setSchedule] = useState('');
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!loading && !user) router.push('/login');
  }, [loading, user, router]);

  const load = useCallback(() => {
    apiFetch('/websites')
      .then((body) => {
        setData(body);
        setError('');
      })
      .catch((problem) => setError(problem.message));
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function addWebsite(event) {
    event.preventDefault();
    setAdding(true);
    setFormError('');
    try {
      await apiFetch('/websites', {
        method: 'POST',
        body: JSON.stringify({ url, label: label || undefined, scheduleMinutes: schedule ? Number(schedule) : undefined }),
      });
      setUrl('');
      setLabel('');
      load();
    } catch (problem) {
      setFormError(problem.message);
    } finally {
      setAdding(false);
    }
  }

  async function remove(id) {
    await apiFetch(`/websites/${id}`, { method: 'DELETE' }).catch((problem) => setError(problem.message));
    load();
  }

  if (loading) return <StateBlock state="loading" />;
  if (!user) return null;

  return (
    <main>
      <Nav user={user} />
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Websites</h1>

        <form onSubmit={addWebsite} className="space-y-3 rounded border border-slate-200 bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm sm:col-span-2">
              Website URL
              <input
                className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                placeholder="https://example.com"
                required
                value={url}
                onChange={(event) => setUrl(event.target.value)}
              />
            </label>
            <label className="text-sm">
              Name (optional)
              <input
                className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </label>
          </div>
          <label className="block text-sm">
            How often to audit
            <select
              className="mt-1 w-full rounded border border-slate-300 px-3 py-2 sm:w-64"
              value={schedule}
              onChange={(event) => setSchedule(event.target.value)}
            >
              <option value="">Plan default</option>
              <option value="15">Every 15 minutes (Business)</option>
              <option value="60">Hourly (Pro)</option>
              <option value="1440">Daily (Free)</option>
            </select>
          </label>
          {formError ? <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p> : null}
          <button type="submit" disabled={adding} className="rounded bg-brand px-4 py-2 text-white disabled:opacity-60">
            {adding ? 'Checking the site...' : 'Add website'}
          </button>
          <p className="text-xs text-slate-500">
            The URL is checked before it is saved: the domain has to resolve and the site has to answer.
          </p>
        </form>

        {error ? <StateBlock state="error" message={error} onRetry={load} /> : null}
        {!data && !error ? <StateBlock state="loading" /> : null}
        {data && data.websites.length === 0 ? <StateBlock state="empty" message="No websites yet." /> : null}

        {data && data.websites.length > 0 ? (
          <ul className="space-y-3">
            {data.websites.map((site) => (
              <li key={site.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 bg-white p-4">
                <div>
                  <Link className="font-medium underline" href={`/websites/${site.id}`}>
                    {site.label || site.domain}
                  </Link>
                  <div className="text-xs text-slate-500">
                    {site.url} | {formatSchedule(site.scheduleMinutes)} | {site.status}
                  </div>
                </div>
                <div className="text-sm text-slate-600">
                  Score {site.lastScore ?? '-'} | {site.lastRunAt ? relativeTime(site.lastRunAt) : 'not run yet'}
                </div>
                <button type="button" className="rounded border px-3 py-1 text-sm" onClick={() => remove(site.id)}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </main>
  );
}
