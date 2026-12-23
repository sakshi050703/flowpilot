'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';
import { useSession } from '../../lib/useSession';
import { Nav } from '../../components/Nav';
import { StateBlock } from '../../components/StateBlock';
import { plural } from '../../lib/format';

const PLAN_COPY = {
  free: ['Free', 'One website, daily audits, report only.'],
  pro: ['Pro', 'Ten websites, hourly audits, AI suggestions.'],
  business: ['Business', 'Unlimited websites, fifteen minute audits, AI suggestions, queue priority.'],
};

export default function BillingPage() {
  const { user, loading } = useSession();
  const router = useRouter();
  const [plans, setPlans] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!loading && !user) router.push('/login');
  }, [loading, user, router]);

  const load = useCallback(() => {
    Promise.all([apiFetch('/billing/plans'), apiFetch('/billing/subscription')])
      .then(([planBody, subBody]) => {
        setPlans(planBody);
        setSubscription(subBody);
        setError('');
      })
      .catch((problem) => setError(problem.message));
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function upgrade(plan) {
    setBusy(plan);
    setNote('');
    try {
      const checkout = await apiFetch('/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      const result = await apiFetch('/billing/mock/pay', {
        method: 'POST',
        body: JSON.stringify({ session: checkout.session }),
      });
      setNote(result.applied ? `You are on ${result.plan} now.` : 'That payment was already applied.');
      load();
    } catch (problem) {
      setNote(problem.message);
    } finally {
      setBusy('');
    }
  }

  async function cancel() {
    setBusy('cancel');
    try {
      await apiFetch('/billing/cancel', { method: 'POST' });
      setNote('Plan cancelled. Extra websites are paused, not deleted.');
      load();
    } catch (problem) {
      setNote(problem.message);
    } finally {
      setBusy('');
    }
  }

  if (loading) return <StateBlock state="loading" />;
  if (!user) return null;

  return (
    <main>
      <Nav user={user} />
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Billing</h1>
        {error ? <StateBlock state="error" message={error} onRetry={load} /> : null}
        {subscription ? (
          <p className="text-sm text-slate-600">
            Current plan: <strong>{PLAN_COPY[subscription.plan]?.[0] ?? subscription.plan}</strong> ({subscription.status})
            {subscription.periodEnd ? ` until ${new Date(subscription.periodEnd).toLocaleDateString()}` : ''}.
            Payments run through a mock gateway, so no card is needed and nothing is charged.
          </p>
        ) : null}
        {note ? <p className="rounded bg-slate-100 px-3 py-2 text-sm">{note}</p> : null}

        <div className="grid gap-4 sm:grid-cols-3">
          {(plans?.plans ?? []).map((plan) => {
            const [name, copy] = PLAN_COPY[plan.id];
            const current = subscription?.plan === plan.id;
            return (
              <div key={plan.id} className="flex flex-col justify-between rounded border border-slate-200 bg-white p-4">
                <div>
                  <h2 className="font-medium">{name}</h2>
                  <p className="mt-1 text-sm text-slate-600">{copy}</p>
                  <p className="mt-2 text-sm text-slate-500">
                    {plan.maxWebsites === null ? 'Unlimited websites' : plural(plan.maxWebsites, 'website')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={current || busy !== '' || plan.id === 'free'}
                  onClick={() => upgrade(plan.id)}
                  className="mt-4 rounded bg-brand px-3 py-2 text-sm text-white disabled:opacity-40"
                >
                  {current ? 'Current plan' : plan.id === 'free' ? 'Included' : busy === plan.id ? 'Paying...' : 'Pay in test mode'}
                </button>
              </div>
            );
          })}
        </div>

        {subscription && subscription.plan !== 'free' ? (
          <button type="button" onClick={cancel} disabled={busy !== ''} className="rounded border px-4 py-2 text-sm">
            {busy === 'cancel' ? 'Cancelling...' : 'Cancel plan'}
          </button>
        ) : null}
      </div>
    </main>
  );
}
