export function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function scoreBand(score) {
  if (!Number.isFinite(score)) return 'unknown';
  if (score >= 90) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 50) return 'needs-work';
  return 'poor';
}

export function relativeTime(date, now = new Date()) {
  const then = new Date(date).getTime();
  if (!Number.isFinite(then)) return 'unknown';
  const diffSeconds = Math.round((now.getTime() - then) / 1000);
  if (diffSeconds < 60) return 'just now';
  const minutes = Math.round(diffSeconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export function formatSchedule(minutes) {
  if (minutes % 1440 === 0) return minutes === 1440 ? 'Daily' : `Every ${minutes / 1440} days`;
  if (minutes % 60 === 0) return minutes === 60 ? 'Hourly' : `Every ${minutes / 60} hours`;
  return `Every ${minutes} min`;
}
