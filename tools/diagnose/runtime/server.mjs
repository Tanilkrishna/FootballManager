import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertIsolatedDatabase } from '../safety.mjs';

export function getFreeLoopbackPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3199;
      srv.close(() => resolve(port));
    });
  });
}

function killServerTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already exited
    }
  }
}

export async function prepareIsolatedRuntimeDb(repoRoot, workerId, tracker) {
  const testingUrl = pathToFileURL(path.join(repoRoot, 'packages/db/dist/testing.js')).href;
  const { prepareTestDatabase } = await import(testingUrl);
  const dbUrl = prepareTestDatabase({ workerId, forceRebuild: true });
  const dbPath = assertIsolatedDatabase(dbUrl, repoRoot);
  if (tracker) tracker.track(dbPath);
  return { dbUrl, dbPath };
}

export async function startIsolatedNextServer({ repoRoot, dbUrl, logFile, startupTimeoutMs = 45_000 }) {
  const webDir = path.join(repoRoot, 'apps/web');
  const nextBin = path.join(webDir, 'node_modules/next/dist/bin/next');
  if (!fs.existsSync(path.join(webDir, '.next'))) {
    throw new Error('Missing apps/web/.next build. Run `pnpm build` before starting isolated server.');
  }

  assertIsolatedDatabase(dbUrl, repoRoot);
  const port = await getFreeLoopbackPort();
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const logStream = fs.createWriteStream(logFile, { flags: 'w' });

  const startMs = Date.now();
  let exitedEarly = null;

  const proc = spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
    cwd: webDir,
    env: {
      ...process.env,
      DATABASE_URL: dbUrl,
      FBM_TEST_MODE: '1',
      NODE_ENV: 'production',
      NODE_PATH: path.join(repoRoot, 'packages/db/node_modules'),
    },
    windowsHide: true,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  proc.stdout?.on('data', (c) => logStream.write(c));
  proc.stderr?.on('data', (c) => logStream.write(c));
  proc.on('exit', (code, signal) => {
    exitedEarly = `code=${code}, signal=${signal}`;
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + startupTimeoutMs;

  while (Date.now() < deadline) {
    if (exitedEarly) {
      logStream.end();
      throw new Error(`Isolated Next.js server exited prematurely (${exitedEarly}). See ${logFile}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/clubs?limit=1`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        return {
          baseUrl,
          port,
          pid: proc.pid,
          startupMs: Date.now() - startMs,
          async request(method, routePath, body = undefined, timeoutMs = 30_000) {
            const reqStart = Date.now();
            const headers = body !== undefined ? { 'Content-Type': 'application/json' } : {};
            const res = await fetch(`${baseUrl}${routePath}`, {
              method,
              headers,
              body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
              signal: AbortSignal.timeout(timeoutMs),
            });
            const text = await res.text();
            let json = null;
            try {
              json = text ? JSON.parse(text) : null;
            } catch {
              json = null;
            }
            return {
              status: res.status,
              durationMs: Date.now() - reqStart,
              sizeBytes: Buffer.byteLength(text, 'utf8'),
              json,
              rawText: text.slice(0, 2048),
            };
          },
          async stop() {
            killServerTree(proc.pid);
            logStream.end();
          },
        };
      }
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  killServerTree(proc.pid);
  logStream.end();
  throw new Error(`Isolated Next.js server failed to become ready within ${startupTimeoutMs}ms.`);
}
