'use client';

import { useState } from 'react';
import { apiFetch } from '../../../lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
      setMessage('If that email exists, a reset link has been sent.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-semibold">Reset password</h1>
      <p className="max-w-md text-sm text-slate-600">
        Email is mocked in this build, so the reset link is written to the server log instead of your inbox.
      </p>
      <form onSubmit={submit} className="max-w-sm space-y-3">
        <input
          className="w-full rounded border border-slate-300 px-3 py-2"
          type="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <button type="submit" disabled={busy} className="rounded bg-brand px-4 py-2 text-white disabled:opacity-60">
          {busy ? 'Sending...' : 'Send reset link'}
        </button>
      </form>
      {message ? <p className="text-sm text-slate-700">{message}</p> : null}
    </main>
  );
}
