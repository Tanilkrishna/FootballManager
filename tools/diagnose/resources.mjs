import os from 'node:os';

export function getMemorySnapshot() {
  const proc = process.memoryUsage();
  return {
    systemTotalBytes: os.totalmem(),
    systemFreeBytes: os.freemem(),
    processRssBytes: proc.rss,
    processHeapUsedBytes: proc.heapUsed,
    processHeapTotalBytes: proc.heapTotal,
  };
}

export function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return 'unavailable';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = -1;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(2)} ${units[idx]}`;
}

export function formatDuration(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return 'unavailable';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}
