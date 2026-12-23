'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { login, signup } from '../lib/api';

export function AuthForm({ mode }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'signup') await signup(email, password, name);
      else await login(email, password);
      router.push('/dashboard');
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-sm space-y-3">
      {mode === 'signup' ? (
        <label className="block text-sm">
          Name
          <input
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
          />
        </label>
      ) : null}
      <label className="block text-sm">
        Email
        <input
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
        />
      </label>
      <label className="block text-sm">
        Password
        <input
          className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        />
      </label>
      {error ? <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded bg-brand px-4 py-2 text-white disabled:opacity-60"
      >
        {busy ? 'Working...' : mode === 'signup' ? 'Create account' : 'Log in'}
      </button>
    </form>
  );
}
