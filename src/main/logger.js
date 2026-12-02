// Small file logger. One file per day in <userData>/logs. API keys are never
// passed to it; callers log masked key labels only.
const fs = require('fs');
const path = require('path');

let logDir = null;

function init(dir) {
  logDir = dir;
  try {
    fs.mkdirSync(logDir, { recursive: true });
  } catch (_) {
    logDir = null;
  }
}

function write(level, scope, message, data) {
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} [${scope}] ${message}${data ? ' ' + safeJson(data) : ''}`;
  if (process.env.WHYSLY_DEBUG || level === 'error') console.log(line);
  if (!logDir) return;
  const file = path.join(logDir, `whysly-${new Date().toISOString().slice(0, 10)}.log`);
  fs.appendFile(file, line + '\n', () => {});
}

function safeJson(data) {
  try {
    return JSON.stringify(data);
  } catch (_) {
    return String(data);
  }
}

function scope(name) {
  return {
    info: (message, data) => write('info', name, message, data),
    warn: (message, data) => write('warn', name, message, data),
    error: (message, data) => write('error', name, message, data)
  };
}

module.exports = { init, scope };
