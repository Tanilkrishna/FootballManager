import fs from 'node:fs';
import path from 'node:path';
import { STATUS } from './constants.mjs';
import { formatBytes, formatDuration } from './resources.mjs';
import { redactSecrets } from './runner.mjs';

export function aggregateVerdict(results, safetyCheck) {
  if (safetyCheck && !safetyCheck.ok) {
    return { status: STATUS.FAIL, safetyViolation: true };
  }

  let hasMandatoryFailure = false;
  let hasWarning = false;

  for (const r of results) {
    if (r.status === STATUS.FAIL || r.status === STATUS.BLOCKED) {
      if (r.mandatory !== false) hasMandatoryFailure = true;
      else hasWarning = true;
    } else if (r.status === STATUS.WARNING) {
      hasWarning = true;
    }
  }

  if (hasMandatoryFailure) return { status: STATUS.FAIL, safetyViolation: false };
  if (hasWarning) return { status: STATUS.WARNING, safetyViolation: false };
  return { status: STATUS.PASS, safetyViolation: false };
}

export function buildMarkdownReport(payload) {
  const {
    runId,
    mode,
    verdict,
    env,
    preDb,
    postDb,
    safetyComparison,
    testDbStats,
    cleanupResult,
    results,
  } = payload;

  const lines = [
    `# FBM_GAME Diagnostic Report (${runId})`,
    '',
    `- **Mode:** \`${mode}\``,
    `- **Overall Verdict:** **${verdict.status}**`,
    `- **Generated At:** ${payload.endedAt}`,
    `- **Total Duration:** ${formatDuration(payload.totalDurationMs)}`,
    '',
    '## Environment',
    `- **Node.js:** ${env.nodeVersion || 'unavailable'}`,
    `- **pnpm:** ${env.pnpmVersion || 'unavailable'}`,
    `- **TypeScript:** ${env.tscVersion || 'unavailable'}`,
    `- **Git Branch / HEAD:** \`${env.gitBranch || 'unknown'}\` @ \`${env.gitHead || 'unknown'}\``,
    `- **Git Dirty Entries:** ${env.gitStatusCount ?? 'unavailable'}`,
    '',
    '## Check Results',
    '| Check ID | Name | Status | Classification | Duration | Exit | Summary |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  ];

  for (const r of results) {
    lines.push(
      `| \`${r.id}\` | ${r.name} | **${r.status}** | \`${r.failureClassification}\` | ${formatDuration(r.durationMs)} | ${r.exitCode ?? '—'} | ${r.summary.replace(/\|/g, '\\|')} |`
    );
  }

  lines.push('', '## Core Database Integrity & Protection');
  lines.push(`- **Pre SHA-256:** \`${preDb?.sha256 || 'unavailable'}\``);
  lines.push(`- **Post SHA-256:** \`${postDb?.sha256 || 'unavailable'}\``);
  lines.push(`- **Career Saves:** ${preDb?.careerSaveCount ?? 'unavailable'} -> ${postDb?.careerSaveCount ?? 'unavailable'}`);
  lines.push(`- **Integrity Check:** ${postDb?.integrityCheck ?? 'unavailable'}`);
  lines.push(`- **Foreign Key Violations:** ${postDb?.foreignKeyViolations ?? 'unavailable'}`);
  lines.push(`- **Core DB Unchanged:** ${safetyComparison?.ok ? 'YES' : 'NO (' + safetyComparison?.violations?.join('; ') + ')'}`);

  lines.push('', '## Test Database Accumulation & Cleanup');
  lines.push(`- **Existing \`data/fbm_test*.db\` files:** ${testDbStats.count} (${formatBytes(testDbStats.totalSizeBytes)})`);
  lines.push(`- **Diagnostic-owned artifacts removed:** ${cleanupResult.removed.length}`);
  lines.push(`- **Diagnostic-owned artifacts preserved:** ${cleanupResult.preserved.length}`);

  const failures = results.filter((r) => r.status === STATUS.FAIL || r.status === STATUS.BLOCKED);
  if (failures.length > 0) {
    lines.push('', '## Failures & Blocked Checks');
    for (const f of failures) {
      lines.push(`### ${f.id} — ${f.name} (${f.status})`);
      lines.push(`- **Command:** \`${f.command || 'n/a'}\``);
      lines.push(`- **Log File:** \`${f.logFile || 'n/a'}\``);
      if (f.errors?.length) {
        lines.push('- **Errors:**');
        for (const e of f.errors.slice(0, 10)) {
          lines.push(`  - ${redactSecrets(e)}`);
        }
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function writeReports(outDir, payload) {
  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, 'report.json');
  const mdPath = path.join(outDir, 'report.md');

  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.writeFileSync(mdPath, buildMarkdownReport(payload), 'utf8');

  return { jsonPath, mdPath };
}

export function printTerminalSummary(payload, reportPaths) {
  console.log('\n============================================================');
  console.log(`FBM_GAME DIAGNOSTIC REPORT — ${payload.runId}`);
  console.log(`Mode: ${payload.mode} | Verdict: ${payload.verdict.status} | Duration: ${formatDuration(payload.totalDurationMs)}`);
  console.log('------------------------------------------------------------');
  for (const r of payload.results) {
    const dur = formatDuration(r.durationMs);
    console.log(`[${r.status.padEnd(12)}] ${r.id.padEnd(22)} ${dur.padStart(10)}  ${r.summary}`);
  }
  console.log('------------------------------------------------------------');
  console.log(`Core DB Unchanged: ${payload.safetyComparison.ok ? 'YES' : 'NO'} (saves=${payload.postDb?.careerSaveCount ?? 'n/a'})`);
  console.log(`Existing test DBs: ${payload.testDbStats.count} (${formatBytes(payload.testDbStats.totalSizeBytes)})`);
  console.log(`JSON Report: ${reportPaths.jsonPath}`);
  console.log(`MD Report:   ${reportPaths.mdPath}`);
  console.log('============================================================\n');
}
