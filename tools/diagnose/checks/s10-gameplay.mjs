import fs from 'node:fs';
import path from 'node:path';
import { STATUS } from '../constants.mjs';

export function createS10GameplayCheck() {
  return {
    id: 's10-gameplay',
    name: 'Stage 10 Gameplay Depth & Integration Verification',
    category: 'gameplay',
    workspace: '@fbm/engine',
    mandatory: true,
    timeoutMs: 60_000,
    async run(ctx) {
      const startedAt = new Date().toISOString();
      const startMs = Date.now();
      const errors = [];

      const requiredFiles = [
        'packages/engine/src/personality/personality-engine.ts',
        'packages/engine/src/dynamics/dynamics-engine.ts',
        'packages/engine/src/morale/morale-engine.ts',
        'packages/engine/src/promises/promise-engine.ts',
        'packages/engine/src/promises/interaction-engine.ts',
        'packages/engine/src/career/manager-reputation-engine.ts',
        'packages/engine/src/career/difficulty-config.ts',
        'packages/engine/src/career/legacy-achievements-engine.ts',
        'apps/web/src/app/api/careers/[saveId]/squad/dynamics/route.ts',
        'apps/web/src/app/api/careers/[saveId]/promises/route.ts',
        'apps/web/src/app/api/careers/[saveId]/players/[playerId]/interact/route.ts',
      ];

      for (const rel of requiredFiles) {
        if (!fs.existsSync(path.join(ctx.repoRoot, rel))) {
          errors.push(`Missing Stage 10 module/route: ${rel}`);
        }
      }

      // Verify compiled engine exports
      try {
        const distPath = path.join(ctx.repoRoot, 'packages/engine/dist/index.js');
        if (!fs.existsSync(distPath)) {
          errors.push('Engine dist/index.js not built.');
        } else {
          const eng = await import(`file:///${distPath.replace(/\\/g, '/')}`);
          for (const sym of [
            'PersonalityEngine',
            'DynamicsEngine',
            'MoraleEngine',
            'PromiseEngine',
            'InteractionEngine',
            'ManagerReputationEngine',
            'DifficultyConfigEngine',
            'LegacyAchievementsEngine',
          ]) {
            if (!eng[sym]) {
              errors.push(`Missing exported Stage 10 engine symbol: ${sym}`);
            }
          }
        }
      } catch (err) {
        errors.push(`Failed importing engine dist: ${err.message}`);
      }

      const logFile = path.join(ctx.outDir, 'logs', 's10-gameplay.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, JSON.stringify({ requiredFilesCount: requiredFiles.length, errors }, null, 2), 'utf8');

      return {
        id: 's10-gameplay',
        name: 'Stage 10 Gameplay Depth & Integration Verification',
        category: 'gameplay',
        workspace: '@fbm/engine',
        status: errors.length === 0 ? STATUS.PASS : STATUS.FAIL,
        startedAt,
        endedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        summary: errors.length === 0
          ? `All ${requiredFiles.length} Stage 10 modules/routes and 8 engine classes verified.`
          : errors.join(' | '),
        errors,
      };
    },
  };
}
