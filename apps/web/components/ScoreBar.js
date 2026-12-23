import { scoreBand } from '../lib/format';

const bandColour = {
  excellent: 'bg-emerald-500',
  good: 'bg-lime-500',
  'needs-work': 'bg-amber-500',
  poor: 'bg-red-500',
  unknown: 'bg-slate-300',
};

export function ScoreBar({ label, value }) {
  const band = scoreBand(value);
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-slate-600">
        <span>{label}</span>
        <span>{Number.isFinite(value) ? value : '-'}</span>
      </div>
      <div className="h-2 w-full rounded bg-slate-200">
        <div className={`h-2 rounded ${bandColour[band]}`} style={{ width: `${Number.isFinite(value) ? value : 0}%` }} />
      </div>
    </div>
  );
}
