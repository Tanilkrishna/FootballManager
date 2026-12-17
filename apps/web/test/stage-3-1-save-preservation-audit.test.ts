process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./data/fbm_test.db';

import test from 'node:test';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
import { findRepoRoot } from '@fbm/db';
import { WorldStateNormalizer } from '@fbm/engine';
import type { SimPlayer } from '@fbm/engine';

const BASELINE_CORE_HASH = '23117384fd8f688d12a3e5b4ec25cdf7c9f7e2144df30aa6e4ab6bdedcbee73b';
const BASELINE_SAVE_COUNT = 219;

test('STAGE 3.1 — 219 Core Saves Preservation & Normalization Audit', async (t) => {
  const repoRoot = findRepoRoot();
  const coreDbPath = path.resolve(repoRoot, 'data/fbm_core.db');

  // Verify core database exists
  assert.ok(fs.existsSync(coreDbPath), `Core DB must exist at ${coreDbPath}`);

  // 1. Initial Hash & Census Check
  const buf = fs.readFileSync(coreDbPath);
  const initialHash = crypto.createHash('sha256').update(buf).digest('hex');
  assert.strictEqual(
    initialHash.toLowerCase(),
    BASELINE_CORE_HASH.toLowerCase(),
    'Initial core DB SHA-256 hash must strictly match baseline'
  );

  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(coreDbPath, { readOnly: true });

  const totalSavesRow = db.prepare('SELECT count(*) as count FROM save_games').get();
  const saveCount = Number(totalSavesRow.count);
  assert.strictEqual(saveCount, BASELINE_SAVE_COUNT, `Core DB must contain exactly ${BASELINE_SAVE_COUNT} saves`);

  const integrityCheck = db.prepare('PRAGMA integrity_check').all();
  assert.strictEqual(integrityCheck[0]?.integrity_check, 'ok', 'Core DB PRAGMA integrity_check must return "ok"');

  const fkCheck = db.prepare('PRAGMA foreign_key_check').all();
  assert.strictEqual(fkCheck.length, 0, 'Core DB foreign key checks must have 0 violations');

  // 2. Stream and audit all 219 saves in read-only mode one-by-one (avoids Node v22 node:sqlite iterate() finalization bug)
  await t.test('Comprehensive Audit: Streams all 219 saves and validates normalization integrity', () => {
    const saveIdRows = db.prepare('SELECT id FROM save_games').all() as Array<{ id: string }>;
    const saveByIdStmt = db.prepare(
      'SELECT id, name, season, current_date, payload_json, coalesce(version, 1) as version FROM save_games WHERE id = ?'
    );

    const seenSaveIds = new Set<string>();
    let totalSavesAudited = 0;
    let totalPlayersAudited = 0;
    let totalInjuredAudited = 0;
    let totalSuspendedAudited = 0;

    for (const idRow of saveIdRows) {
      const row = saveByIdStmt.get(idRow.id) as Record<string, unknown> | undefined;
      assert.ok(row, `Save "${idRow.id}" must be readable by ID`);
      totalSavesAudited++;
      const saveId = String(row.id);
      assert.ok(!seenSaveIds.has(saveId), `Duplicate save ID "${saveId}" detected in database`);
      seenSaveIds.add(saveId);

      assert.ok(row.payload_json, `Save "${saveId}" must have non-empty payload_json`);
      const payload = JSON.parse(String(row.payload_json));

      // Validate players array exists
      const players = payload.players;
      if (!Array.isArray(players)) {
        continue; // Some saves might be minimal or test fixtures
      }

      for (const rawPlayer of players) {
        totalPlayersAudited++;

        // Snapshot original values for equality assertions
        const origId = rawPlayer.id;
        const origName = rawPlayer.name;
        const origClubId = rawPlayer.clubId;
        const origPos = rawPlayer.primaryPosition;
        const origOvr = rawPlayer.overallRating;
        const origPot = rawPlayer.potentialRating;
        const origInjured = Boolean(rawPlayer.isInjured);
        const origSuspended = Boolean(rawPlayer.isSuspended);

        if (origInjured) totalInjuredAudited++;
        if (origSuspended) totalSuspendedAudited++;

        // Execute normalization in-place
        const normalized = WorldStateNormalizer.normalizePlayer(rawPlayer);

        // Assert object identity
        assert.strictEqual(normalized, rawPlayer, 'Normalization must mutate in-place');

        // Assert core attributes identity (zero data loss)
        assert.strictEqual(normalized.id, origId, 'Player ID must remain strictly identical');
        assert.strictEqual(normalized.name, origName, 'Player name must remain strictly identical');
        assert.strictEqual(normalized.clubId, origClubId, 'Player club ID must remain strictly identical');
        assert.strictEqual(normalized.primaryPosition, origPos, 'Player position must remain strictly identical');
        assert.strictEqual(normalized.overallRating, origOvr, 'Player OVR rating must remain strictly identical');
        assert.strictEqual(normalized.potentialRating, origPot, 'Player POT rating must remain strictly identical');

        // Assert bounds clamping constraints
        assert.ok(normalized.condition >= 0 && normalized.condition <= 100, `Condition must be in [0, 100], got ${normalized.condition}`);
        assert.ok(normalized.cumulativeFatigue !== undefined && normalized.cumulativeFatigue >= 0 && normalized.cumulativeFatigue <= 100, `Fatigue must be in [0, 100], got ${normalized.cumulativeFatigue}`);
        if (normalized.matchSharpness !== null && normalized.matchSharpness !== undefined) {
          assert.ok(normalized.matchSharpness >= 0 && normalized.matchSharpness <= 100, `Sharpness must be in [0, 100], got ${normalized.matchSharpness}`);
        }

        // Assert legacy semantics preservation
        if (origInjured) {
          assert.strictEqual(normalized.isInjured, true, 'isInjured must remain true');
        }
        if (origSuspended && normalized.activeSuspensions === undefined) {
          assert.strictEqual(normalized.isSuspended, true, 'Unmigrated suspended player must remain suspended');
        }
      }
    }

    assert.strictEqual(totalSavesAudited, BASELINE_SAVE_COUNT, `Must audit exactly ${BASELINE_SAVE_COUNT} saves`);
    assert.ok(totalPlayersAudited > 0, `Total players audited must be > 0 (audited: ${totalPlayersAudited})`);
  });

  db.close();

  // 3. Post-Audit Hash & Census Check (Strict Invariance Guarantee)
  const finalBuf = fs.readFileSync(coreDbPath);
  const finalHash = crypto.createHash('sha256').update(finalBuf).digest('hex');
  assert.strictEqual(
    finalHash.toLowerCase(),
    BASELINE_CORE_HASH.toLowerCase(),
    'Post-audit core DB SHA-256 hash must be 100% strictly invariant'
  );
  assert.strictEqual(
    finalHash.toLowerCase(),
    initialHash.toLowerCase(),
    'Core DB bytes must not have changed by even a single bit'
  );
});
