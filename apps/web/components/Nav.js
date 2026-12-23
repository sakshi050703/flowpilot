'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { logout } from '../lib/api';

export function Nav({ user }) {
  const router = useRouter();

  async function signOut() {
    await logout().catch(() => {});
    router.push('/login');
  }

  return (
    <header className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <div className="flex items-center gap-4">
        <Link href="/dashboard" className="text-lg font-semibold">
          FlowPilot
        </Link>
        {user ? (
          <nav className="flex gap-3 text-sm text-slate-600">
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/websites">Websites</Link>
            <Link href="/billing">Billing</Link>
            {user.role === 'admin' ? <Link href="/admin">Admin</Link> : null}
          </nav>
        ) : null}
      </div>
      {user ? (
        <div className="flex items-center gap-3 text-sm">
          <span className="text-slate-500">{user.email}</span>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs uppercase text-slate-600">{user.plan}</span>
          <button onClick={signOut} type="button" className="rounded border px-3 py-1">
            Sign out
          </button>
        </div>
      ) : (
        <Link href="/login" className="text-sm">
          Log in
        </Link>
      )}
    </header>
  );
}
