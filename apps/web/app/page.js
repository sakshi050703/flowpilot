import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="space-y-6">
      <h1 className="text-3xl font-semibold">FlowPilot</h1>
      <p className="text-slate-600">
        Add your website, get a scored audit on a schedule, and see what to fix first.
      </p>
      <div className="flex gap-3">
        <Link className="rounded bg-brand px-4 py-2 text-white" href="/signup">
          Create account
        </Link>
        <Link className="rounded border px-4 py-2" href="/login">
          Log in
        </Link>
      </div>
      <p className="text-sm text-slate-500">TODO(step 8): landing copy, plan table, demo credentials.</p>
    </main>
  );
}
