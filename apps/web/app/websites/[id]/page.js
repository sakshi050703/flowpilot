'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/useSession';
import { Nav } from '../../../components/Nav';
import { StateBlock } from '../../../components/StateBlock';
import { ScoreBar } from '../../../components/ScoreBar';
import { relativeTime } from '../../../lib/format';

export default function WebsiteDetailPage() {
  const params = useParams();
  const id = params.id;
  const { user, loading } = useSession();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!loading && !user) router.push('/login');
  }, [loading, user, router]);

  const load = useCallback(() => {
    apiFetch(`/websites/${id}`)
      .then((body) => {
        setData(body);
        setError('');
      })
      .catch((problem) => setError(problem.message));
  }, [id]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function runNow() {
    setRunning(true);
    setNote('');
    try {
      const result = await apiFetch(`/websites/${id}/runs`, { method: 'POST' });
      setNote(result.status === 'success' ? 'Audit finished' : `Audit ${result.status}: ${result.reason ?? ''}`);
      load();
    } catch (problem) {
      setNote(problem.message);
    } finally {
      setRunning(false);
    }
  }

  if (loading) return <StateBlock state="loading" />;
  if (!user) return null;
  if (error) return <main><Nav user={user} /><StateBlock state="error" message={error} onRetry={load} /></main>;
  if (!data) return <main><Nav user={user} /><StateBlock state="loading" /></main>;

  const latest = data.runs.find((run) => run.status === 'success') ?? data.runs[0];

  return (
    <main>
      <Nav user={user} />
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{data.website.label || data.website.domain}</h1>
            <p className="text-sm text-slate-600">{data.website.url}</p>
          </div>
          <button
            type="button"
            onClick={runNow}
            disabled={running}
            className="rounded bg-brand px-4 py-2 text-white disabled:opacity-60"
          >
            {running ? 'Auditing...' : 'Run audit now'}
          </button>
        </div>
        {note ? <p className="text-sm text-slate-700">{note}</p> : null}

        {!latest ? <StateBlock state="empty" message="No runs yet. Press Run audit now." /> : null}

        {latest && latest.status === 'failed' ? (
          <StateBlock state="error" message={`Last run failed: ${latest.failureReason ?? 'unknown reason'}`} />
        ) : null}

        {latest && latest.report ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="space-y-3 rounded border border-slate-200 bg-white p-4">
              <div className="text-sm text-slate-500">Overall score</div>
              <div className="text-4xl font-semibold">{latest.report.overallScore}</div>
              <div className="space-y-3 pt-2">
                {Object.entries(latest.report.categories).map(([name, value]) => (
                  <ScoreBar key={name} label={name} value={value} />
                ))}
              </div>
            </section>

            <section className="space-y-2 rounded border border-slate-200 bg-white p-4 lg:col-span-2">
              <h2 className="font-medium">Checks</h2>
              <ul className="divide-y divide-slate-100 text-sm">
                {latest.report.checks.map((check) => (
                  <li key={check.id} className="flex items-start gap-3 py-2">
                    <span className={check.passed ? 'text-emerald-600' : 'text-red-600'}>{check.passed ? 'pass' : 'fail'}</span>
                    <div>
                      <div>{check.label}</div>
                      <div className="text-xs text-slate-500">{check.detail}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : null}

        {latest && latest.aiSuggestions ? (
          <section className="space-y-2 rounded border border-slate-200 bg-white p-4">
            <h2 className="font-medium">What to fix first</h2>
            <ul className="space-y-3 text-sm">
              {latest.aiSuggestions.map((item, index) => (
                <li key={`${item.title}-${index}`} className="rounded bg-slate-50 p-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-white px-2 py-0.5 text-xs uppercase text-slate-500">{item.priority}</span>
                    <span className="font-medium">{item.title}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{item.why}</p>
                  <p className="mt-1 text-slate-700">{item.action}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="text-sm text-slate-600">
            AI suggestions come with Pro and Business. Free keeps the scored report only.
          </p>
        )}

        <section className="space-y-2">
          <h2 className="font-medium">Run history</h2>
          <div className="overflow-x-auto rounded border border-slate-200 bg-white">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Started</th>
                  <th className="px-4 py-2">Trigger</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Score</th>
                  <th className="px-4 py-2">Attempt</th>
                </tr>
              </thead>
              <tbody>
                {data.runs.map((run) => (
                  <tr key={run.id} className="border-t border-slate-100">
                    <td className="px-4 py-2">{run.startedAt ? relativeTime(run.startedAt) : 'queued'}</td>
                    <td className="px-4 py-2">{run.trigger}</td>
                    <td className="px-4 py-2">{run.status}</td>
                    <td className="px-4 py-2">{run.overallScore ?? '-'}</td>
                    <td className="px-4 py-2">{run.attempt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
