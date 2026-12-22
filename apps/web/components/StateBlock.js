// One component for loading / empty / error so every screen handles all three.
export function StateBlock({ state, message, onRetry }) {
  if (state === 'loading') {
    return <div className="animate-pulse rounded border border-slate-200 bg-white p-4 text-slate-400">Loading…</div>;
  }
  if (state === 'empty') {
    return <div className="rounded border border-dashed border-slate-300 bg-white p-6 text-slate-500">{message ?? 'Nothing here yet.'}</div>;
  }
  if (state === 'error') {
    return (
      <div className="rounded border border-red-200 bg-red-50 p-4 text-red-700">
        <p>{message ?? 'Something went wrong.'}</p>
        {onRetry ? (
          <button className="mt-2 rounded border border-red-300 px-3 py-1 text-sm" onClick={onRetry} type="button">
            Try again
          </button>
        ) : null}
      </div>
    );
  }
  return null;
}
