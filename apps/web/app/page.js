import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="space-y-8">
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold">FlowPilot</h1>
        <p className="max-w-xl text-slate-600">
          Add a website, get an audit on a schedule, and see what to fix first. Every run is scored and
          stored, and the paid plans turn the report into a short list of things to change.
        </p>
        <div className="flex gap-3">
          <Link className="rounded bg-brand px-4 py-2 text-white" href="/signup">
            Create account
          </Link>
          <Link className="rounded border px-4 py-2" href="/login">
            Log in
          </Link>
        </div>
      </div>
      <dl className="grid gap-4 sm:grid-cols-3">
        {[
          ['13 checks', 'HTTPS, status, speed, page size, title, meta, H1s, alt text, links, robots, sitemap, structured data.'],
          ['Plan limits', 'Free gets one site daily. Pro gets ten hourly. Business gets fifteen minute runs.'],
          ['Stored history', 'Every run keeps its score, its checks and the AI suggestions that came from it.'],
        ].map(([title, body]) => (
          <div key={title} className="rounded border border-slate-200 bg-white p-4">
            <dt className="font-medium">{title}</dt>
            <dd className="mt-1 text-sm text-slate-600">{body}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
