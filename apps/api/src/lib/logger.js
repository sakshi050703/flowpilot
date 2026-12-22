// One place to change when a real logger is added. Mocked email uses the same idea.
const levels = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel = levels[process.env.LOG_LEVEL ?? 'info'] ?? levels.info;

function write(level, message, meta) {
  if (levels[level] < minLevel) return;
  const line = { ts: new Date().toISOString(), level, message, ...(meta ?? {}) };
  const out = level === 'error' ? console.error : console.log;
  out(JSON.stringify(line));
}

export const logger = {
  debug: (m, meta) => write('debug', m, meta),
  info: (m, meta) => write('info', m, meta),
  warn: (m, meta) => write('warn', m, meta),
  error: (m, meta) => write('error', m, meta),
};
