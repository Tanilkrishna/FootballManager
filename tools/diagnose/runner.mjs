import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_BINARIES = new Set(['node', 'pnpm', 'python', 'git']);
const MAX_TAIL_BYTES = 32 * 1024;

export function resolveExecutable(command) {
  if (!ALLOWED_BINARIES.has(command)) {
    throw new Error(`Disallowed executable "${command}".`);
  }
  if (process.platform === 'win32' && command === 'pnpm') {
    return { bin: 'pnpm.cmd', useShell: true };
  }
  return { bin: command, useShell: false };
}

function killProcessTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // Process already exited
    }
  }
}

export function redactSecrets(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
    .replace(/([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY)[A-Z0-9_]*\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s\r\n]+)/gi, '$1[REDACTED]')
    .replace(/(postgres(?:ql)?:\/\/[^:]+:)[^@]+(@)/gi, '$1[REDACTED]$2');
}

export function runCommandCheck({
  command,
  args = [],
  cwd = process.cwd(),
  env = process.env,
  timeoutMs = 120_000,
  logFile,
  signal,
  streamToConsole = false,
}) {
  return new Promise((resolve) => {
    const startedAt = new Date();
    const startMs = Date.now();
    const { bin, useShell } = resolveExecutable(command);

    if (logFile) {
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
    }
    const logStream = logFile ? fs.createWriteStream(logFile, { flags: 'w' }) : null;

    let tail = '';
    const appendTail = (chunk) => {
      tail += chunk.toString('utf8');
      if (tail.length > MAX_TAIL_BYTES) {
        tail = tail.slice(tail.length - MAX_TAIL_BYTES);
      }
    };

    let timedOut = false;
    let interrupted = false;
    let settled = false;

    const child = spawn(bin, args, {
      cwd,
      env,
      shell: useShell,
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const forceFinishAfterKill = (reasonExitCode = 1) => {
      killProcessTree(child.pid);
      const graceTimer = setTimeout(() => {
        finish(reasonExitCode);
      }, 3_000);
      if (typeof graceTimer.unref === 'function') graceTimer.unref();
    };

    const onAbort = () => {
      interrupted = true;
      forceFinishAfterKill(1);
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    }

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            forceFinishAfterKill(1);
          }, timeoutMs)
        : null;

    const handleChunk = (chunk, isErr) => {
      const text = redactSecrets(chunk.toString('utf8'));
      if (logStream) logStream.write(text);
      appendTail(text);
      if (streamToConsole) {
        if (isErr) process.stderr.write(text);
        else process.stdout.write(text);
      }
    };

    child.stdout?.on('data', (d) => handleChunk(d, false));
    child.stderr?.on('data', (d) => handleChunk(d, true));

    const finish = (exitCode, spawnError = null) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      if (logStream) logStream.end();

      const endedAt = new Date();
      resolve({
        command: `${command} ${args.join(' ')}`.trim(),
        exitCode: typeof exitCode === 'number' ? exitCode : 1,
        startedAt: startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
        durationMs: Date.now() - startMs,
        timedOut,
        interrupted,
        spawnError: spawnError ? spawnError.message : null,
        tailOutput: tail,
        logFile: logFile || null,
      });
    };

    child.on('error', (err) => finish(1, err));
    child.on('close', (code) => finish(code));
  });
}
